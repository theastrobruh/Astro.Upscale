import type {
  BackendCapabilities,
  EnhancementSettings,
  ExportFormat,
  GpuBackend,
  WatermarkConfig,
} from '../types/upscaler';
import { computeTargetDimensions } from '../types/upscaler';
import { drawWatermark } from './watermarkRenderer';

interface NavigatorGPU {
  gpu?: {
    requestAdapter: () => Promise<{
      info?: { vendor?: string; architecture?: string; description?: string };
      requestDevice: () => Promise<GPUDeviceLike>;
    } | null>;
    getPreferredCanvasFormat: () => string;
  };
}

interface GPUDeviceLike {
  createShaderModule: (desc: { code: string }) => unknown;
  createSampler: (desc: unknown) => unknown;
  createTexture: (desc: unknown) => { createView: () => unknown; destroy: () => void };
  createBuffer: (desc: unknown) => {
    destroy: () => void;
    mapAsync: (mode: number) => Promise<void>;
    getMappedRange: () => ArrayBuffer;
    unmap: () => void;
  };
  createRenderPipeline: (desc: unknown) => { getBindGroupLayout: (idx: number) => unknown };
  createBindGroup: (desc: unknown) => unknown;
  createCommandEncoder: () => {
    beginRenderPass: (desc: unknown) => {
      setPipeline: (p: unknown) => void;
      setBindGroup: (idx: number, bg: unknown) => void;
      draw: (count: number) => void;
      end: () => void;
    };
    copyTextureToBuffer: (src: unknown, dst: unknown, size: unknown) => void;
    finish: () => unknown;
  };
  queue: {
    copyExternalImageToTexture: (src: unknown, dst: unknown, size: unknown) => void;
    writeBuffer: (buf: unknown, offset: number, data: ArrayBufferView) => void;
    submit: (cmds: unknown[]) => void;
  };
  pushErrorScope?: (filter: string) => void;
  popErrorScope?: () => Promise<{ message?: string } | null>;
  destroy?: () => void;
}

