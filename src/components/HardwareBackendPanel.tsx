import React from 'react';
import { BookOpen, Cpu, Gauge, HardDrive, Layers, Wifi, WifiOff } from 'lucide-react';
import type { BackendCapabilities, GpuBackend } from '../types/upscaler';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { PWAInstallButton } from './PWAInstallButton';

interface HardwareBackendPanelProps {
  backend: GpuBackend;
  capabilities: BackendCapabilities;
  compact?: boolean;
  onSelectBackend: (backend: GpuBackend) => void;
  onOpenWelcomeGuide?: () => void;
}

export const HardwareBackendPanel: React.FC<HardwareBackendPanelProps> = ({
  backend,
  capabilities,
  compact = false,
  onSelectBackend,
  onOpenWelcomeGuide,
}) => {
  const isOnline = useOnlineStatus();

  const backends: {
    id: GpuBackend;
    title: string;
    subtitle: string;
    available: boolean;
    detail: string;
  }[] = [
    {
      id: 'webgpu',
      title: 'WebGPU Compute Shader',
      subtitle: 'Next-gen WGSL GPU acceleration for 4K batch passes',
      available: capabilities.webgpuAvailable,
      detail: capabilities.webgpuAdapterName,
    },
    {
      id: 'webgl2',
      title: 'WebGL2 Hardware Shader',
      subtitle: '60fps GLSL ES 3.00 edge-adaptive upsampling & bilateral denoise',
      available: capabilities.webgl2Available,
      detail: capabilities.webgl2Renderer,
    },
    {
      id: 'cpu',
      title: 'CPU Precision Kernel',
      subtitle: 'Multi-pass software convolution fallback for universal compatibility',
      available: true,
      detail: `${capabilities.cpuThreads} logical threads detected`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Hardware Acceleration &amp; Offline Engine
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Select your local GPU compute backend. All RAW decoding and 4K upscaling stay strictly on-device.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenWelcomeGuide && (
            <button
              type="button"
              onClick={onOpenWelcomeGuide}
              className="min-h-[38px] px-3 rounded-xl border border-white/[0.1] bg-[#141C2B] hover:bg-[#1B263B] text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-teal-300" />
              <span>Welcome Guide</span>
            </button>
          )}
          <PWAInstallButton />
        </div>
      </div>

      {/* Backend Selection Cards */}
      <div className={compact ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-1 md:grid-cols-3 gap-3.5'}>
        {backends.map((b) => {
          const active = backend === b.id;
          return (
            <button
              key={b.id}
              type="button"
              disabled={!b.available}
              onClick={() => onSelectBackend(b.id)}
              className={`rounded-2xl border p-4 text-left transition flex flex-col justify-between gap-3 min-h-[148px] ${
                active
                  ? 'border-teal-400/70 bg-gradient-to-br from-teal-400/15 to-[#0A182E]'
                  : b.available
                  ? 'border-[#1B3355] bg-[#091529] hover:border-[#2E5285]'
                  : 'border-[#142540] bg-[#07101F] opacity-55 cursor-not-allowed'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-100">{b.title}</span>
                  <span
                    className={`text-xs font-mono ${
                      active
                        ? 'text-teal-300'
                        : b.available
                        ? 'text-slate-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {active ? 'Active' : b.available ? 'Ready' : 'Unavailable'}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">{b.subtitle}</p>
              </div>
              <div className="text-xs font-mono text-slate-300 truncate pt-2 border-t border-[#172C4B]">
                {b.detail}
              </div>
            </button>
          );
        })}
      </div>

      {/* Hardware & Offline Telemetry Grid */}
      <div className={compact ? 'grid grid-cols-2 gap-2.5' : 'grid grid-cols-2 sm:grid-cols-4 gap-3'}>
        <div className="rounded-2xl border border-[#1B3355] bg-[#091529] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Layers className="w-3.5 h-3.5 text-teal-300" />
            <span>Max Texture Limit</span>
          </div>
          <div className="mt-2 text-lg font-semibold font-mono tabular-nums text-slate-100">
            {capabilities.maxTextureSize}px
          </div>
        </div>

        <div className="rounded-2xl border border-[#1B3355] bg-[#091529] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Cpu className="w-3.5 h-3.5 text-teal-300" />
            <span>CPU Threads</span>
          </div>
          <div className="mt-2 text-lg font-semibold font-mono tabular-nums text-slate-100">
            {capabilities.cpuThreads} cores
          </div>
        </div>

        <div className="rounded-2xl border border-[#1B3355] bg-[#091529] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Gauge className="w-3.5 h-3.5 text-teal-300" />
            <span>4K Render Target</span>
          </div>
          <div className="mt-2 text-lg font-semibold font-mono tabular-nums text-slate-100">
            3840–4096px
          </div>
        </div>

        <div className="rounded-2xl border border-[#1B3355] bg-[#091529] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            {isOnline ? (
              <Wifi className="w-3.5 h-3.5 text-teal-300" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span>Offline Readiness</span>
          </div>
          <div className="mt-2 text-lg font-semibold text-slate-100 flex items-center gap-1.5">
            <HardDrive className="w-4 h-4 text-teal-300" />
            <span>{isOnline ? 'Cached Local' : 'Offline Active'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
