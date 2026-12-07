/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { MasteringPreset, PlatformId } from "../types";
import { PLATFORM_TARGETS, PLATFORM_ORDER } from "../dsp/platforms";
import { RotaryKnob } from "./RotaryKnob";
import { Sparkles, Sliders, Zap, Radio } from "lucide-react";

interface DspRackPanelProps {
  preset: MasteringPreset | null;
  activePlatform?: PlatformId;
  onPlatformChange?: (platform: PlatformId) => void;
  onUpdatePreset: (updated: MasteringPreset) => void;
  onRenderMaster: () => void;
  onTriggerGeminiRemaster?: () => void;
  isMastering: boolean;
  masteringProgress: number;
  bypassCompressor?: boolean;
  bypassLimiter?: boolean;
  bypassEq?: boolean;
  onToggleCompressorBypass?: () => void;
  onToggleLimiterBypass?: () => void;
  onToggleEqBypass?: () => void;
  compressorReductionDb?: number;
  limiterReductionDb?: number;
}

export const DspRackPanel: React.FC<DspRackPanelProps> = ({
  preset,
  activePlatform = "youtube",
  onPlatformChange,
  onUpdatePreset,
  onRenderMaster,
  onTriggerGeminiRemaster,
  isMastering,
  masteringProgress,
  bypassCompressor = false,
  bypassLimiter = false,
  bypassEq = false,
  onToggleCompressorBypass,
  onToggleLimiterBypass,
  onToggleEqBypass,
  compressorReductionDb = 0,
  limiterReductionDb = 0,
}) => {
  if (!preset) {
    return (
      <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#141417]/80 backdrop-blur-xl p-5 flex flex-col items-center justify-center min-h-[400px] text-center shadow-xl">
        <Sliders className="w-10 h-10 text-[#A1A1AA] mb-3" />
        <span className="font-mono text-xs font-bold uppercase tracking-wider text-white">
          DSP RACK STANDBY
        </span>
        <p className="font-sans text-xs text-[#A1A1AA] max-w-xs mt-1">
          Upload audio track to load and configure studio-grade DSP processors.
        </p>
      </div>
    );
  }

  // Value change handlers
  const updateInputGain = (val: number) => {
    onUpdatePreset({ ...preset, inputGain: val });
  };

  const updateLowCutFreq = (val: number) => {
    onUpdatePreset({
      ...preset,
      eq: { ...preset.eq, lowCut: { ...preset.eq.lowCut, frequency: val } },
    });
  };

  const updateLowShelfGain = (val: number) => {
    onUpdatePreset({
      ...preset,
      eq: { ...preset.eq, lowShelf: { ...preset.eq.lowShelf, gain: val } },
    });
  };

  const updateMidPeakGain = (val: number) => {
    onUpdatePreset({
      ...preset,
      eq: { ...preset.eq, midPeak: { ...preset.eq.midPeak, gain: val } },
    });
  };

  const updateHighShelfGain = (val: number) => {
    onUpdatePreset({
      ...preset,
      eq: { ...preset.eq, highShelf: { ...preset.eq.highShelf, gain: val } },
    });
  };

  const updateCompThreshold = (val: number) => {
    onUpdatePreset({
      ...preset,
      compressor: { ...preset.compressor, threshold: val },
    });
  };

  const updateCompRatio = (val: number) => {
    onUpdatePreset({
      ...preset,
      compressor: { ...preset.compressor, ratio: val },
    });
  };

  const updateCompAttack = (val: number) => {
    onUpdatePreset({
      ...preset,
      compressor: { ...preset.compressor, attack: val / 1000 }, // convert ms to s
    });
  };

  const updateCompRelease = (val: number) => {
    onUpdatePreset({
      ...preset,
      compressor: { ...preset.compressor, release: val / 1000 },
    });
  };

  const updateMakeupGain = (val: number) => {
    onUpdatePreset({ ...preset, makeupGain: val });
  };

  const updateLimiterCeiling = (val: number) => {
    onUpdatePreset({
      ...preset,
      limiter: { ...preset.limiter, ceiling: val, threshold: val },
    });
  };

  return (
    <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#141417]/80 backdrop-blur-xl p-4 space-y-4 shadow-xl">
      {/* Rack Header */}
      <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-3">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-[#F5D77F]" />
          <h2 className="font-mono text-xs font-extrabold uppercase tracking-widest text-white">
            DSP RACK
          </h2>
        </div>
        <span className="font-mono text-[9px] font-bold text-[#F5D77F] bg-[#09090B] border border-[#D4AF37]/40 px-2 py-0.5 rounded-md uppercase shadow-xs">
          BS.1770-5 • 8x dBTP
        </span>
      </div>

      {/* 0. PLATFORM TARGETING (FACEBOOK / TIKTOK / YOUTUBE / SPOTIFY) */}
      <div className="p-3 rounded-xl border border-[#D4AF37]/30 bg-[#09090B]/90 backdrop-blur-md space-y-2 shadow-inner">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] font-bold text-[#F5D77F] uppercase flex items-center gap-1.5">
            <Radio className="w-3 h-3 text-[#F5D77F]" />
            ⓪ PLATFORM TARGET (FB / TT / YT)
          </span>
          <span className="font-mono text-[8px] font-bold text-black bg-[#F5D77F] px-1.5 py-0.2 rounded">
            {PLATFORM_TARGETS[preset.platform || activePlatform]?.lufs ?? -14} LUFS / -1.0 dBTP
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          {PLATFORM_ORDER.slice(0, 4).map((pId) => {
            const p = PLATFORM_TARGETS[pId];
            const isSelected = (preset.platform || activePlatform) === pId;
            return (
              <button
                key={pId}
                type="button"
                onClick={() => onPlatformChange && onPlatformChange(pId)}
                className={`px-2 py-1.5 rounded-lg border font-mono text-[9px] font-bold uppercase flex items-center justify-between cursor-pointer transition-all ${
                  isSelected
                    ? "bg-gradient-to-r from-[#D4AF37] via-[#F5D77F] to-[#AA820A] text-black border-[#F5D77F] font-black shadow-[0_0_12px_rgba(212,175,55,0.3)]"
                    : "bg-[#141417] text-[#D4D4D8] border-white/10 hover:border-[#D4AF37]/50 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-1 truncate">
                  <span>{p.icon}</span>
                  <span>{p.short}</span>
                </span>
                <span className={`text-[8px] ${isSelected ? "text-black font-black" : "text-[#F5D77F]"}`}>
                  {p.lufs} LU
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-1 pt-0.5">
          {PLATFORM_ORDER.slice(4).map((pId) => {
            const p = PLATFORM_TARGETS[pId];
            const isSelected = (preset.platform || activePlatform) === pId;
            return (
              <button
                key={pId}
                type="button"
                onClick={() => onPlatformChange && onPlatformChange(pId)}
                className={`px-1.5 py-1 rounded-lg border font-mono text-[8px] font-bold uppercase flex items-center justify-center gap-1 cursor-pointer transition-all ${
                  isSelected
                    ? "bg-[#D4AF37]/25 text-[#F5D77F] border-[#D4AF37] font-black"
                    : "bg-[#141417] text-[#A1A1AA] border-white/5 hover:border-white/20 hover:text-white"
                }`}
              >
                <span>{p.icon}</span>
                <span>{p.short}</span>
              </button>
            );
          })}
        </div>

        <p className="font-sans text-[9px] text-[#A1A1AA] leading-tight pt-0.5">
          {PLATFORM_TARGETS[preset.platform || activePlatform]?.note}
        </p>
      </div>

      {/* 1. INPUT GAIN (STAGING) */}
      <div className="p-3 rounded-xl border border-white/10 bg-[#09090B]/90 backdrop-blur-md space-y-2 hover:border-[#D4AF37]/35 transition-all">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] font-bold text-[#F5D77F] uppercase flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]"></span>
            ① INPUT GAIN (STAGING)
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <RotaryKnob
            label="GAIN"
            value={preset.inputGain}
            min={-6}
            max={6}
            step={0.1}
            unit="dB"
            onChange={updateInputGain}
            size={48}
          />
          <p className="font-sans text-[10px] text-[#A1A1AA] leading-tight flex-1">
            ปรับระดับสัญญาณเข้า เพื่อให้เหมาะสมกับการประมวลผล
          </p>
        </div>
      </div>

      {/* 2. HIGH PASS FILTER */}
      <div className="p-3 rounded-xl border border-white/10 bg-[#09090B]/90 backdrop-blur-md space-y-2 hover:border-[#D4AF37]/35 transition-all">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] font-bold text-[#F5D77F] uppercase flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]"></span>
            ② HIGH PASS FILTER
          </span>
          <span className="font-mono text-[9px] text-[#A1A1AA]">24 dB / Octave</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <RotaryKnob
            label="CUT FREQ"
            value={preset.eq.lowCut.frequency}
            min={20}
            max={100}
            step={1}
            unit="Hz"
            onChange={updateLowCutFreq}
            size={48}
          />
          <p className="font-sans text-[10px] text-[#A1A1AA] leading-tight flex-1">
            ตัดความถี่ต่ำส่วนเกินและ Subsonic Mud ป้องกันเสียงพร่ามัว
          </p>
        </div>
      </div>

      {/* 3. PARAMETRIC EQ (3-BAND) */}
      <div className={`p-3 rounded-xl border ${bypassEq ? "border-rose-500/30 bg-rose-950/10" : "border-white/10 bg-[#09090B]/90"} backdrop-blur-md space-y-2 hover:border-[#D4AF37]/35 transition-all`}>
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] font-bold text-[#F5D77F] uppercase flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${bypassEq ? "bg-rose-500" : "bg-[#D4AF37]"}`}></span>
            ③ PARAMETRIC EQ (3-BAND)
          </span>
          {onToggleEqBypass && (
            <button
              onClick={onToggleEqBypass}
              className={`px-1.5 py-0.5 rounded text-[8px] font-mono font-bold uppercase transition-all cursor-pointer border ${
                bypassEq ? "bg-rose-900/50 border-rose-500/40 text-rose-300" : "bg-[#18181B] border-white/10 text-[#A1A1AA] hover:text-white"
              }`}
            >
              {bypassEq ? "BYPASSED" : "ACTIVE"}
            </button>
          )}
        </div>
        <div className={`grid grid-cols-3 gap-2 pt-1 ${bypassEq ? "opacity-40 pointer-events-none" : ""}`}>
          <RotaryKnob
            label="LOW SHELF"
            value={preset.eq.lowShelf.gain}
            min={-4}
            max={4}
            step={0.1}
            unit="dB"
            onChange={updateLowShelfGain}
            subtext={`${preset.eq.lowShelf.frequency} Hz`}
            size={44}
          />
          <RotaryKnob
            label="MID BELL"
            value={preset.eq.midPeak.gain}
            min={-4}
            max={4}
            step={0.1}
            unit="dB"
            onChange={updateMidPeakGain}
            subtext={`${(preset.eq.midPeak.frequency / 1000).toFixed(1)} kHz`}
            size={44}
          />
          <RotaryKnob
            label="HIGH SHELF"
            value={preset.eq.highShelf.gain}
            min={-4}
            max={4}
            step={0.1}
            unit="dB"
            onChange={updateHighShelfGain}
            subtext={`${(preset.eq.highShelf.frequency / 1000).toFixed(1)} kHz`}
            size={44}
          />
        </div>
      </div>

      {/* 4. COMPRESSOR (GLUE) */}
      <div className={`p-3 rounded-xl border ${bypassCompressor ? "border-rose-500/30 bg-rose-950/10" : "border-white/10 bg-[#09090B]/90"} backdrop-blur-md space-y-2 hover:border-[#D4AF37]/35 transition-all`}>
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] font-bold text-[#F5D77F] uppercase flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${bypassCompressor ? "bg-rose-500" : "bg-[#D4AF37]"}`}></span>
            ④ COMPRESSOR (GLUE)
          </span>
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[8px] font-bold text-[#F5D77F] bg-[#18181B] px-1.5 py-0.5 rounded border border-white/10">
              GR: -{Math.abs(compressorReductionDb).toFixed(1)} dB
            </span>
            {onToggleCompressorBypass && (
              <button
                onClick={onToggleCompressorBypass}
                className={`px-1.5 py-0.5 rounded text-[8px] font-mono font-bold uppercase transition-all cursor-pointer border ${
                  bypassCompressor ? "bg-rose-900/50 border-rose-500/40 text-rose-300" : "bg-[#18181B] border-white/10 text-[#A1A1AA] hover:text-white"
                }`}
              >
                {bypassCompressor ? "BYPASSED" : "ACTIVE"}
              </button>
            )}
          </div>
        </div>
        <div className={bypassCompressor ? "opacity-40 pointer-events-none" : ""}>
          <div className="grid grid-cols-3 gap-2 pt-1">
            <RotaryKnob
              label="THRESH"
              value={preset.compressor.threshold}
              min={-28}
              max={-6}
              step={0.5}
              unit="dB"
              onChange={updateCompThreshold}
              size={42}
            />
            <RotaryKnob
              label="RATIO"
              value={preset.compressor.ratio}
              min={1.2}
              max={3.5}
              step={0.1}
              unit=":1"
              onChange={updateCompRatio}
              size={42}
            />
            <RotaryKnob
              label="ATTACK"
              value={Math.round(preset.compressor.attack * 1000)}
              min={5}
              max={80}
              step={1}
              unit="ms"
              onChange={updateCompAttack}
              size={42}
            />
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/10">
            <RotaryKnob
              label="RELEASE"
              value={Math.round(preset.compressor.release * 1000)}
              min={50}
              max={300}
              step={5}
              unit="ms"
              onChange={updateCompRelease}
              size={40}
            />
            <RotaryKnob
              label="KNEE"
              value={preset.compressor.knee}
              min={0}
              max={12}
              step={1}
              unit="dB"
              onChange={(val) =>
                onUpdatePreset({
                  ...preset,
                  compressor: { ...preset.compressor, knee: val },
                })
              }
              size={40}
            />
          </div>
        </div>
      </div>

      {/* 5. MAKEUP GAIN */}
      <div className={`p-3 rounded-xl border border-white/10 bg-[#09090B]/90 backdrop-blur-md space-y-2 hover:border-[#D4AF37]/35 transition-all ${bypassCompressor ? "opacity-40" : ""}`}>
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] font-bold text-[#F5D77F] uppercase flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]"></span>
            ⑤ MAKEUP GAIN
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <RotaryKnob
            label="MAKEUP"
            value={preset.makeupGain}
            min={0}
            max={4}
            step={0.1}
            unit="dB"
            onChange={updateMakeupGain}
            size={46}
          />
          <p className="font-sans text-[10px] text-[#A1A1AA] leading-tight flex-1">
            เพิ่มระดับเพื่อชดเชยความดังหลังบีบอัดสัญญาณ
          </p>
        </div>
      </div>

      {/* 6. BRICKWALL LIMITER */}
      <div className={`p-3 rounded-xl border ${bypassLimiter ? "border-rose-500/30 bg-rose-950/10" : "border-white/10 bg-[#09090B]/90"} backdrop-blur-md space-y-2 hover:border-[#D4AF37]/35 transition-all`}>
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] font-bold text-[#F5D77F] uppercase flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${bypassLimiter ? "bg-rose-500" : "bg-[#D4AF37]"}`}></span>
            ⑥ BRICKWALL LIMITER
          </span>
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[8px] font-bold text-rose-300 bg-[#18181B] px-1.5 py-0.5 rounded border border-white/10">
              TP GR: -{Math.abs(limiterReductionDb).toFixed(1)} dB
            </span>
            {onToggleLimiterBypass && (
              <button
                onClick={onToggleLimiterBypass}
                className={`px-1.5 py-0.5 rounded text-[8px] font-mono font-bold uppercase transition-all cursor-pointer border ${
                  bypassLimiter ? "bg-rose-900/50 border-rose-500/40 text-rose-300" : "bg-[#18181B] border-white/10 text-[#A1A1AA] hover:text-white"
                }`}
              >
                {bypassLimiter ? "BYPASSED" : "ACTIVE"}
              </button>
            )}
          </div>
        </div>
        <div className={`flex items-center justify-between gap-3 ${bypassLimiter ? "opacity-40 pointer-events-none" : ""}`}>
          <RotaryKnob
            label="CEILING"
            value={preset.limiter.ceiling}
            min={-3}
            max={0}
            step={0.1}
            unit="dBTP"
            onChange={updateLimiterCeiling}
            size={46}
          />
          <p className="font-sans text-[10px] text-[#A1A1AA] leading-tight flex-1">
            ป้องกันการคลิป True Peak ควบคุมระดับความดังสูงสุดสำหรับสตรีมมิ่ง
          </p>
        </div>
      </div>

      {/* Action Buttons: 1. AI Remastering Modal Trigger | 2. Direct DSP Render */}
      <div className="space-y-2 pt-1">
        {onTriggerGeminiRemaster && (
          <button
            type="button"
            onClick={onTriggerGeminiRemaster}
            disabled={isMastering}
            className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] via-[#F5D77F] to-[#AA820A] hover:opacity-95 disabled:opacity-50 text-black font-mono font-black text-xs uppercase tracking-widest shadow-[0_0_25px_rgba(212,175,55,0.35)] flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98]"
          >
            <Zap className="w-4 h-4 text-black fill-black" />
            ⚡ AI REMASTER (MULTI-MODEL)
          </button>
        )}

        <button
          type="button"
          onClick={onRenderMaster}
          disabled={isMastering}
          className="w-full py-2.5 px-3 rounded-xl bg-[#09090B] border border-white/10 hover:border-[#D4AF37]/50 disabled:opacity-50 text-white font-mono text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-all"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#F5D77F]" />
          {isMastering ? `RENDERING... (${masteringProgress}%)` : "RENDER DSP MANUALLY"}
        </button>
      </div>
    </div>
  );
};
