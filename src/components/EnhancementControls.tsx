import React from 'react';
import { RotateCcw, SlidersHorizontal, Sparkles } from 'lucide-react';
import type {
  EnhancementProfile,
  EnhancementSettings,
  ScaleMode,
} from '../types/upscaler';
import { DEFAULT_SETTINGS, PROFILE_PRESETS } from '../types/upscaler';

interface EnhancementControlsProps {
  settings: EnhancementSettings;
  section?: 'enhance' | 'tone' | 'all';
  onChange: (next: EnhancementSettings) => void;
  onReset: () => void;
}

const SCALE_OPTIONS: { id: ScaleMode; label: string; hint: string }[] = [
  { id: '2x', label: '2×', hint: 'Double' },
  { id: '3x', label: '3×', hint: 'Triple' },
  { id: '4x', label: '4×', hint: 'Quad' },
  { id: 'uhd4k', label: '4K UHD', hint: '3840px' },
  { id: 'dci4k', label: '4K DCI', hint: '4096px' },
];

export const EnhancementControls: React.FC<EnhancementControlsProps> = ({
  settings,
  section = 'all',
  onChange,
  onReset,
}) => {
  const applyProfile = (profile: EnhancementProfile) => {
    const preset = PROFILE_PRESETS[profile];
    onChange({
      ...settings,
      profile,
      ...preset.values,
    });
  };

  const updateField = <K extends keyof EnhancementSettings>(
    key: K,
    val: EnhancementSettings[K]
  ) => {
    onChange({ ...settings, [key]: val });
  };

  const isModified =
    settings.detailRecovery !== DEFAULT_SETTINGS.detailRecovery ||
    settings.noiseReduction !== DEFAULT_SETTINGS.noiseReduction ||
    settings.edgeCrispness !== DEFAULT_SETTINGS.edgeCrispness ||
    settings.filmGrain !== DEFAULT_SETTINGS.filmGrain ||
    settings.exposure !== DEFAULT_SETTINGS.exposure ||
    settings.clarity !== DEFAULT_SETTINGS.clarity ||
    settings.vibrance !== DEFAULT_SETTINGS.vibrance;

  return (
    <div className="space-y-5">
      {/* Output Resolution / Scale (shown in Enhance or All) */}
      {(section === 'enhance' || section === 'all') && (
        <>
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-200">Target Output Scale</span>
              {isModified && (
                <button
                  type="button"
                  onClick={onReset}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#161D2B] hover:bg-[#1E283B] border border-white/10 text-[11px] font-medium text-teal-300 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {SCALE_OPTIONS.map((opt) => {
                const active = settings.scaleMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateField('scaleMode', opt.id)}
                    className={`min-h-[44px] rounded-xl border px-1 py-1.5 text-center transition flex flex-col items-center justify-center cursor-pointer ${
                      active
                        ? 'border-teal-400/65 bg-teal-400/15 text-teal-200'
                        : 'border-white/[0.08] bg-[#0B0F17] text-slate-400 hover:text-slate-200 hover:border-white/20'
                    }`}
                  >
                    <span className="text-xs font-semibold whitespace-nowrap">{opt.label}</span>
                    <span className="text-[10px] text-slate-400 leading-tight">{opt.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Enhancement Profile */}
          <div>
            <div className="flex items-center gap-1.5 mb-2">
              <Sparkles className="w-3.5 h-3.5 text-teal-400" />
              <span className="text-xs font-semibold text-slate-200">Reconstruction Model</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(PROFILE_PRESETS) as EnhancementProfile[]).map((key) => {
                const p = PROFILE_PRESETS[key];
                const active = settings.profile === key;
                const isEditorial = key === 'editorial_skin';
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applyProfile(key)}
                    className={`min-h-[42px] rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                      isEditorial ? 'col-span-2 flex items-center justify-between gap-2' : ''
                    } ${
                      active
                        ? 'border-teal-400/65 bg-teal-400/12 text-white'
                        : 'border-white/[0.08] bg-[#0B0F17] text-slate-400 hover:text-slate-200 hover:border-white/20'
                    }`}
                  >
                    <div className="text-xs font-semibold text-inherit truncate">{p.label}</div>
                    {isEditorial && (
                      <span className="text-[10px] font-mono text-teal-300/90 shrink-0">
                        Natural Pores · Body &amp; Portrait
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-slate-400 leading-relaxed">
              {PROFILE_PRESETS[settings.profile].summary}
            </p>
          </div>

          {/* Core Detail, Denoise, Sharpness & Film Grain Sliders */}
          <div className="space-y-3.5 pt-2 border-t border-white/[0.08]">
            <SliderRow
              label="Texture & Detail Recovery"
              value={settings.detailRecovery}
              display={`${settings.detailRecovery}%`}
              min={0}
              max={100}
              step={1}
              onChange={(v) => updateField('detailRecovery', v)}
            />
            <SliderRow
              label="Noise Reduction"
              value={settings.noiseReduction}
              display={`${settings.noiseReduction}%`}
              min={0}
              max={100}
              step={1}
              onChange={(v) => updateField('noiseReduction', v)}
            />
            <SliderRow
              label="Edge Crispness"
              value={settings.edgeCrispness}
              display={`${settings.edgeCrispness}%`}
              min={0}
              max={100}
              step={1}
              onChange={(v) => updateField('edgeCrispness', v)}
            />
            <FilmGrainSlider
              value={settings.filmGrain}
              onChange={(v) => updateField('filmGrain', v)}
            />
          </div>
        </>
      )}

      {/* RAW Tone & Micro-Contrast */}
      {(section === 'tone' || section === 'all') && (
        <div
          className={`space-y-4 ${
            section === 'all' ? 'pt-3 border-t border-white/[0.08]' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-teal-400" />
              <span className="text-xs font-semibold text-slate-200">
                RAW Tone &amp; Micro-Contrast
              </span>
            </div>
            {section === 'tone' && isModified && (
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#161D2B] hover:bg-[#1E283B] border border-white/10 text-[11px] font-medium text-teal-300 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>

          <SliderRow
            label="Exposure (EV)"
            value={settings.exposure}
            display={`${settings.exposure >= 0 ? '+' : ''}${settings.exposure.toFixed(2)} EV`}
            min={-1.5}
            max={1.5}
            step={0.05}
            onChange={(v) => updateField('exposure', v)}
          />
          <SliderRow
            label="Local Clarity"
            value={settings.clarity}
            display={`${settings.clarity}%`}
            min={0}
            max={100}
            step={1}
            onChange={(v) => updateField('clarity', v)}
          />
          <SliderRow
            label="Color Vibrance"
            value={settings.vibrance}
            display={`${settings.vibrance >= 0 ? '+' : ''}${settings.vibrance}`}
            min={-50}
            max={50}
            step={1}
            onChange={(v) => updateField('vibrance', v)}
          />

          {section === 'tone' && (
            <div className="pt-2 border-t border-white/[0.08]">
              <FilmGrainSlider
                value={settings.filmGrain}
                onChange={(v) => updateField('filmGrain', v)}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface SliderRowProps {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  display,
  min,
  max,
  step,
  onChange,
}) => {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-xs font-medium text-slate-300">{label}</label>
        <span className="text-xs font-mono font-semibold tabular-nums text-teal-300">
          {display}
        </span>
      </div>
      <div className="h-7 flex items-center">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          style={{
            background: `linear-gradient(to right, #2DD4BF 0%, #14B8A6 ${pct}%, #1A2436 ${pct}%, #1A2436 100%)`,
          }}
          className="studio-slider"
        />
      </div>
    </div>
  );
};

interface FilmGrainSliderProps {
  value: number;
  onChange: (value: number) => void;
}

const FilmGrainSlider: React.FC<FilmGrainSliderProps> = ({ value, onChange }) => {
  const isEnabled = value > 0;

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-300">Film Grain</label>
          <button
            type="button"
            onClick={() => onChange(isEnabled ? 0 : DEFAULT_SETTINGS.filmGrain)}
            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer ${
              isEnabled
                ? 'bg-teal-400/15 border-teal-400/40 text-teal-200 hover:bg-teal-400/25'
                : 'bg-[#111724] border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            {isEnabled ? 'Turn Off' : `On (${DEFAULT_SETTINGS.filmGrain}%)`}
          </button>
        </div>
        <span
          className={`text-xs font-mono font-semibold tabular-nums ${
            isEnabled ? 'text-teal-300' : 'text-slate-500'
          }`}
        >
          {isEnabled ? `${value}%` : 'Off'}
        </span>
      </div>
      <div className="h-7 flex items-center">
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={value}
          onChange={(e) => onChange(parseInt(e.target.value, 10))}
          style={{
            background: `linear-gradient(to right, #2DD4BF 0%, #14B8A6 ${value}%, #1A2436 ${value}%, #1A2436 100%)`,
          }}
          className="studio-slider"
        />
      </div>
    </div>
  );
};
