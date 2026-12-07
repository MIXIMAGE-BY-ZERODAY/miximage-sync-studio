/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { AnalysisResults, BitDepth, SampleRate, PlatformId } from "../types";
import { PLATFORM_TARGETS, PLATFORM_ORDER } from "../dsp/platforms";
import { Download, Repeat, Sparkles, FileAudio, Zap, Disc3, Radio } from "lucide-react";

interface BottomBandsPanelProps {
  analysis: AnalysisResults | null;
  activePlatform?: PlatformId;
  onPlatformChange?: (platform: PlatformId) => void;
  isPlayingMastered: boolean;
  onToggleMastered: (mastered: boolean) => void;
  masteredWavUrl: string | null;
  masteredFlacUrl?: string | null;
  exportFormat: "flac" | "wav";
  onExportFormatChange: (format: "flac" | "wav") => void;
  bitDepth?: BitDepth;
  onBitDepthChange?: (bitDepth: BitDepth) => void;
  sampleRate?: SampleRate;
  onSampleRateChange?: (sampleRate: SampleRate) => void;
  file: File | null;
  onRenderMaster: () => void;
  onTriggerGeminiRemaster?: () => void;
  isMastering: boolean;
}

export const BottomBandsPanel: React.FC<BottomBandsPanelProps> = ({
  analysis,
  activePlatform = "youtube",
  onPlatformChange,
  isPlayingMastered,
  onToggleMastered,
  masteredWavUrl,
  masteredFlacUrl,
  exportFormat,
  onExportFormatChange,
  bitDepth = 24,
  onBitDepthChange,
  sampleRate = 48000,
  onSampleRateChange,
  file,
  onRenderMaster,
  onTriggerGeminiRemaster,
  isMastering,
}) => {
  const bassE = analysis?.spectralEnergy?.bass ?? 0.35;
  const midsE = analysis?.spectralEnergy?.mids ?? 0.38;
  const highsE = analysis?.spectralEnergy?.highs ?? 0.27;
  const crest = analysis?.crestFactor ?? 11.5;

  const clampBand = (v: number) => Math.max(18, Math.min(96, Math.round(v)));

  const bands = [
    { label: "SUB BASS", range: "20", val: clampBand(bassE * 175 + (14 - crest) * 1.2), color: "bg-gradient-to-t from-[#785907] to-[#D4AF37]" },
    { label: "BASS", range: "50", val: clampBand(bassE * 210), color: "bg-gradient-to-t from-[#AA820A] to-[#F5D77F]" },
    { label: "LOW MID", range: "200", val: clampBand((bassE * 0.45 + midsE * 0.55) * 205), color: "bg-[#D4AF37]" },
    { label: "MID", range: "1K", val: clampBand(midsE * 215), color: "bg-[#F5D77F]" },
    { label: "HIGH MID", range: "2K", val: clampBand((midsE * 0.55 + highsE * 0.45) * 215), color: "bg-[#E6CA65]" },
    { label: "PRESENCE", range: "5K", val: clampBand(highsE * 255), color: "bg-[#F7E096]" },
    { label: "BRILLIANCE", range: "20K", val: clampBand(highsE * 225 + (crest > 11 ? 6 : 0)), color: "bg-[#D4AF37]" },
  ];

  const currentDownloadUrl = exportFormat === "flac" ? (masteredFlacUrl || masteredWavUrl) : masteredWavUrl;
  const originalFileName = file?.name ? file.name.replace(/\.[^/.]+$/, "") : "Mastered_Track";
  const rateLabel = sampleRate === 48000 ? "48k" : "44.1k";
  const platTag = (activePlatform || "youtube").toUpperCase();
  const downloadFileName = exportFormat === "flac" 
    ? `${originalFileName}_${platTag}_Mastered_${rateLabel}.flac`
    : `${originalFileName}_${platTag}_Mastered_${bitDepth}bit_${rateLabel}.wav`;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {/* 4. FFT SPECTRUM BANDS ANALYZER */}
      <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#141417]/80 backdrop-blur-xl p-4 space-y-3 shadow-xl flex flex-col justify-between">
        <div className="flex items-center gap-2 border-b border-white/10 pb-2.5">
          <span className="font-mono text-[10px] font-extrabold tracking-widest text-white uppercase">
            4. FFT SPECTRUM ANALYZER
          </span>
        </div>

        {/* 7 Band Bars */}
        <div className="flex items-end justify-between gap-1.5 h-24 pt-2">
          {bands.map((band, i) => (
            <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full">
              <div className="w-full bg-[#09090B] rounded-lg overflow-hidden flex-1 flex items-end p-0.5 border border-white/10">
                <div
                  className={`w-full ${band.color} rounded-sm transition-all duration-300 shadow-xs`}
                  style={{ height: `${band.val}%` }}
                />
              </div>
              <span className="font-mono text-[8px] text-[#A1A1AA] font-bold">{band.range}</span>
            </div>
          ))}
        </div>

        <div className="flex justify-between font-mono text-[8px] text-[#A1A1AA] pt-1 border-t border-white/10">
          <span>20</span>
          <span>100</span>
          <span>500</span>
          <span>1K</span>
          <span>5K</span>
          <span>20K</span>
        </div>
      </div>

      {/* 5. A/B COMPARISON */}
      <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#141417]/80 backdrop-blur-xl p-4 space-y-3 flex flex-col justify-between shadow-xl">
        <div className="flex items-center gap-2 border-b border-white/10 pb-2.5">
          <span className="font-mono text-[10px] font-extrabold tracking-widest text-white uppercase">
            5. A/B COMPARISON
          </span>
        </div>

        <div className="flex items-center justify-between font-mono text-[9px] font-bold px-1">
          <span className={!isPlayingMastered ? "text-[#F5D77F] font-extrabold" : "text-[#A1A1AA]"}>
            DRY (ORIGINAL)
          </span>
          <span className={isPlayingMastered ? "text-[#F5D77F] font-extrabold" : "text-[#A1A1AA]"}>
            WET (MASTERED)
          </span>
        </div>

        {/* Mini dual waveform preview */}
        <div className="h-10 w-full rounded-xl bg-[#09090B] border border-white/10 flex items-center justify-center p-1 relative overflow-hidden">
          <div className="w-full flex items-center gap-0.5 h-full opacity-80">
            {Array.from({ length: 40 }).map((_, idx) => (
              <div
                key={idx}
                className={`flex-1 rounded-full ${
                  isPlayingMastered ? "bg-[#F5D77F]" : "bg-white/20"
                }`}
                style={{ height: `${20 + Math.sin(idx * 0.5) * 60}%` }}
              />
            ))}
          </div>
        </div>

        <button
          onClick={() => onToggleMastered(!isPlayingMastered)}
          className={`w-full py-2.5 px-3 rounded-xl border font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-all ${
            isPlayingMastered
              ? "bg-[#D4AF37]/20 border-[#D4AF37] text-[#F5D77F] shadow-sm"
              : "bg-[#09090B] border-white/10 text-white hover:border-[#D4AF37]/50"
          }`}
        >
          <Repeat className="w-4 h-4 text-[#F5D77F]" />
          A / B INSTANT SWITCH ({isPlayingMastered ? "WET" : "DRY"})
        </button>
      </div>

      {/* 6. OFFLINE RENDERING & EXPORT */}
      <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#141417]/80 backdrop-blur-xl p-4 space-y-3 flex flex-col justify-between shadow-xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <span className="font-mono text-[10px] font-extrabold tracking-widest text-white uppercase flex items-center gap-1.5">
            <Radio className="w-3 h-3 text-[#F5D77F]" />
            6. MASTER EXPORT MATRIX
          </span>
          
          {/* Format selector buttons */}
          <div className="flex items-center bg-[#09090B] p-0.5 rounded-lg border border-white/10">
            <button
              onClick={() => onExportFormatChange("wav")}
              className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase transition-all cursor-pointer ${
                exportFormat === "wav"
                  ? "bg-[#F5D77F] text-black font-black shadow-xs"
                  : "text-[#A1A1AA] hover:text-white"
              }`}
            >
              WAV
            </button>
            <button
              onClick={() => onExportFormatChange("flac")}
              className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase transition-all cursor-pointer ${
                exportFormat === "flac"
                  ? "bg-[#F5D77F] text-black font-black shadow-xs"
                  : "text-[#A1A1AA] hover:text-white"
              }`}
            >
              FLAC
            </button>
          </div>
        </div>

        {/* PLATFORM TARGET SELECTOR (FACEBOOK / TIKTOK / YOUTUBE / SPOTIFY) */}
        {onPlatformChange && (
          <div className="space-y-1">
            <div className="flex items-center justify-between font-mono text-[8px] text-[#A1A1AA]">
              <span>PLATFORM TARGET:</span>
              <span className="text-[#F5D77F] font-bold">
                {PLATFORM_TARGETS[activePlatform]?.icon} {PLATFORM_TARGETS[activePlatform]?.label} ({PLATFORM_TARGETS[activePlatform]?.lufs} LUFS)
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1 p-1 bg-[#09090B] rounded-xl border border-white/10 font-mono text-[8px]">
              {(["facebook", "tiktok", "youtube", "spotify"] as PlatformId[]).map((pId) => {
                const p = PLATFORM_TARGETS[pId];
                const isCurr = activePlatform === pId;
                return (
                  <button
                    key={pId}
                    type="button"
                    onClick={() => onPlatformChange(pId)}
                    className={`py-1 px-1 rounded-lg font-bold transition-all cursor-pointer flex flex-col items-center ${
                      isCurr
                        ? "bg-[#D4AF37] text-black font-black shadow-xs"
                        : "text-[#A1A1AA] hover:text-white"
                    }`}
                  >
                    <span>{p.icon} {p.short}</span>
                    <span className="text-[7px] opacity-80">{p.lufs} LU</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* SAMPLE RATE TOGGLE (44.1 kHz vs 48.0 kHz) */}
        {onSampleRateChange && (
          <div className="space-y-1">
            <div className="flex items-center justify-between font-mono text-[8px] text-[#A1A1AA]">
              <span>SAMPLE RATE (RESAMPLING):</span>
              <span className="text-[#F5D77F] font-bold">
                {sampleRate === 48000 ? "48.0 kHz (VIDEO / BROADCAST)" : "44.1 kHz (STREAMING / SUNO)"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#09090B] rounded-xl border border-white/10 font-mono text-[9px]">
              <button
                type="button"
                onClick={() => onSampleRateChange(44100)}
                className={`py-1 px-2 rounded-lg font-bold transition-all cursor-pointer flex flex-col items-center ${
                  sampleRate === 44100
                    ? "bg-[#D4AF37] text-black font-black shadow-xs"
                    : "text-[#A1A1AA] hover:text-white"
                }`}
              >
                <span>44.1 kHz</span>
                <span className="text-[7px] opacity-80">Streaming / Suno</span>
              </button>
              <button
                type="button"
                onClick={() => onSampleRateChange(48000)}
                className={`py-1 px-2 rounded-lg font-bold transition-all cursor-pointer flex flex-col items-center ${
                  sampleRate === 48000
                    ? "bg-[#D4AF37] text-black font-black shadow-xs"
                    : "text-[#A1A1AA] hover:text-white"
                }`}
              >
                <span>48.0 kHz ★</span>
                <span className="text-[7px] opacity-80">Broadcast / HD</span>
              </button>
            </div>
          </div>
        )}

        {/* WAV Bit Depth Selector (16, 24, 32 Bit) */}
        {exportFormat === "wav" && onBitDepthChange && (
          <div className="space-y-1">
            <div className="flex items-center justify-between font-mono text-[8px] text-[#A1A1AA]">
              <span>BIT DEPTH RESOLUTION:</span>
              <span className="text-[#F5D77F] font-bold">
                {bitDepth === 32 ? "32-Bit Float (DAW)" : bitDepth === 24 ? "24-Bit Studio Master" : "16-Bit Red Book"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1 p-1 bg-[#09090B] rounded-xl border border-white/10 font-mono text-[9px]">
              {([16, 24, 32] as BitDepth[]).map((depth) => (
                <button
                  key={depth}
                  type="button"
                  onClick={() => onBitDepthChange(depth)}
                  className={`flex-1 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                    bitDepth === depth
                      ? "bg-[#D4AF37] text-black font-black shadow-xs"
                      : "text-[#A1A1AA] hover:text-white"
                  }`}
                >
                  {depth}-BIT {depth === 32 ? "FLOAT" : ""}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Studio Bitrate & Spec Summary Badge */}
        <div className="flex items-center justify-between p-1.5 rounded-lg bg-[#09090B] border border-white/10 text-center font-mono text-[8px] text-[#A1A1AA]">
          <span className="text-[#F5D77F] font-bold">
            {sampleRate === 48000 ? "48.0 kHz" : "44.1 kHz"}
          </span>
          <span className="text-white/40">/</span>
          <span className="text-white font-bold">
            {exportFormat === "flac" ? "FLAC Lossless" : `${bitDepth}-Bit PCM`}
          </span>
          <span className="text-white/40">/</span>
          <span className="text-[#A1A1AA]">
            {exportFormat === "flac"
              ? "~950 kbps VBR"
              : `${Math.round((sampleRate * bitDepth * 2) / 1000).toLocaleString()} kbps`}
          </span>
          <span className="px-1.5 py-0.2 rounded bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#F5D77F] font-extrabold text-[7px]">
            -1.0 dBTP
          </span>
        </div>

        <div className="space-y-1.5">
          {currentDownloadUrl ? (
            <a
              href={currentDownloadUrl}
              download={downloadFileName}
              className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#D4AF37] via-[#F5D77F] to-[#AA820A] hover:opacity-95 text-black font-mono text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(212,175,55,0.25)] transition-all cursor-pointer"
            >
              <Download className="w-4 h-4 text-black" />
              DOWNLOAD {exportFormat === "wav" ? `${bitDepth}-BIT WAV` : "FLAC"} ({sampleRate === 48000 ? "48k" : "44.1k"})
            </a>
          ) : (
            <button
              onClick={onRenderMaster}
              disabled={isMastering}
              className="w-full py-2.5 px-3 rounded-xl bg-[#09090B] border border-white/10 hover:border-[#D4AF37]/50 text-[#F5D77F] font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 animate-spin text-[#F5D77F]" />
              RENDER & GENERATE {exportFormat === "wav" ? `${bitDepth}-BIT WAV` : "FLAC"} ({sampleRate === 48000 ? "48k" : "44.1k"})
            </button>
          )}

          {onTriggerGeminiRemaster && (
            <button
              type="button"
              onClick={onTriggerGeminiRemaster}
              className="w-full py-1.5 rounded-lg bg-[#18181C] hover:bg-[#222228] border border-[#D4AF37]/30 text-[#F5D77F] font-mono text-[9px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-all"
            >
              <Zap className="w-3 h-3 text-[#F5D77F]" />
              ⚡ AI ARCHITECTURAL REMASTER (GEMINI & AURA)
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