const VERTEX_SHADER_GL = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Real-time Edge-Adaptive Spatial Upscaler + Bilateral Denoise + RCAS Sharpening + RAW Tone Curve
const FRAGMENT_SHADER_GL = `#version 300 es
precision highp float;

in vec2 v_uv;
uniform sampler2D u_tex;
uniform vec2 u_srcSize;
uniform vec2 u_dstSize;
uniform float u_detail;
uniform float u_denoise;
uniform float u_sharpness;
uniform float u_exposure;
uniform float u_clarity;
uniform float u_vibrance;
uniform float u_grain;
uniform float u_skinMode;
uniform float u_splitX;
uniform int u_compareMode; // 0: split, 1: enhanced only, 2: original only
uniform float u_zoom;
uniform vec2 u_pan;

out vec4 outColor;

float skinMask(vec3 col) {
  float y  = dot(col, vec3(0.299, 0.587, 0.114));
  float cb = -0.168736 * col.r - 0.331264 * col.g + 0.5 * col.b + 0.5;
  float cr =  0.5 * col.r - 0.418688 * col.g - 0.081312 * col.b + 0.5;
  float cbW = smoothstep(0.28, 0.36, cb) * (1.0 - smoothstep(0.47, 0.54, cb));
  float crW = smoothstep(0.50, 0.54, cr) * (1.0 - smoothstep(0.66, 0.74, cr));
  float warmW = smoothstep(0.01, 0.06, cr - cb);
  float lumW = smoothstep(0.05, 0.14, y) * (1.0 - smoothstep(0.90, 0.98, y));
  return clamp(cbW * crW * warmW * lumW, 0.0, 1.0);
}

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

vec3 sampleClamp(vec2 uv) {
  return texture(u_tex, clamp(uv, vec2(0.0), vec2(1.0))).rgb;
}

vec3 filmicTone(vec3 col, float ev, float vibrance) {
  // Exposure compensation with gentle highlight roll-off
  float gain = exp2(ev);
  vec3 c = col * gain;
  // Soft highlight compression when exposure > 0
  if (ev > 0.01) {
    c = c / (1.0 + max(vec3(0.0), c - 0.85) * 0.65);
  }
  c = clamp(c, 0.0, 1.0);

  // Perceptual vibrance (boosts muted tones more than already-saturated colors)
  float mx = max(c.r, max(c.g, c.b));
  float mn = min(c.r, min(c.g, c.b));
  float sat = mx - mn;
  float l = luma(c);
  float vibBoost = 1.0 + vibrance * (1.0 - sat);
  c = mix(vec3(l), c, clamp(vibBoost, 0.2, 1.8));
  return clamp(c, 0.0, 1.0);
}

float hashGrain(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 applyFilmGrain(vec3 col, vec2 fragCoord, float amount) {
  if (amount <= 0.001) return col;
  // Fine silver-halide clustered grain (2-octave) weighted towards midtones
  vec2 cell = floor(fragCoord * 0.85);
  float n1 = hashGrain(cell) - 0.5;
  float n2 = hashGrain(cell + vec2(17.0, 31.0)) - 0.5;
  float monoGrain = (n1 * 0.65 + n2 * 0.35);
  float l = luma(col);
  float midWeight = 0.35 + 0.65 * (1.0 - pow(max(abs(l * 2.0 - 1.0), 1e-4), 1.8));
  float strength = amount * 0.14 * midWeight;
  return clamp(col + vec3(monoGrain * strength), 0.0, 1.0);
}

void main() {
  // Map viewport UV with zoom and pan
  vec2 uv = (v_uv - 0.5) / u_zoom + 0.5 - u_pan;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    outColor = vec4(0.024, 0.055, 0.11, 1.0);
    return;
  }

  // Flip Y because ImageBitmap uploads top-left to WebGL bottom-left unless UNPACK_FLIP_Y_WEBGL is set
  vec2 texUv = vec2(uv.x, 1.0 - uv.y);
  vec2 invSrc = 1.0 / max(u_srcSize, vec2(1.0));

  // Original raw bilinear baseline
  vec3 orig = sampleClamp(texUv);

  bool showOriginal = (u_compareMode == 2) || (u_compareMode == 0 && v_uv.x < u_splitX);
  if (showOriginal) {
    outColor = vec4(orig, 1.0);
    return;
  }

  // 1. Edge-Adaptive Directional Sampling (EASU-style gradient orientation)
  vec2 pix = texUv * u_srcSize - 0.5;
  vec2 base = floor(pix);
  vec2 f = pix - base;

  vec3 n  = sampleClamp((base + vec2(0.5, -0.5)) * invSrc);
  vec3 s  = sampleClamp((base + vec2(0.5,  1.5)) * invSrc);
  vec3 w  = sampleClamp((base + vec2(-0.5, 0.5)) * invSrc);
  vec3 e  = sampleClamp((base + vec2(1.5,  0.5)) * invSrc);
  vec3 nw = sampleClamp((base + vec2(-0.5, -0.5)) * invSrc);
  vec3 ne = sampleClamp((base + vec2(1.5,  -0.5)) * invSrc);
  vec3 sw = sampleClamp((base + vec2(-0.5,  1.5)) * invSrc);
  vec3 se = sampleClamp((base + vec2(1.5,   1.5)) * invSrc);
  vec3 c  = sampleClamp((base + vec2(0.5,   0.5)) * invSrc);

  float lc = luma(c);
  float ln = luma(n);
  float ls = luma(s);
  float lw = luma(w);
  float le = luma(e);

  // Sobel-like edge direction & strength
  float gx = (luma(ne) + 2.0 * le + luma(se)) - (luma(nw) + 2.0 * lw + luma(sw));
  float gy = (luma(sw) + 2.0 * ls + luma(se)) - (luma(nw) + 2.0 * ln + luma(ne));
  float edgeLen = sqrt(gx * gx + gy * gy) + 1e-4;
  vec2 tangent = vec2(-gy, gx) / edgeLen;
  float edgeStrength = clamp(edgeLen * 2.2, 0.0, 1.0);

  // Smooth Catmull-Rom-like directional sample along detected edge tangent
  vec2 dirOffset = tangent * (0.35 * invSrc) * edgeStrength;
  vec3 edgeSample = 0.5 * (sampleClamp(texUv + dirOffset) + sampleClamp(texUv - dirOffset));
  vec3 upscaled = mix(orig, edgeSample, 0.45 * edgeStrength);

  // 1b. Editorial Skin Mask & Micro-Pore Texture (before smoothing)
  float skinW = (u_skinMode > 0.5) ? skinMask(upscaled) : 0.0;
  vec3 blurCross = 0.25 * (n + s + w + e);
  vec3 microPore = clamp(upscaled - blurCross, vec3(-0.04), vec3(0.04));

  // 2. Bilateral Edge-Preserving Noise Reduction + Frequency-Separated Skin Evenness
  float effDenoise = max(u_denoise, skinW * 0.42);
  if (effDenoise > 0.005) {
    float sigmaR = mix(0.025, 0.18, effDenoise);
    float inv2SigmaR2 = 1.0 / (2.0 * sigmaR * sigmaR);
    vec3 sum = upscaled * 1.5;
    float wSum = 1.5;

    vec2 offsets[8] = vec2[8](
      vec2(-1.0, 0.0), vec2(1.0, 0.0), vec2(0.0, -1.0), vec2(0.0, 1.0),
      vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(-1.0, 1.0), vec2(1.0, 1.0)
    );

    float radiusScale = mix(0.85, 1.65, effDenoise);
    for (int i = 0; i < 8; i++) {
      vec3 tap = sampleClamp(texUv + offsets[i] * invSrc * radiusScale);
      vec3 diff = tap - upscaled;
      float rangeDist2 = dot(diff, diff);
      float spatialW = (i < 4) ? 0.85 : 0.6;
      float weight = spatialW * exp(-rangeDist2 * inv2SigmaR2);
      sum += tap * weight;
      wSum += weight;
    }
    vec3 denoised = sum / wSum;
    float denoiseMix = clamp(effDenoise * (skinW > 0.05 ? 0.82 : 1.1), 0.0, 0.95);
    upscaled = mix(upscaled, denoised, denoiseMix);
    // Re-inject authentic fine skin pores so skin never looks plastic or waxy
    if (skinW > 0.02) {
      upscaled = clamp(upscaled + microPore * (0.55 * skinW), 0.0, 1.0);
    }
  }

  // 3. Robust Contrast-Adaptive Sharpening (RCAS) + Micro-Detail Recovery
  vec3 minN = min(min(n, s), min(w, e));
  vec3 maxN = max(max(n, s), max(w, e));
  vec3 minC = min(minN, upscaled);
  vec3 maxC = max(maxN, upscaled);

  // Anti-ringing adaptive lobe (gentle on skin to avoid exaggerated pores/creases)
  vec3 amp = clamp(min(minC, 1.0 - maxC) / max(maxC, vec3(1e-4)), 0.0, 1.0);
  amp = sqrt(amp);
  float sharpAmount = (u_sharpness * 0.85 + u_detail * 0.75) * mix(1.0, 0.34, skinW);
  vec3 highFreq = upscaled - blurCross;

  // Apply halo-clamped sharpening
  vec3 sharpened = upscaled + highFreq * sharpAmount * (0.45 + 0.85 * amp);

  // 4. Local Midtone Clarity & Micro-Texture Boost
  if (u_clarity > 0.005 || u_detail > 0.05) {
    vec3 wideBlur = (
      sampleClamp(texUv + vec2(-2.0, -2.0) * invSrc) +
      sampleClamp(texUv + vec2( 2.0, -2.0) * invSrc) +
      sampleClamp(texUv + vec2(-2.0,  2.0) * invSrc) +
      sampleClamp(texUv + vec2( 2.0,  2.0) * invSrc)
    ) * 0.25;
    vec3 localContrast = sharpened - wideBlur;
    float midtoneMask = 1.0 - pow(max(abs(luma(sharpened) * 2.0 - 1.0), 1e-4), 1.5);
    float boost = (u_clarity * 0.55 + u_detail * 0.22) * mix(1.0, 0.24, skinW);
    sharpened += localContrast * boost * (0.45 + 0.55 * midtoneMask);
  }

  // Clamp to local neighborhood bounds slightly expanded to prevent overshoot artifacts
  sharpened = clamp(sharpened, minC - 0.12, maxC + 0.12);

  // 5. RAW Exposure + Vibrance + Organic Film Grain
  vec3 finalCol = filmicTone(sharpened, u_exposure, u_vibrance);
  finalCol = applyFilmGrain(finalCol, gl_FragCoord.xy, u_grain);

  outColor = vec4(finalCol, 1.0);
}
`;

