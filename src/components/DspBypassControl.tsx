/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Shield, Zap, Sparkles, Volume2, Activity, Cpu, Sliders, ToggleLeft, ToggleRight } from "lucide-react";

interface DspBypassControlProps {
  isPlayingMastered: boolean;
  onToggleMastered: (mastered: boolean) => void;
  compressorReductionDb: number;
  limiterReductionDb: number;
  bypassEq?: boolean;
  bypassCompressor?: boolean;
  bypassLimiter?: boolean;
  onToggleEqBypass?: () => void;
  onToggleCompressorBypass?: () => void;
  onToggleLimiterBypass?: () => void;
  hasAudio: boolean;
  styleGenre?: string;
}

export const DspBypassControl: React.FC<DspBypassControlProps> = ({
  isPlayingMastered,
  onToggleMastered,
  compressorReductionDb,
  limiterReductionDb,
  bypassEq = false,
  bypassCompressor = false,
  bypassLimiter = false,
  onToggleEqBypass,
  onToggleCompressorBypass,
  onToggleLimiterBypass,
  hasAudio,
  styleGenre,
}) => {
  // Format gain reduction (which is negative in Web Audio API, e.g. -2.4 dB)
  const compGr = Math.abs(compressorReductionDb);
  const limGr = Math.abs(limiterReductionDb);

  return (
    <div className="rounded-2xl border border-[#D4AF37]/35 bg-[#141417]/90 backdrop-blur-2xl p-4 shadow-2xl relative overflow-hidden">
      {/* Dynamic Ambient Background Glow */}
      <div
        className={`absolute -top-12 -right-12 w-48 h-48 rounded-full blur-3xl pointer-events-none transition-all duration-500 ${
          isPlayingMastered ? "bg-[#D4AF37]/15" : "bg-emerald-500/10"
        }`}
      />

      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 relative z-10">
        {/* Left: Master A/B Switcher */}
        <div className="flex-1 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#F5D77F]" />
              <span className="font-mono text-xs font-black uppercase tracking-wider text-white">
                SIGNAL PATH & REAL-TIME BYPASS COMPARISON
              </span>
            </div>
            <span
              className={`font-mono text-[9px] font-bold px-2 py-0.5 rounded-full border transition-all ${
                !isPlayingMastered
                  ? "bg-emerald-950/60 border-emerald-500/40 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.2)]"
                  : "bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#F5D77F] shadow-[0_0_12px_rgba(212,175,55,0.25)]"
              }`}
            >
              {!isPlayingMastered ? "● RAW SIGNAL (BYPASS)" : "⚡ AI MASTER ACTIVE"}
            </span>
          </div>

          {/* Master Dual Toggle Buttons */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#09090B] border border-white/10">
            <button
              onClick={() => onToggleMastered(false)}
              disabled={!hasAudio}
              className={`py-2.5 px-3 rounded-lg font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-all ${
                !isPlayingMastered && hasAudio
                  ? "bg-[#18181B] text-emerald-400 border border-emerald-500/40 shadow-sm"
                  : "text-[#71717A] hover:text-[#E4E4E7] border border-transparent"
              } disabled:opacity-30 disabled:cursor-not-allowed`}
            >
              <Shield className={`w-4 h-4 ${!isPlayingMastered ? "text-emerald-400" : "text-[#71717A]"}`} />
              <div className="flex flex-col items-start leading-none text-left">
                <span className="text-[11px]">A: RAW SIGNAL (BYPASS)</span>
                <span className="text-[8px] font-sans font-normal opacity-70">Unprocessed Original File</span>
              </div>
            </button>

            <button
              onClick={() => onToggleMastered(true)}
              disabled={!hasAudio}
              className={`py-2.5 px-3 rounded-lg font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-all ${
                isPlayingMastered && hasAudio
                  ? "bg-gradient-to-r from-[#D4AF37] via-[#F5D77F] to-[#AA820A] text-black font-black shadow-[0_0_20px_rgba(212,175,55,0.35)]"
                  : "text-[#71717A] hover:text-[#E4E4E7] border border-transparent"
              } disabled:opacity-30 disabled:cursor-not-allowed`}
            >
              <Zap className={`w-4 h-4 ${isPlayingMastered ? "text-black animate-pulse" : "text-[#71717A]"}`} />
              <div className="flex flex-col items-start leading-none text-left">
                <span className="text-[11px]">B: AI-PROCESSED MASTER</span>
                <span className="text-[8px] font-sans font-normal opacity-85">EQ + Glue Comp + Limiter</span>
              </div>
            </button>
          </div>
        </div>

        {/* Right: Live Dynamics Gain Reduction (GR) Meters & Individual Bypasses */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 lg:border-l lg:border-white/10 lg:pl-4">
          {/* Live Compressor Gain Reduction (GR) Meter */}
          <div className="flex-1 min-w-[130px] p-2.5 rounded-xl bg-[#09090B] border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[9px] font-bold text-[#A1A1AA] uppercase">
                COMP GAIN REDUCTION
              </span>
              <span
                className={`font-mono text-[10px] font-extrabold ${
                  compGr > 0.1 ? "text-[#F5D77F]" : "text-[#71717A]"
                }`}
              >
                {isPlayingMastered ? `-${compGr.toFixed(1)} dB` : "0.0 dB"}
              </span>
            </div>
            {/* LED Visual Reduction Bar */}
            <div className="w-full h-2 rounded-full bg-[#18181B] overflow-hidden flex flex-row-reverse border border-white/5">
              <div
                className={`h-full transition-all duration-75 ${
                  compGr > 4.0
                    ? "bg-rose-500"
                    : compGr > 2.0
                    ? "bg-amber-400"
                    : "bg-[#F5D77F]"
                }`}
                style={{ width: `${isPlayingMastered ? Math.min(100, (compGr / 6) * 100) : 0}%` }}
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[7px] text-[#71717A]">
              <span>-6dB</span>
              <span>-3dB</span>
              <span>0dB (Clean)</span>
            </div>
          </div>

          {/* Live Limiter Reduction Meter */}
          <div className="flex-1 min-w-[130px] p-2.5 rounded-xl bg-[#09090B] border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[9px] font-bold text-[#A1A1AA] uppercase">
                LIMITER CEILING (TP)
              </span>
              <span
                className={`font-mono text-[10px] font-extrabold ${
                  limGr > 0.1 ? "text-rose-400" : "text-[#71717A]"
                }`}
              >
                {isPlayingMastered ? `-${limGr.toFixed(1)} dB` : "0.0 dB"}
              </span>
            </div>
            {/* Limiter Reduction Bar */}
            <div className="w-full h-2 rounded-full bg-[#18181B] overflow-hidden flex flex-row-reverse border border-white/5">
              <div
                className="h-full bg-rose-400 transition-all duration-75"
                style={{ width: `${isPlayingMastered ? Math.min(100, (limGr / 4) * 100) : 0}%` }}
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[7px] text-[#71717A]">
              <span>-4dB</span>
              <span>-1dB</span>
              <span>-1.0 dBTP Target</span>
            </div>
          </div>

          {/* Module Isolated Bypass Toggles */}
          {onToggleEqBypass && onToggleCompressorBypass && onToggleLimiterBypass && (
            <div className="flex flex-col gap-1 w-full sm:w-auto">
              <span className="font-mono text-[8px] font-bold text-[#71717A] uppercase">
                ISOLATE DSP MODULES:
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={onToggleEqBypass}
                  className={`px-2 py-1 rounded text-[9px] font-mono font-bold uppercase transition-all cursor-pointer border ${
                    bypassEq
                      ? "bg-rose-950/40 border-rose-500/40 text-rose-300"
                      : "bg-[#09090B] border-white/10 text-[#A1A1AA] hover:text-white"
                  }`}
                  title="Toggle EQ On/Bypass"
                >
                  EQ {bypassEq ? "OFF" : "ON"}
                </button>
                <button
                  onClick={onToggleCompressorBypass}
                  className={`px-2 py-1 rounded text-[9px] font-mono font-bold uppercase transition-all cursor-pointer border ${
                    bypassCompressor
                      ? "bg-rose-950/40 border-rose-500/40 text-rose-300"
                      : "bg-[#09090B] border-white/10 text-[#A1A1AA] hover:text-white"
                  }`}
                  title="Toggle Dynamics Compressor On/Bypass"
                >
                  COMP {bypassCompressor ? "OFF" : "ON"}
                </button>
                <button
                  onClick={onToggleLimiterBypass}
                  className={`px-2 py-1 rounded text-[9px] font-mono font-bold uppercase transition-all cursor-pointer border ${
                    bypassLimiter
                      ? "bg-rose-950/40 border-rose-500/40 text-rose-300"
                      : "bg-[#09090B] border-white/10 text-[#A1A1AA] hover:text-white"
                  }`}
                  title="Toggle Limiter On/Bypass"
                >
                  LIMIT {bypassLimiter ? "OFF" : "ON"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