const WGSL_SHADER = /* wgsl */ `
struct Params {
  srcSize: vec2<f32>,
  dstSize: vec2<f32>,
  detail: f32,
  denoise: f32,
  sharpness: f32,
  exposure: f32,
  clarity: f32,
  vibrance: f32,
  grain: f32,
  splitX: f32,
  compareMode: f32,
  zoom: f32,
  pan: vec2<f32>,
  skinMode: f32,
  pad0: f32,
  pad1: f32,
  pad2: f32,
};

@group(0) @binding(0) var u_sampler: sampler;
@group(0) @binding(1) var u_tex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> params: Params;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) idx: u32) -> VSOut {
  var positions = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 3.0, -1.0),
    vec2<f32>(-1.0,  3.0)
  );
  var out: VSOut;
  let p = positions[idx];
  out.pos = vec4<f32>(p, 0.0, 1.0);
  out.uv = p * 0.5 + 0.5;
  return out;
}

fn luma(c: vec3<f32>) -> f32 {
  return dot(c, vec3<f32>(0.2126, 0.7152, 0.0722));
}

fn skinMask(col: vec3<f32>) -> f32 {
  let y  = dot(col, vec3<f32>(0.299, 0.587, 0.114));
  let cb = -0.168736 * col.r - 0.331264 * col.g + 0.5 * col.b + 0.5;
  let cr =  0.5 * col.r - 0.418688 * col.g - 0.081312 * col.b + 0.5;
  let cbW = smoothstep(0.28, 0.36, cb) * (1.0 - smoothstep(0.47, 0.54, cb));
  let crW = smoothstep(0.50, 0.54, cr) * (1.0 - smoothstep(0.66, 0.74, cr));
  let warmW = smoothstep(0.01, 0.06, cr - cb);
  let lumW = smoothstep(0.05, 0.14, y) * (1.0 - smoothstep(0.90, 0.98, y));
  return clamp(cbW * crW * warmW * lumW, 0.0, 1.0);
}

fn sampleClamp(uv: vec2<f32>) -> vec3<f32> {
  return textureSampleLevel(u_tex, u_sampler, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb;
}

fn hashGrain(p: vec2<f32>) -> f32 {
  var p3 = fract(vec3<f32>(p.x, p.y, p.x) * 0.1031);
  p3 += dot(p3, p3.yzx + vec3<f32>(33.33));
  return fract((p3.x + p3.y) * p3.z);
}

@fragment
fn fs_main(in: VSOut) -> @location(0) vec4<f32> {
  let uv = (in.uv - 0.5) / params.zoom + 0.5 - params.pan;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    return vec4<f32>(0.024, 0.055, 0.11, 1.0);
  }
  let texUv = vec2<f32>(uv.x, 1.0 - uv.y);
  let invSrc = 1.0 / max(params.srcSize, vec2<f32>(1.0));
  let orig = sampleClamp(texUv);

  let mode = i32(params.compareMode);
  if (mode == 2 || (mode == 0 && in.uv.x < params.splitX)) {
    return vec4<f32>(orig, 1.0);
  }

  let n = sampleClamp(texUv + vec2<f32>(0.0, -invSrc.y));
  let s = sampleClamp(texUv + vec2<f32>(0.0,  invSrc.y));
  let w = sampleClamp(texUv + vec2<f32>(-invSrc.x, 0.0));
  let e = sampleClamp(texUv + vec2<f32>( invSrc.x, 0.0));
  let nw = sampleClamp(texUv + vec2<f32>(-invSrc.x, -invSrc.y));
  let ne = sampleClamp(texUv + vec2<f32>( invSrc.x, -invSrc.y));
  let sw = sampleClamp(texUv + vec2<f32>(-invSrc.x,  invSrc.y));
  let se = sampleClamp(texUv + vec2<f32>( invSrc.x,  invSrc.y));

  let gx = (luma(ne) + 2.0 * luma(e) + luma(se)) - (luma(nw) + 2.0 * luma(w) + luma(sw));
  let gy = (luma(sw) + 2.0 * luma(s) + luma(se)) - (luma(nw) + 2.0 * luma(n) + luma(ne));
  let edgeLen = sqrt(gx * gx + gy * gy) + 1e-4;
  let tangent = vec2<f32>(-gy, gx) / edgeLen;
  let edgeStrength = clamp(edgeLen * 2.2, 0.0, 1.0);
  let dirOffset = tangent * (0.35 * invSrc) * edgeStrength;
  let edgeSample = 0.5 * (sampleClamp(texUv + dirOffset) + sampleClamp(texUv - dirOffset));
  var upscaled = mix(orig, edgeSample, 0.45 * edgeStrength);

  var skinW = 0.0;
  if (params.skinMode > 0.5) {
    skinW = skinMask(upscaled);
  }
  let blurCross = 0.25 * (n + s + w + e);
  let microPore = clamp(upscaled - blurCross, vec3<f32>(-0.04), vec3<f32>(0.04));

  let effDenoise = max(params.denoise, skinW * 0.42);
  if (effDenoise > 0.005) {
    let sigmaR = mix(0.025, 0.18, effDenoise);
    let inv2SigmaR2 = 1.0 / (2.0 * sigmaR * sigmaR);
    var sum = upscaled * 1.5;
    var wSum = 1.5;
    let r = mix(0.85, 1.65, effDenoise);
    let taps = array<vec2<f32>, 4>(
      vec2<f32>(-1.0, 0.0), vec2<f32>(1.0, 0.0), vec2<f32>(0.0, -1.0), vec2<f32>(0.0, 1.0)
    );
    for (var i = 0; i < 4; i++) {
      let tap = sampleClamp(texUv + taps[i] * invSrc * r);
      let d = tap - upscaled;
      let weight = 0.85 * exp(-dot(d, d) * inv2SigmaR2);
      sum += tap * weight;
      wSum += weight;
    }
    var denoiseScale = 1.1;
    if (skinW > 0.05) {
      denoiseScale = 0.82;
    }
    upscaled = mix(upscaled, sum / wSum, clamp(effDenoise * denoiseScale, 0.0, 0.95));
    if (skinW > 0.02) {
      upscaled = clamp(upscaled + microPore * (0.55 * skinW), vec3<f32>(0.0), vec3<f32>(1.0));
    }
  }

  let minC = min(min(min(n, s), min(w, e)), upscaled);
  let maxC = max(max(max(n, s), max(w, e)), upscaled);
  let amp = sqrt(clamp(min(minC, 1.0 - maxC) / max(maxC, vec3<f32>(1e-4)), vec3<f32>(0.0), vec3<f32>(1.0)));
  let sharpAmt = (params.sharpness * 0.85 + params.detail * 0.75) * mix(1.0, 0.34, skinW);
  let highFreq = upscaled - blurCross;
  var sharpened = upscaled + highFreq * sharpAmt * (0.45 + 0.85 * amp);

  let wideBlur = (
    sampleClamp(texUv + vec2<f32>(-2.0, -2.0) * invSrc) +
    sampleClamp(texUv + vec2<f32>( 2.0, -2.0) * invSrc) +
    sampleClamp(texUv + vec2<f32>(-2.0,  2.0) * invSrc) +
    sampleClamp(texUv + vec2<f32>( 2.0,  2.0) * invSrc)
  ) * 0.25;
  let midMask = 1.0 - pow(max(abs(luma(sharpened) * 2.0 - 1.0), 1e-4), 1.5);
  let clarityBoost = (params.clarity * 0.55 + params.detail * 0.22) * mix(1.0, 0.24, skinW);
  sharpened += (sharpened - wideBlur) * clarityBoost * (0.45 + 0.55 * midMask);
  sharpened = clamp(sharpened, minC - 0.12, maxC + 0.12);

  var col = sharpened * exp2(params.exposure);
  if (params.exposure > 0.01) {
    col = col / (1.0 + max(vec3<f32>(0.0), col - 0.85) * 0.65);
  }
  col = clamp(col, vec3<f32>(0.0), vec3<f32>(1.0));
  let sat = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
  let l = luma(col);
  col = mix(vec3<f32>(l), col, clamp(1.0 + params.vibrance * (1.0 - sat), 0.2, 1.8));
  col = clamp(col, vec3<f32>(0.0), vec3<f32>(1.0));
  if (params.grain > 0.001) {
    let cell = floor(in.pos.xy * 0.85);
    let g = (hashGrain(cell) - 0.5) * 0.65 + (hashGrain(cell + vec2<f32>(17.0, 31.0)) - 0.5) * 0.35;
    let midG = 0.35 + 0.65 * (1.0 - pow(max(abs(luma(col) * 2.0 - 1.0), 1e-4), 1.8));
    col = clamp(col + vec3<f32>(g * params.grain * 0.14 * midG), vec3<f32>(0.0), vec3<f32>(1.0));
  }
  return vec4<f32>(col, 1.0);
}
`;

export async function probeBackendCapabilities(): Promise<BackendCapabilities> {
  let webgpuAvailable = false;
  let webgpuAdapterName = 'Not supported in this browser';

  const navGpu = (navigator as unknown as NavigatorGPU).gpu;
  if (navGpu) {
    try {
      const adapter = await navGpu.requestAdapter();
      if (adapter) {
        webgpuAvailable = true;
        const info = adapter.info;
        webgpuAdapterName =
          [info?.vendor, info?.architecture, info?.description].filter(Boolean).join(' · ') ||
          'Hardware WebGPU Adapter';
      }
    } catch {
      webgpuAvailable = false;
    }
  }

  let webgl2Available = false;
  let webgl2Renderer = 'Unavailable';
  let maxTextureSize = 4096;

  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2');
    if (gl) {
      webgl2Available = true;
      const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
      const maxVp = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array | number[] | null;
      const vpLimit = maxVp && maxVp.length >= 2 ? Math.min(maxVp[0], maxVp[1]) : maxTex;
      maxTextureSize = Math.min(maxTex, vpLimit);
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugInfo) {
        webgl2Renderer = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || 'WebGL2 GPU');
      } else {
        webgl2Renderer = String(gl.getParameter(gl.RENDERER) || 'WebGL2 GPU');
      }
    }
  } catch {
    webgl2Available = false;
  }

  return {
    webgpuAvailable,
    webgpuAdapterName,
    webgl2Available,
    webgl2Renderer,
    maxTextureSize,
    cpuThreads: navigator.hardwareConcurrency || 4,
  };
}

export class WebGL2UpscaleRenderer {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private texture: WebGLTexture;
  private vao: WebGLVertexArrayObject;
  private currentBitmap: ImageBitmap | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 context could not be initialized.');
    this.gl = gl;

    const vs = this.compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_GL);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_GL);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(prog) || 'WebGL2 link error');
    }
    this.program = prog;
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.vao = vao;

    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.texture = tex;

    const names = [
      'u_tex',
      'u_srcSize',
      'u_dstSize',
      'u_detail',
      'u_denoise',
      'u_sharpness',
      'u_exposure',
      'u_clarity',
      'u_vibrance',
      'u_grain',
      'u_skinMode',
      'u_splitX',
      'u_compareMode',
      'u_zoom',
      'u_pan',
    ];
    for (const n of names) {
      this.uniforms[n] = gl.getUniformLocation(prog, n);
    }
  }

  private compileShader(type: number, source: string): WebGLShader {
    const sh = this.gl.createShader(type)!;
    this.gl.shaderSource(sh, source);
    this.gl.compileShader(sh);
    if (!this.gl.getShaderParameter(sh, this.gl.COMPILE_STATUS)) {
      throw new Error(this.gl.getShaderInfoLog(sh) || 'Shader compile error');
    }
    return sh;
  }

  setSourceBitmap(bitmap: ImageBitmap) {
    if (this.currentBitmap === bitmap) return;
    this.currentBitmap = bitmap;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
  }

  render(opts: {
    width: number;
    height: number;
    srcWidth: number;
    srcHeight: number;
    settings: EnhancementSettings;
    splitX: number;
    compareMode: number;
    zoom: number;
    panX: number;
    panY: number;
  }): number {
    const t0 = performance.now();
    const gl = this.gl;
    if (gl.canvas.width !== opts.width || gl.canvas.height !== opts.height) {
      gl.canvas.width = opts.width;
      gl.canvas.height = opts.height;
    }
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);

    gl.uniform1i(this.uniforms.u_tex, 0);
    gl.uniform2f(this.uniforms.u_srcSize, opts.srcWidth, opts.srcHeight);
    gl.uniform2f(this.uniforms.u_dstSize, opts.width, opts.height);
    gl.uniform1f(this.uniforms.u_detail, opts.settings.detailRecovery / 100);
    gl.uniform1f(this.uniforms.u_denoise, opts.settings.noiseReduction / 100);
    gl.uniform1f(this.uniforms.u_sharpness, opts.settings.edgeCrispness / 100);
    gl.uniform1f(this.uniforms.u_exposure, opts.settings.exposure);
    gl.uniform1f(this.uniforms.u_clarity, opts.settings.clarity / 100);
    gl.uniform1f(this.uniforms.u_vibrance, opts.settings.vibrance / 100);
    gl.uniform1f(this.uniforms.u_grain, opts.settings.filmGrain / 100);
    gl.uniform1f(this.uniforms.u_skinMode, opts.settings.profile === 'editorial_skin' ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.u_splitX, opts.splitX);
    gl.uniform1i(this.uniforms.u_compareMode, opts.compareMode);
    gl.uniform1f(this.uniforms.u_zoom, opts.zoom);
    gl.uniform2f(this.uniforms.u_pan, opts.panX, opts.panY);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.finish();
    return performance.now() - t0;
  }

  dispose() {
    this.gl.deleteTexture(this.texture);
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}

export async function renderCpuUpscaleToCanvas(
  bitmap: ImageBitmap,
  targetW: number,
  targetH: number,
  settings: EnhancementSettings,
  onProgress?: (pct: number) => void
): Promise<HTMLCanvasElement> {
  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetW;
  outCanvas.height = targetH;
  const ctx = outCanvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, targetW, targetH);

  onProgress?.(30);
  const imgData = ctx.getImageData(0, 0, targetW, targetH);
  const src = new Uint8ClampedArray(imgData.data);
  const dst = imgData.data;

  const sharp = (settings.edgeCrispness * 0.7 + settings.detailRecovery * 0.6) / 100;
  const denoise = settings.noiseReduction / 100;
  const evGain = Math.pow(2, settings.exposure);
  const clarity = settings.clarity / 100;
  const vib = settings.vibrance / 100;
  const grain = settings.filmGrain / 100;
  const isEditorialSkin = settings.profile === 'editorial_skin';

  // Process in horizontal bands to keep UI 100% responsive
  const bandHeight = 160;
  for (let y0 = 1; y0 < targetH - 1; y0 += bandHeight) {
    const yEnd = Math.min(targetH - 1, y0 + bandHeight);
    for (let y = y0; y < yEnd; y++) {
      const rowOffset = y * targetW * 4;
      for (let x = 1; x < targetW - 1; x++) {
        const idx = rowOffset + x * 4;
        const up = idx - targetW * 4;
        const dn = idx + targetW * 4;
        const lf = idx - 4;
        const rt = idx + 4;

        let skinW = 0;
        if (isEditorialSkin) {
          const sr = src[idx] / 255;
          const sg = src[idx + 1] / 255;
          const sb = src[idx + 2] / 255;
          const sy = 0.299 * sr + 0.587 * sg + 0.114 * sb;
          const cb = -0.168736 * sr - 0.331264 * sg + 0.5 * sb + 0.5;
          const cr = 0.5 * sr - 0.418688 * sg - 0.081312 * sb + 0.5;
          if (cb > 0.29 && cb < 0.52 && cr > 0.51 && cr < 0.72 && cr - cb > 0.015 && sy > 0.06 && sy < 0.96) {
            skinW = 0.85;
          }
        }

        for (let c = 0; c < 3; c++) {
          const center = src[idx + c];
          const avgN = (src[up + c] + src[dn + c] + src[lf + c] + src[rt + c]) * 0.25;
          let val = center;
          const effD = Math.max(denoise, skinW * 0.35);
          if (effD > 0.05) {
            const diff = Math.abs(center - avgN);
            if (diff < 22 * effD) {
              val = val * (1 - effD * 0.55) + avgN * (effD * 0.55);
              if (skinW > 0) {
                val += (center - avgN) * (0.38 * skinW);
              }
            }
          }
          const skinSharpDamp = 1 - skinW * 0.65;
          // Contrast-adaptive sharpen
          val = val + (val - avgN) * (sharp * 1.15 + clarity * 0.35) * skinSharpDamp;
          // Exposure
          val = val * evGain;
          dst[idx + c] = val < 0 ? 0 : val > 255 ? 255 : val;
        }

        if (Math.abs(vib) > 0.02) {
          const r = dst[idx];
          const g = dst[idx + 1];
          const b = dst[idx + 2];
          const mx = Math.max(r, g, b);
          const mn = Math.min(r, g, b);
          const sat = (mx - mn) / 255;
          const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          const boost = 1 + vib * (1 - sat);
          dst[idx] = Math.max(0, Math.min(255, l + (r - l) * boost));
          dst[idx + 1] = Math.max(0, Math.min(255, l + (g - l) * boost));
          dst[idx + 2] = Math.max(0, Math.min(255, l + (b - l) * boost));
        }

        if (grain > 0.005) {
          const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
          const gNoise = ((hash - Math.floor(hash)) - 0.5) * grain * 36;
          dst[idx] = Math.max(0, Math.min(255, dst[idx] + gNoise));
          dst[idx + 1] = Math.max(0, Math.min(255, dst[idx + 1] + gNoise));
          dst[idx + 2] = Math.max(0, Math.min(255, dst[idx + 2] + gNoise));
        }
      }
    }
    onProgress?.(30 + Math.round((yEnd / targetH) * 65));
    await new Promise((r) => setTimeout(r, 0));
  }

  ctx.putImageData(imgData, 0, 0);
  onProgress?.(100);
  return outCanvas;
}

async function renderWebGPUToCanvas(
  bitmap: ImageBitmap,
  targetW: number,
  targetH: number,
  settings: EnhancementSettings
): Promise<HTMLCanvasElement> {
  const navGpu = (navigator as unknown as NavigatorGPU).gpu;
  if (!navGpu) throw new Error('WebGPU unavailable');
  const adapter = await navGpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter');
  const device = await adapter.requestDevice();
  device.pushErrorScope?.('out-of-memory');
  device.pushErrorScope?.('validation');

  const format = 'rgba8unorm';
  const module = device.createShaderModule({ code: WGSL_SHADER });
  const pipeline = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module, entryPoint: 'vs_main' },
    fragment: { module, entryPoint: 'fs_main', targets: [{ format }] },
    primitive: { topology: 'triangle-list' },
  });

  // GPUTextureUsage: COPY_DST (0x02) | TEXTURE_BINDING (0x04) | RENDER_ATTACHMENT (0x10)
  // RENDER_ATTACHMENT is required by copyExternalImageToTexture in WebGPU!
  const srcTexture = device.createTexture({
    size: [bitmap.width, bitmap.height, 1],
    format: 'rgba8unorm',
    usage: 0x02 | 0x04 | 0x10,
  });
  device.queue.copyExternalImageToTexture(
    { source: bitmap },
    { texture: srcTexture },
    [bitmap.width, bitmap.height]
  );

  // GPUTextureUsage: COPY_SRC (0x01) | RENDER_ATTACHMENT (0x10)
  const dstTexture = device.createTexture({
    size: [targetW, targetH, 1],
    format: 'rgba8unorm',
    usage: 0x01 | 0x10,
  });

  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const uniformData = new Float32Array([
    bitmap.width,
    bitmap.height,
    targetW,
    targetH,
    settings.detailRecovery / 100,
    settings.noiseReduction / 100,
    settings.edgeCrispness / 100,
    settings.exposure,
    settings.clarity / 100,
    settings.vibrance / 100,
    settings.filmGrain / 100,
    0,
    1, // enhanced only
    1,
    0,
    0,
    settings.profile === 'editorial_skin' ? 1 : 0,
    0,
    0,
    0,
  ]);
  const uniformBuffer = device.createBuffer({
    size: uniformData.byteLength,
    usage: 0x40 | 0x08, // UNIFORM | COPY_DST
  });
  device.queue.writeBuffer(uniformBuffer, 0, uniformData);

  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: sampler },
      { binding: 1, resource: srcTexture.createView() },
      { binding: 2, resource: { buffer: uniformBuffer } },
    ],
  });

  // Bytes per row must be aligned to 256 bytes in WebGPU copyTextureToBuffer
  const unpaddedBytesPerRow = targetW * 4;
  const bytesPerRow = Math.ceil(unpaddedBytesPerRow / 256) * 256;
  const readBuffer = device.createBuffer({
    size: bytesPerRow * targetH,
    usage: 0x08 | 0x01, // COPY_DST | MAP_READ
  });

  const encoder = device.createCommandEncoder();
  const pass = encoder.beginRenderPass({
    colorAttachments: [
      {
        view: dstTexture.createView(),
        clearValue: { r: 0.02, g: 0.05, b: 0.1, a: 1 },
        loadOp: 'clear',
        storeOp: 'store',
      },
    ],
  });
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, bindGroup);
  pass.draw(3);
  pass.end();

  encoder.copyTextureToBuffer(
    { texture: dstTexture },
    { buffer: readBuffer, bytesPerRow },
    [targetW, targetH, 1]
  );
  device.queue.submit([encoder.finish()]);

  const validationErr = await device.popErrorScope?.();
  const oomErr = await device.popErrorScope?.();
  if (validationErr || oomErr) {
    srcTexture.destroy();
    dstTexture.destroy();
    uniformBuffer.destroy();
    readBuffer.destroy();
    throw new Error((validationErr || oomErr)?.message || 'WebGPU execution error');
  }

  await readBuffer.mapAsync(0x0001); // GPUMapMode.READ
  const mapped = new Uint8Array(readBuffer.getMappedRange());
  const rgba = new Uint8ClampedArray(targetW * targetH * 4);
  for (let y = 0; y < targetH; y++) {
    const srcStart = y * bytesPerRow;
    rgba.set(mapped.subarray(srcStart, srcStart + unpaddedBytesPerRow), y * unpaddedBytesPerRow);
  }
  readBuffer.unmap();

  srcTexture.destroy();
  dstTexture.destroy();
  uniformBuffer.destroy();
  readBuffer.destroy();

  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetW;
  outCanvas.height = targetH;
  const ctx = outCanvas.getContext('2d')!;
  ctx.putImageData(new ImageData(rgba, targetW, targetH), 0, 0);
  return outCanvas;
}

export async function upscaleAndEncodeImage(opts: {
  bitmap: ImageBitmap;
  settings: EnhancementSettings;
  backend: GpuBackend;
  maxTextureSize: number;
  format: ExportFormat;
  quality: number;
  watermark?: WatermarkConfig;
  loadedLogoImg?: HTMLImageElement | null;
  onProgress?: (pct: number) => void;
}): Promise<{
  blob: Blob;
  width: number;
  height: number;
  renderTimeMs: number;
  actualFormatLabel: string;
}> {
  const t0 = performance.now();
  const { width, height } = computeTargetDimensions(
    opts.bitmap.width,
    opts.bitmap.height,
    opts.settings.scaleMode,
    opts.maxTextureSize
  );

  let renderedCanvas: HTMLCanvasElement;
  let cleanupRenderer: (() => void) | undefined;

  const renderWithWebGL2 = (): { canvas: HTMLCanvasElement; cleanup: () => void } => {
    const canvas = document.createElement('canvas');
    const renderer = new WebGL2UpscaleRenderer(canvas);
    renderer.setSourceBitmap(opts.bitmap);
    renderer.render({
      width,
      height,
      srcWidth: opts.bitmap.width,
      srcHeight: opts.bitmap.height,
      settings: opts.settings,
      splitX: 0,
      compareMode: 1,
      zoom: 1,
      panX: 0,
      panY: 0,
    });
    return { canvas, cleanup: () => renderer.dispose() };
  };

  if (opts.backend === 'webgpu') {
    try {
      opts.onProgress?.(25);
      renderedCanvas = await renderWebGPUToCanvas(opts.bitmap, width, height, opts.settings);
      opts.onProgress?.(85);
    } catch {
      try {
        const res = renderWithWebGL2();
        renderedCanvas = res.canvas;
        cleanupRenderer = res.cleanup;
      } catch {
        renderedCanvas = await renderCpuUpscaleToCanvas(
          opts.bitmap,
          width,
          height,
          opts.settings,
          opts.onProgress
        );
      }
    }
  } else if (opts.backend === 'webgl2') {
    opts.onProgress?.(20);
    try {
      const res = renderWithWebGL2();
      renderedCanvas = res.canvas;
      cleanupRenderer = res.cleanup;
      opts.onProgress?.(85);
    } catch {
      renderedCanvas = await renderCpuUpscaleToCanvas(
        opts.bitmap,
        width,
        height,
        opts.settings,
        opts.onProgress
      );
    }
  } else {
    renderedCanvas = await renderCpuUpscaleToCanvas(
      opts.bitmap,
      width,
      height,
      opts.settings,
      opts.onProgress
    );
  }

  let encodeCanvas = renderedCanvas;
  if (opts.watermark?.enabled) {
    try {
      await document.fonts?.ready;
    } catch {
      // continue even if font loading rejects
    }
    const existingCtx = renderedCanvas.getContext('2d');
    if (existingCtx) {
      drawWatermark(existingCtx, width, height, opts.watermark, opts.loadedLogoImg);
    } else {
      const compositeCanvas = document.createElement('canvas');
      compositeCanvas.width = width;
      compositeCanvas.height = height;
      const compCtx = compositeCanvas.getContext('2d');
      if (compCtx) {
        compCtx.drawImage(renderedCanvas, 0, 0, width, height);
        drawWatermark(compCtx, width, height, opts.watermark, opts.loadedLogoImg);
        encodeCanvas = compositeCanvas;
      }
    }
  }

  let actualFormat = opts.format;
  let blob: Blob | null = null;
  try {
    blob = await new Promise<Blob | null>((resolve) =>
      encodeCanvas.toBlob(resolve, actualFormat, opts.quality)
    );

    // Some browsers don't support AVIF encoding yet -> graceful fallback to WebP
    if (!blob || (actualFormat === 'image/avif' && blob.type !== 'image/avif')) {
      actualFormat = 'image/webp';
      blob = await new Promise<Blob | null>((resolve) =>
        encodeCanvas.toBlob(resolve, 'image/webp', opts.quality)
      );
    }

    if (!blob) {
      actualFormat = 'image/png';
      blob = await new Promise<Blob | null>((resolve) =>
        encodeCanvas.toBlob(resolve, 'image/png')
      );
    }
  } finally {
    if (cleanupRenderer) cleanupRenderer();
  }

  if (!blob) throw new Error('Failed to encode upscaled 4K image.');
  opts.onProgress?.(100);

  return {
    blob,
    width,
    height,
    renderTimeMs: performance.now() - t0,
    actualFormatLabel: actualFormat.replace('image/', '').toUpperCase(),
  };
}
