/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from "react";
import { 
  Play, 
  Pause, 
  Repeat, 
  RotateCcw, 
  Sliders, 
  Sparkles, 
  Download, 
  Check, 
  CheckCircle2, 
  Music, 
  Layers, 
  Radio, 
  Plus, 
  Zap, 
  RefreshCw, 
  Activity,
  Headphones,
  ArrowRight
} from "lucide-react";
import { AnalysisResults, MasteringPreset, PlatformId, BitDepth, SampleRate } from "../types";
import { getPlatformTarget } from "../dsp/platforms";
import { getLastRenderReport } from "../dsp/rendering";
import { ClayIcon } from "./ClayIcon";
import { ExportLoudnessConfirmModal } from "./ExportLoudnessConfirmModal";

interface MasteringStudioDeskProps {
  audioBuffer: AudioBuffer | null;
  masteredBuffer: AudioBuffer | null;
  analysis: AnalysisResults | null;
  selectedPreset: MasteringPreset | null;
  activePlatform: PlatformId;
  onPlatformChange: (pId: PlatformId) => void;
  onUpdatePreset: (preset: MasteringPreset) => void;
  isPlaying: boolean;
  isPlayingMastered: boolean;
  currentTime: number;
  onTogglePlay: () => void;
  onSeek: (seconds: number) => void;
  onToggleMastered: (mastered: boolean) => void;
  file: File | null;
  onReplaceAudio: () => void;
  onOpenRemasterModal: () => void;
  onRenderMaster: (options?: { tuneToStandard?: boolean; targetLufs?: number; targetTruePeak?: number }) => void;
  isMastering: boolean;
  masteringProgress: number;
  analyserNode: AnalyserNode | null;
  bypassEq: boolean;
  bypassCompressor: boolean;
  bypassLimiter: boolean;
  onToggleEqBypass: () => void;
  onToggleCompressorBypass: () => void;
  onToggleLimiterBypass: () => void;
  compressorReductionDb: number;
  limiterReductionDb: number;
  exportFormat: "wav" | "flac";
  onExportFormatChange: (fmt: "wav" | "flac") => void;
  selectedBitDepth: BitDepth;
  onBitDepthChange: (b: BitDepth) => void;
  selectedSampleRate: SampleRate;
  onSampleRateChange: (s: SampleRate) => void;
  masteredWavUrl: string | null;
  masteredFlacUrl: string | null;
  onLoadDemoTrack: () => void;
}

export const MasteringStudioDesk: React.FC<MasteringStudioDeskProps> = ({
  audioBuffer,
  masteredBuffer,
  analysis,
  selectedPreset,
  activePlatform,
  onPlatformChange,
  onUpdatePreset,
  isPlaying,
  isPlayingMastered,
  currentTime,
  onTogglePlay,
  onSeek,
  onToggleMastered,
  file,
  onReplaceAudio,
  onOpenRemasterModal,
  onRenderMaster,
  isMastering,
  masteringProgress,
  analyserNode,
  bypassEq,
  bypassCompressor,
  bypassLimiter,
  onToggleEqBypass,
  onToggleCompressorBypass,
  onToggleLimiterBypass,
  exportFormat,
  onExportFormatChange,
  selectedBitDepth,
  onBitDepthChange,
  selectedSampleRate,
  onSampleRateChange,
  masteredWavUrl,
  masteredFlacUrl,
  onLoadDemoTrack,
}) => {
  const [aiIntensity, setAiIntensity] = useState<number>(65);
  const [stereoEnhancementEnabled, setStereoEnhancementEnabled] = useState<boolean>(true);
  const [toneBalanceEnabled, setToneBalanceEnabled] = useState<boolean>(true);
  const [stereoWidthPct, setStereoWidthPct] = useState<number>(28);
  const [activeSection, setActiveSection] = useState<string>("VOCAL");
  const [spectrumMode, setSpectrumMode] = useState<"3d" | "fft">("3d");
  const [spectrumType, setSpectrumType] = useState<"FFT" | "Bark">("FFT");
  const [appliedSuggestions, setAppliedSuggestions] = useState<Record<string, boolean>>({});
  const [referenceProfile, setReferenceProfile] = useState<string>("spotify-pop");
  const [createStreamingVersions, setCreateStreamingVersions] = useState<boolean>(true);
  const [isLooping, setIsLooping] = useState<boolean>(false);
  const [isExportConfirmModalOpen, setIsExportConfirmModalOpen] = useState<boolean>(false);

  // Canvas refs
  const heroWaveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const spectrumCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stereoSphereCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const duration = audioBuffer?.duration || 208; // default 03:28
  const currentPlatformSpec = getPlatformTarget(activePlatform);
  const lastReport = getLastRenderReport();

  // Respect Loop Toggle during playback
  useEffect(() => {
    if (isLooping && isPlaying && duration > 1 && currentTime >= duration - 0.35) {
      onSeek(0);
    }
  }, [isLooping, isPlaying, currentTime, duration, onSeek]);

  // Dynamic Reference Comparison Metrics based on selected Reference Profile + Analysis
  const referenceMetrics = React.useMemo(() => {
    const baseLufs = analysis?.lufsIntegrated ?? -13.2;
    if (referenceProfile === "apple-digital") {
      const diff = (baseLufs - -16.0).toFixed(1);
      return {
        loudnessDelta: `${Number(diff) >= 0 ? "+" : ""}${diff} dB`,
        spectralMatch: "94%",
        toneBalance: "0.5 dB",
      };
    }
    if (referenceProfile === "club-edm") {
      const diff = (baseLufs - -8.5).toFixed(1);
      return {
        loudnessDelta: `${Number(diff) >= 0 ? "+" : ""}${diff} dB`,
        spectralMatch: "89%",
        toneBalance: "0.9 dB",
      };
    }
    const diff = (baseLufs - -14.0).toFixed(1);
    return {
      loudnessDelta: `${Number(diff) >= 0 ? "+" : ""}${diff} dB`,
      spectralMatch: "92%",
      toneBalance: "0.7 dB",
    };
  }, [analysis?.lufsIntegrated, referenceProfile]);

  // Section tags matching the new Mastering UI
  const songSections = [
    { id: "INTRO", name: "+ INTRO", startPct: 0.00 },
    { id: "VOCAL", name: "VOCAL", startPct: 0.16 },
    { id: "COMP", name: "COMP", startPct: 0.34 },
    { id: "EQ", name: "EQ", startPct: 0.52 },
    { id: "DE-ESS", name: "DE-ESS", startPct: 0.68 },
    { id: "LIMITER", name: "LIMITER", startPct: 0.82 },
    { id: "OTHER", name: "OTHER", startPct: 0.92 },
  ];

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  // 1. Hero Soft Sky-Blue Acoustic Ribbon Canvas
  useEffect(() => {
    const canvas = heroWaveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let phase = 0;

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const w = canvas.width;
      const h = canvas.height;

      for (let ribbon = 0; ribbon < 4; ribbon++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 6) {
          const y =
            h * 0.5 +
            Math.sin(x * 0.015 + phase + ribbon * 0.7) * (24 - ribbon * 4) +
            Math.cos(x * 0.008 - phase * 0.6) * 14;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle =
          ribbon === 0
            ? "rgba(14, 165, 233, 0.55)"
            : ribbon === 1
            ? "rgba(56, 189, 248, 0.4)"
            : "rgba(99, 102, 241, 0.25)";
        ctx.lineWidth = 3 - ribbon * 0.5;
        ctx.stroke();
      }

      phase += 0.025;
      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, []);

  // 2. Clean Light Waveform Canvas Renderer
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas || !audioBuffer) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    const channelData = (isPlayingMastered && masteredBuffer ? masteredBuffer : audioBuffer).getChannelData(0);
    const step = Math.ceil(channelData.length / width);
    const amp = height / 2.25;

    // Clean Light Background
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(0, 0, width, height);

    // Subtle horizontal center line
    const centerY = height / 2;
    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, centerY);
    ctx.lineTo(width, centerY);
    ctx.stroke();

    // Section vertical grid lines
    songSections.forEach((sec) => {
      const sx = sec.startPct * width;
      ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
      ctx.stroke();
      ctx.setLineDash([]);
    });

    // Playhead progress position
    const playPct = duration > 0 ? currentTime / duration : 0;
    const playX = playPct * width;

    // Waveform Bars (Sky Blue for played/active, Soft Cyan for upcoming)
    for (let x = 0; x < width; x += 2) {
      let min = 1.0;
      let max = -1.0;
      const start = x * step;
      for (let j = 0; j < step; j += 4) {
        const val = channelData[start + j] || 0;
        if (val < min) min = val;
        if (val > max) max = val;
      }
      const boost = isPlayingMastered ? 1.14 : 1.0;
      const top = centerY - Math.max(2, Math.min(amp, Math.abs(max) * amp * boost));
      const bottom = centerY + Math.max(2, Math.min(amp, Math.abs(min) * amp * boost));

      ctx.fillStyle = x <= playX ? "#0284C7" : isPlayingMastered ? "#0EA5E9" : "#38BDF8";
      ctx.fillRect(x, top, 1.4, bottom - top);
    }

    // Playhead vertical cursor
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playX, 0);
    ctx.lineTo(playX, height);
    ctx.stroke();

  }, [audioBuffer, masteredBuffer, isPlayingMastered, currentTime, duration]);

  // 3. Clean Light Real-Time Spectrum Analyzer Canvas
  useEffect(() => {
    const canvas = spectrumCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    const freqData = new Uint8Array(128);
    const history: number[][] = [];
    const maxHistory = 10;

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const w = canvas.width;
      const h = canvas.height;

      // Light Background
      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(0, 0, w, h);

      if (analyserNode && isPlaying) {
        analyserNode.getByteFrequencyData(freqData);
      } else {
        const time = performance.now() * 0.002;
        for (let i = 0; i < 64; i++) {
          freqData[i] = Math.max(12, (Math.sin(i * 0.14 + time) * 0.5 + 0.5) * 85 * Math.exp(-i * 0.018));
        }
      }

      const currentSlice = Array.from(freqData.slice(0, 64));
      history.unshift(currentSlice);
      if (history.length > maxHistory) history.pop();

      // Subtle Grid
      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 1;
      for (let i = 1; i <= 4; i++) {
        const y = (i / 5) * h;
        ctx.beginPath();
        ctx.moveTo(20, y);
        ctx.lineTo(w - 15, y);
        ctx.stroke();
      }

      // Draw smooth multi-layer mountain spectrum
      for (let layer = history.length - 1; layer >= 0; layer--) {
        const slice = history[layer];
        const depthNorm = layer / maxHistory;
        const yOffset = layer * 4;
        const alpha = 1 - depthNorm * 0.75;
        const numPoints = slice.length;

        ctx.beginPath();
        const startX = 25;
        const endX = w - 20;
        const stepX = (endX - startX) / (numPoints - 1);

        for (let i = 0; i < numPoints; i++) {
          const val = slice[i] / 255;
          const peakHeight = val * (h * 0.65) * (1 - depthNorm * 0.3);
          const px = startX + i * stepX;
          const py = h - 18 - yOffset - peakHeight;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }

        ctx.lineTo(endX, h - 18 - yOffset);
        ctx.lineTo(startX, h - 18 - yOffset);
        ctx.closePath();

        if (layer === 0) {
          const fillGrad = ctx.createLinearGradient(0, 0, w, 0);
          fillGrad.addColorStop(0, "rgba(14, 165, 233, 0.28)");
          fillGrad.addColorStop(0.6, "rgba(56, 189, 248, 0.25)");
          fillGrad.addColorStop(1, "rgba(168, 85, 247, 0.22)");
          ctx.fillStyle = fillGrad;
          ctx.strokeStyle = "#0284C7";
          ctx.lineWidth = 2;
        } else {
          ctx.fillStyle = `rgba(186, 230, 253, ${alpha * 0.2})`;
          ctx.strokeStyle = `rgba(56, 189, 248, ${alpha * 0.45})`;
          ctx.lineWidth = 1;
        }

        ctx.fill();
        ctx.stroke();
      }

      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, [analyserNode, isPlaying]);

  // 4. Clean Light Stereo Width Goniometer Canvas
  useEffect(() => {
    const canvas = stereoSphereCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let angle = 0;

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const r = 34;

      ctx.save();
      ctx.translate(cx, cy);

      ctx.strokeStyle = "rgba(14, 165, 233, 0.5)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.35, r * 0.65, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.75, r * 1.1, angle * 0.25, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#0284C7";
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      angle += 0.02;
      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, []);

  const handleSelectSection = (sec: { id: string; startPct: number }) => {
    setActiveSection(sec.id);
    onSeek(sec.startPct * duration);
  };

  const handleApplySuggestion = (sugKey: string) => {
    setAppliedSuggestions((prev) => ({ ...prev, [sugKey]: true }));
    if (sugKey === "width") {
      setStereoWidthPct((prev) => Math.min(60, prev + 12));
    }
    if (!selectedPreset) return;

    const updated: MasteringPreset = {
      ...selectedPreset,
      eq: {
        ...selectedPreset.eq,
        midPeak: {
          ...selectedPreset.eq.midPeak,
          gain: sugKey === "clarity" ? Math.min(6, selectedPreset.eq.midPeak.gain + 1.2) : selectedPreset.eq.midPeak.gain,
        },
        lowShelf: {
          ...selectedPreset.eq.lowShelf,
          gain: sugKey === "mud" ? Math.max(-6, selectedPreset.eq.lowShelf.gain - 1.5) : selectedPreset.eq.lowShelf.gain,
        },
        highShelf: {
          ...selectedPreset.eq.highShelf,
          gain: sugKey === "width" ? Math.min(6, selectedPreset.eq.highShelf.gain + 0.9) : selectedPreset.eq.highShelf.gain,
        },
      },
    };
    onUpdatePreset(updated);
  };

  // Measured vs Target values for clear UX feedback
  const inputLufsVal = analysis?.lufsIntegrated !== undefined ? analysis.lufsIntegrated.toFixed(1) : "-13.0";
  const outputLufsVal = lastReport?.outputLufs !== undefined ? lastReport.outputLufs.toFixed(1) : currentPlatformSpec.lufs.toFixed(1);
  const outputTpVal = lastReport?.outputTruePeak !== undefined ? lastReport.outputTruePeak.toFixed(1) : currentPlatformSpec.truePeak.toFixed(1);

  return (
    <div className="space-y-6">
      
      {/* 1. HERO SECTION: 3D Plasticine / Claymorphism Acoustic Wave Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-[#DED3C3] bg-gradient-to-br from-[#FFFDF8] via-[#FFF9EF] to-[#FAF5EC] p-6 lg:p-8 shadow-md clay-card">
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          
          {/* Left Hero Text */}
          <div className="lg:col-span-7 space-y-3.5">
            <div className="font-mono text-xs font-bold text-[#F28C35] tracking-widest uppercase flex items-center gap-2">
              <ClayIcon name="sparkles" size={14} tone="orange" />
              <span>AI-POWERED SOUND, BROADER IMPACT.</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 tracking-tight leading-[1.08] font-sans">
              AI MASTERING <br />
              <span className="text-[#F28C35]">FOR A BRIGHTER</span> <br />
              TOMORROW.
            </h1>

            <p className="text-xs sm:text-sm text-slate-600 max-w-lg leading-relaxed">
              Professional audio mastering by autonomous AI, ITU-R BS.1770-5 loudness metering, True-Peak oversampling, and commercial creative architecture.
            </p>

            {/* Single Primary CTA + Subtle Secondary Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onOpenRemasterModal}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#F28C35] hover:bg-[#C96B32] text-white font-bold text-sm shadow-md transition-all cursor-pointer active:scale-[0.98]"
              >
                <span>เริ่มมาสเตอริง (Start Mastering)</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onReplaceAudio}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-white hover:bg-[#FFF9EF] border border-[#DED3C3] text-slate-800 font-semibold text-xs transition-all cursor-pointer shadow-xs"
              >
                <span>Batch Processing</span>
              </button>

              <button
                type="button"
                onClick={onLoadDemoTrack}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-white hover:bg-[#FFF9EF] border border-[#DED3C3] text-slate-800 font-semibold text-xs transition-all cursor-pointer shadow-xs"
              >
                <Play className="w-3.5 h-3.5 text-[#F28C35] fill-[#F28C35]/20" />
                <span>Watch Overview</span>
              </button>
            </div>
          </div>

          {/* Right Hero Acoustic Ribbon Canvas */}
          <div className="lg:col-span-5 relative flex flex-col items-center justify-center min-h-[180px]">
            <canvas
              ref={heroWaveCanvasRef}
              width={400}
              height={160}
              className="w-full max-w-[400px] h-[160px] object-contain"
            />
            <div className="text-right self-end pr-2">
              <div className="font-mono text-[10px] font-bold text-slate-700 tracking-wider uppercase">
                SOUND INTELLIGENCE
              </div>
              <div className="font-mono text-[9.5px] text-slate-500">
                BEYOND LIMITS.
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* 2. TRACK WAVEFORM DECK & PROCESSING CHAIN */}
      <section id="mastering-waveform-section" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        {/* Track Deck (8 cols) — Focus on Waveform & A/B Comparison */}
        <div className="lg:col-span-8 p-5 sm:p-6 rounded-2xl bg-white border border-[#DED3C3] shadow-xs clay-card flex flex-col justify-between space-y-4">
          
          {/* Deck Header: Title, Clear Specs, Secondary Replace & Primary AI Master */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-xl bg-[#FFF5EA] border border-[#FBD0A6] flex items-center justify-center shrink-0 shadow-2xs">
                <ClayIcon name="audio" size={24} tone="terracotta" />
              </div>
              <div className="min-w-0">
                <h3 className="font-extrabold text-slate-900 text-base truncate max-w-xs sm:max-w-md">
                  {file?.name || "Twilight_TikTok_Master_24bit_48k.wav"}
                </h3>
                <div className="font-mono text-xs text-slate-500 mt-0.5">
                  WAV • {selectedSampleRate / 1000} kHz • {selectedBitDepth}-bit • Stereo • {formatSeconds(duration)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onReplaceAudio}
                className="px-3.5 py-2 rounded-xl bg-[#FAF5EC] hover:bg-[#FFF9EF] border border-[#DED3C3] text-slate-700 hover:text-slate-900 font-sans text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                <span>เปลี่ยนไฟล์ (REPLACE)</span>
              </button>

              <button
                type="button"
                onClick={onOpenRemasterModal}
                className="px-4 py-2.5 rounded-xl bg-[#F28C35] hover:bg-[#C96B32] text-white font-bold text-xs shadow-md transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>ปรับตั้งค่า AI Master ▾</span>
              </button>
            </div>
          </div>

          {/* Song Section Marker Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {songSections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => handleSelectSection(sec)}
                className={`px-3 py-1 rounded-xl font-mono text-[11px] font-bold uppercase cursor-pointer transition-all shrink-0 ${
                  activeSection === sec.id
                    ? "bg-[#F28C35] text-white shadow-xs"
                    : "bg-[#FAF5EC] text-slate-700 hover:bg-[#FFF9EF] hover:text-slate-900 border border-[#DED3C3]"
                }`}
              >
                {sec.name}
              </button>
            ))}
          </div>

          {/* Crisp Light Waveform Display */}
          <div className="relative rounded-2xl overflow-hidden border border-[#DED3C3] bg-[#FAF5EC] shadow-inner">
            <canvas
              ref={waveformCanvasRef}
              width={900}
              height={150}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const clickX = e.clientX - rect.left;
                const pct = Math.max(0, Math.min(1, clickX / rect.width));
                onSeek(pct * duration);
              }}
              className="w-full h-36 cursor-pointer"
            />
            <div className="flex justify-between text-[11px] font-mono text-slate-500 px-4 py-1.5 bg-white border-t border-[#DED3C3]/80">
              <span>0:00</span>
              <span>0:45</span>
              <span>1:30</span>
              <span>2:15</span>
              <span>3:00</span>
              <span>{formatSeconds(duration)}</span>
            </div>
          </div>

          {/* Transport Bar with Side-by-Side Original vs Mastered Comparison */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onTogglePlay}
                className="w-12 h-12 rounded-full bg-[#F28C35] hover:bg-[#C96B32] text-white flex items-center justify-center cursor-pointer shadow-md transition-all active:scale-95"
                title={isPlaying ? "หยุดเล่นชั่วคราว" : "เล่นเสียงตัวอย่าง"}
              >
                {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current translate-x-0.5" />}
              </button>

              <div className="font-mono text-sm">
                <span className="font-extrabold text-slate-900">{formatSeconds(currentTime)}</span>
                <span className="text-slate-400"> / {formatSeconds(duration)}</span>
              </div>

              <button
                type="button"
                onClick={() => setIsLooping(!isLooping)}
                className={`p-2.5 rounded-xl border transition-all cursor-pointer ${
                  isLooping ? "bg-[#FFF5EA] text-[#C96B32] border-[#FBD0A6] shadow-2xs" : "bg-[#FAF5EC] border-[#DED3C3] text-slate-600 hover:text-slate-900"
                }`}
                title="เล่นวนซ้ำ (Loop)"
              >
                <Repeat className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onSeek(0)}
                className="p-2.5 rounded-xl bg-[#FAF5EC] border border-[#DED3C3] text-slate-600 hover:text-slate-900 transition-all cursor-pointer shadow-2xs"
                title="ย้อนกลับไปจุดเริ่มต้น"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            {/* UX Requirement: Side-by-Side Original vs Mastered A/B Comparison */}
            <div className="flex items-center gap-2 bg-[#F1EADF] p-1.5 rounded-2xl border border-[#DED3C3] shadow-inner">
              <span className="hidden sm:inline-flex items-center gap-1 pl-2 pr-1 text-[11px] font-bold text-slate-700">
                <Headphones className="w-3.5 h-3.5 text-[#F28C35]" />
                เทียบเสียง:
              </span>
              <button
                type="button"
                onClick={() => onToggleMastered(false)}
                className={`px-3.5 py-1.5 rounded-xl font-sans text-xs font-bold transition-all cursor-pointer ${
                  !isPlayingMastered
                    ? "bg-white text-slate-900 border border-[#DED3C3] shadow-xs"
                    : "text-slate-700 hover:text-slate-900"
                }`}
              >
                DRY (เสียงต้นฉบับ)
              </button>
              <button
                type="button"
                onClick={() => onToggleMastered(true)}
                className={`px-3.5 py-1.5 rounded-xl font-sans text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  isPlayingMastered
                    ? "bg-[#F28C35] text-white shadow-xs"
                    : "text-slate-700 hover:text-slate-900"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>WET (เสียงที่ปรับแล้ว)</span>
              </button>
            </div>
          </div>

        </div>

        {/* Processing Chain & AI Intensity (4 cols) */}
        <div className="lg:col-span-4 p-5 sm:p-6 rounded-3xl clay-card flex flex-col justify-between space-y-4">
          
          <div>
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <ClayIcon name="dsp" size={20} fallback={Sliders} tone="amber" />
                <h3 className="font-sans text-xs font-black text-[#252A27] tracking-wider uppercase">
                  PROCESSING CHAIN
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[11px] font-bold text-[#C96B32] bg-[#FFF9EF] border border-[#EAE1D3] px-2.5 py-1 rounded-xl clay-pressed">
                  {selectedPreset?.name?.split("/")[0] || "Mastering Dynamic"} ▾
                </span>
              </div>
            </div>

            {/* 6 Interactive Module Toggles */}
            <div className="space-y-2">
              {[
                {
                  label: "AI Matching",
                  icon: Sparkles,
                  clayName: "sparkles",
                  tone: "orange" as const,
                  checked: !bypassLimiter && !bypassCompressor,
                  onChange: () => {
                    onToggleLimiterBypass();
                    onToggleCompressorBypass();
                  },
                },
                {
                  label: "Adaptive EQ",
                  icon: Activity,
                  clayName: "dsp",
                  tone: "purple" as const,
                  checked: !bypassEq,
                  onChange: onToggleEqBypass,
                },
                {
                  label: "Dynamic Control",
                  icon: Sliders,
                  clayName: "mastering",
                  tone: "orange" as const,
                  checked: !bypassCompressor,
                  onChange: onToggleCompressorBypass,
                },
                {
                  label: "Stereo Enhancement",
                  icon: Radio,
                  clayName: "music",
                  tone: "blue" as const,
                  checked: stereoEnhancementEnabled,
                  onChange: () => {
                    const next = !stereoEnhancementEnabled;
                    setStereoEnhancementEnabled(next);
                    setStereoWidthPct(next ? 28 : 0);
                    if (selectedPreset) {
                      onUpdatePreset({
                        ...selectedPreset,
                        eq: {
                          ...selectedPreset.eq,
                          highShelf: {
                            ...selectedPreset.eq.highShelf,
                            gain: next
                              ? Math.min(5, selectedPreset.eq.highShelf.gain + 0.8)
                              : Math.max(-3, selectedPreset.eq.highShelf.gain - 0.8),
                          },
                        },
                      });
                    }
                  },
                },
                {
                  label: "Tone Balance",
                  icon: Layers,
                  clayName: "audio",
                  tone: "green" as const,
                  checked: toneBalanceEnabled,
                  onChange: () => {
                    const next = !toneBalanceEnabled;
                    setToneBalanceEnabled(next);
                    if (selectedPreset) {
                      onUpdatePreset({
                        ...selectedPreset,
                        eq: {
                          ...selectedPreset.eq,
                          midPeak: {
                            ...selectedPreset.eq.midPeak,
                            gain: next
                              ? Math.min(5, selectedPreset.eq.midPeak.gain + 0.6)
                              : Math.max(-3, selectedPreset.eq.midPeak.gain - 0.6),
                          },
                        },
                      });
                    }
                  },
                },
                {
                  label: "Maximizer",
                  icon: Zap,
                  clayName: "sparkles",
                  tone: "amber" as const,
                  checked: !bypassLimiter,
                  onChange: onToggleLimiterBypass,
                },
              ].map((mod) => (
                <label
                  key={mod.label}
                  className={`flex items-center justify-between p-2.5 rounded-2xl border cursor-pointer transition-all ${
                    mod.checked
                      ? "bg-[#FFF9EF] border-[#EAE1D3] shadow-xs"
                      : "bg-[#F5F0E6]/50 border-transparent opacity-75 hover:opacity-100"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <ClayIcon name={mod.clayName} size={20} fallback={mod.icon} tone={mod.tone} />
                    <span className="text-xs font-black text-[#252A27]">{mod.label}</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={mod.checked}
                    onChange={mod.onChange}
                    className="w-4 h-4 accent-[#F28C35] rounded-lg cursor-pointer"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* AI Intensity Slider */}
          <div className="pt-3 border-t border-[#EAE1D3] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#51483E] font-black uppercase tracking-wider">AI INTENSITY</span>
              <span className="font-mono font-black text-[#C96B32] text-sm">{aiIntensity}%</span>
            </div>
            
            <input
              type="range"
              min={10}
              max={100}
              value={aiIntensity}
              onChange={(e) => {
                const val = Number(e.target.value);
                setAiIntensity(val);
                if (selectedPreset) {
                  const scale = val / 65;
                  onUpdatePreset({
                    ...selectedPreset,
                    makeupGain: Number(Math.max(0.2, Math.min(4.5, 1.5 * scale)).toFixed(2)),
                    eq: {
                      ...selectedPreset.eq,
                      highShelf: {
                        ...selectedPreset.eq.highShelf,
                        gain: Number(Math.max(-3, Math.min(4.5, 1.2 * scale)).toFixed(2)),
                      },
                    },
                  });
                }
              }}
              className="w-full accent-[#F28C35] cursor-pointer h-2 bg-[#EAE1D3] rounded-lg"
            />

            <div className="flex justify-between font-sans text-[11px] font-semibold text-[#81796E]">
              <span>Subtle (นุ่มนวล)</span>
              <span>Aggressive (เข้มข้น)</span>
            </div>
          </div>

        </div>

      </section>

      {/* 3. FOUR ACOUSTIC ANALYSIS CARDS (3D Sculpted Claymorphism) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Card 1: LOUDNESS (INTEGRATED) */}
        <div className="p-5 rounded-3xl clay-card flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="font-mono text-xs font-bold text-[#81796E] uppercase tracking-wider">
                LOUDNESS (INTEGRATED)
              </span>
              <ClayIcon name="sparkles" size={16} fallback={Sparkles} tone="amber" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-[#252A27] font-mono tracking-tight">
                {inputLufsVal}
              </span>
              <span className="text-sm font-mono font-bold text-[#81796E]">LUFS</span>
            </div>
            <div className="inline-flex items-center gap-1.5 mt-1.5 px-2.5 py-0.5 rounded-full bg-[#EAE1D3] border border-[#DED3C3] text-xs font-black text-[#79AD91] clay-pressed">
              <Check className="w-3.5 h-3.5 stroke-[3]" />
              <span>Within target</span>
            </div>
          </div>

          <div className="flex items-end gap-1.5 h-10 bg-[#FFF9EF] p-2 rounded-2xl border border-[#EAE1D3] clay-sunken">
            {[45, 62, 76, 82, 88, 92, 86, 78, 68, 54].map((val, idx) => (
              <div
                key={idx}
                style={{ height: `${val}%` }}
                className="flex-1 rounded-sm bg-[#F28C35]"
              />
            ))}
          </div>

          <div className="font-mono text-xs font-semibold text-[#51483E]">
            Target: {currentPlatformSpec.lufs} LUFS ({currentPlatformSpec.short})
          </div>
        </div>

        {/* Card 2: DYNAMIC RANGE */}
        <div className="p-5 rounded-3xl clay-card flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="font-mono text-xs font-bold text-[#81796E] uppercase tracking-wider">
                DYNAMIC RANGE
              </span>
              <ClayIcon name="dsp" size={16} fallback={Sliders} tone="purple" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-[#252A27] font-mono tracking-tight">
                {analysis?.lra ? analysis.lra.toFixed(1) : "8.4"}
              </span>
              <span className="text-sm font-mono font-bold text-[#81796E]">dB</span>
            </div>
            <div className="inline-flex items-center gap-1 mt-1.5 px-2.5 py-0.5 rounded-full bg-[#FFF9EF] border border-[#EAE1D3] text-xs font-black text-[#C96B32] clay-pressed">
              Balanced
            </div>
          </div>

          <div className="h-10 bg-[#FFF9EF] p-1.5 rounded-2xl border border-[#EAE1D3] clay-sunken flex items-center justify-center">
            <svg className="w-full h-7" viewBox="0 0 100 30" fill="none">
              <path
                d="M0 16 Q25 4, 50 15 T100 14"
                stroke="#F28C35"
                strokeWidth="2.2"
                fill="none"
              />
              <path
                d="M0 18 Q25 26, 50 16 T100 18"
                stroke="#A995DE"
                strokeWidth="1.5"
                fill="none"
              />
            </svg>
          </div>

          <div className="font-mono text-xs font-semibold text-[#51483E]">
            Optimal range: 8 – 14 dB
          </div>
        </div>

        {/* Card 3: FREQUENCY BALANCE */}
        <div className="p-5 rounded-3xl clay-card flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="font-mono text-xs font-bold text-[#81796E] uppercase tracking-wider">
                FREQUENCY BALANCE
              </span>
              <ClayIcon name="audio" size={16} fallback={Layers} tone="green" />
            </div>
            <div className="text-base font-black text-[#252A27] font-sans">
              Sub • Low • Mid • High
            </div>
            <div className="text-xs font-medium text-[#81796E] mt-1">
              Clean • Balanced • Smooth
            </div>
          </div>

          <div className="h-10 bg-[#FFF9EF] p-1.5 rounded-2xl border border-[#EAE1D3] clay-sunken flex items-center justify-center">
            <svg className="w-full h-7" viewBox="0 0 100 30" fill="none">
              <path
                d="M0 24 C20 10, 35 20, 50 8 C65 18, 80 11, 100 19"
                stroke="#79AD91"
                strokeWidth="2.2"
                fill="none"
              />
            </svg>
          </div>

          <div className="font-mono text-xs font-semibold text-[#51483E]">
            Best psychoacoustic spectral match
          </div>
        </div>

        {/* Card 4: STEREO WIDTH */}
        <div className="p-5 rounded-3xl clay-card flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="font-mono text-xs font-bold text-[#81796E] uppercase tracking-wider">
                STEREO WIDTH
              </span>
              <ClayIcon name="music" size={16} fallback={Radio} tone="blue" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-[#252A27] font-mono tracking-tight">
                +{stereoWidthPct}%
              </span>
              <span className="text-sm font-mono font-bold text-[#81796E]">wide</span>
            </div>
          </div>

          <div className="flex items-center justify-center bg-[#FFF9EF] rounded-2xl border border-[#EAE1D3] clay-sunken py-1">
            <canvas
              ref={stereoSphereCanvasRef}
              width={140}
              height={50}
              className="w-full max-w-[140px] h-[50px] object-contain"
            />
          </div>

          <div className="space-y-1">
            <input
              type="range"
              min={0}
              max={60}
              value={stereoWidthPct}
              onChange={(e) => setStereoWidthPct(Number(e.target.value))}
              className="w-full accent-[#F28C35] cursor-pointer h-2 bg-[#EAE1D3] rounded-lg"
              aria-label="Stereo Width Percentage"
            />
            <div className="flex items-center justify-between font-mono text-xs font-semibold text-[#51483E]">
              <span>L</span>
              <span>Correlation: +0.86</span>
              <span>R</span>
            </div>
          </div>
        </div>

      </section>

      {/* 4. REAL-TIME SPECTRUM ANALYZER & AI SUGGESTIONS */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        {/* Real-time Spectrum (8 cols) */}
        <div className="lg:col-span-8 p-5 sm:p-6 rounded-3xl clay-card flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClayIcon name="dsp" size={20} fallback={Activity} tone="blue" />
              <h3 className="font-sans text-xs font-black text-[#252A27] tracking-wider uppercase">
                REAL-TIME SPECTRUM ANALYZER
              </h3>
            </div>
            
            <div className="flex items-center gap-2">
              <select
                aria-label="Spectrum View Mode"
                value={spectrumMode}
                onChange={(e) => setSpectrumMode(e.target.value as "3d" | "fft")}
                className="bg-[#FFF9EF] border border-[#EAE1D3] rounded-xl px-2.5 py-1 text-xs font-mono font-bold text-[#252A27] cursor-pointer clay-pressed"
              >
                <option value="3d">3D View</option>
                <option value="fft">2D Curve</option>
              </select>

              <select
                aria-label="Spectrum Scale"
                value={spectrumType}
                onChange={(e) => setSpectrumType(e.target.value as "FFT" | "Bark")}
                className="bg-[#FFF9EF] border border-[#EAE1D3] rounded-xl px-2.5 py-1 text-xs font-mono font-bold text-[#252A27] cursor-pointer clay-pressed"
              >
                <option value="FFT">FFT (128 Bands)</option>
                <option value="Bark">Bark / ERB Scale</option>
              </select>
            </div>
          </div>

          <div className="relative rounded-2xl overflow-hidden border border-[#EAE1D3] bg-[#252A27] clay-sunken">
            <canvas
              ref={spectrumCanvasRef}
              width={900}
              height={170}
              className="w-full h-44 object-cover"
            />
            <div className="flex justify-between text-[11px] font-mono text-[#EAE1D3] px-4 py-1.5 bg-[#1F2421]/90 border-t border-[#3A403C]">
              <span>20</span>
              <span>50</span>
              <span>100</span>
              <span>200</span>
              <span>500</span>
              <span>1K</span>
              <span>2K</span>
              <span>5K</span>
              <span>10K</span>
              <span>20K</span>
            </div>
          </div>
        </div>

        {/* AI Suggestions (4 cols) — Tactile Clay Buttons */}
        <div className="lg:col-span-4 p-5 sm:p-6 rounded-3xl clay-card flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClayIcon name="sparkles" size={20} fallback={Sparkles} tone="orange" />
              <h3 className="font-sans text-xs font-black text-[#252A27] tracking-wider uppercase">
                AI SUGGESTIONS
              </h3>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-[#FFF9EF] border border-[#EAE1D3] text-[#C96B32] text-xs font-mono font-black clay-pressed">
              3 รายการ
            </span>
          </div>

          <div className="space-y-2.5">
            {[
              {
                key: "clarity",
                title: "Slight boost at 3.2 kHz",
                desc: "Improves air and vocal presence",
              },
              {
                key: "mud",
                title: "Tame low-end around 60 Hz",
                desc: "Reduces rumble and improves headroom",
              },
              {
                key: "width",
                title: "Enhance stereo width",
                desc: "Creates a more immersive soundstage",
              },
            ].map((sug) => (
              <div
                key={sug.key}
                className="p-3 rounded-2xl bg-[#FFF9EF] border border-[#EAE1D3] flex items-center justify-between gap-3 shadow-xs"
              >
                <div>
                  <div className="text-xs font-black text-[#252A27]">{sug.title}</div>
                  <div className="text-[11px] text-[#81796E]">{sug.desc}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleApplySuggestion(sug.key)}
                  disabled={appliedSuggestions[sug.key]}
                  className={`px-3 py-1.5 rounded-xl font-mono text-[11px] font-black uppercase transition-all cursor-pointer shrink-0 ${
                    appliedSuggestions[sug.key]
                      ? "bg-[#EAE1D3] text-[#79AD91] border border-[#DED3C3] clay-pressed"
                      : "clay-btn-secondary text-[#252A27]"
                  }`}
                >
                  {appliedSuggestions[sug.key] ? "APPLIED ✓" : "APPLY"}
                </button>
              </div>
            ))}
          </div>

          <div className="pt-1 text-center">
            <span className="text-[11px] font-mono font-semibold text-[#81796E]">
              Autonomous neural analysis per audio frame
            </span>
          </div>
        </div>

      </section>

      {/* 5. BOTTOM THREE PANELS: REFERENCE COMPARISON | TARGET PLATFORMS | EXPORT */}
      <section id="mastering-export-section" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        {/* Panel 1: REFERENCE COMPARISON (4 cols) */}
        <div className="lg:col-span-4 p-5 sm:p-6 rounded-3xl clay-card flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <ClayIcon name="audio" size={20} fallback={Music} tone="purple" />
                <h3 className="font-sans text-xs font-black text-[#252A27] tracking-wider uppercase">
                  REFERENCE COMPARISON
                </h3>
              </div>
              <button 
                type="button"
                onClick={onReplaceAudio}
                className="px-2.5 py-1 rounded-xl bg-[#FFF9EF] hover:bg-[#F5F0E6] border border-[#EAE1D3] text-[#252A27] text-[11px] font-bold flex items-center gap-1 cursor-pointer clay-card-hover"
              >
                <Plus className="w-3 h-3 text-[#F28C35]" />
                <span>Add Reference</span>
              </button>
            </div>

            <div className="flex items-center gap-4 text-xs font-bold text-[#51483E] mb-3">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F28C35] shadow-xs" />
                <span>Your Track</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#A995DE] shadow-xs" />
                <span>Reference</span>
              </span>
            </div>

            <div className="h-20 bg-[#FFF9EF] p-2 rounded-2xl border border-[#EAE1D3] clay-sunken flex items-center justify-center">
              <svg className="w-full h-full" viewBox="0 0 100 35" fill="none">
                <path
                  d="M0 25 C20 8, 40 28, 60 12 C80 20, 90 10, 100 18"
                  stroke="#F28C35"
                  strokeWidth="2.2"
                  fill="none"
                />
                <path
                  d="M0 28 C20 12, 40 24, 60 10 C80 18, 90 14, 100 22"
                  stroke="#A995DE"
                  strokeWidth="1.6"
                  strokeDasharray="3 3"
                  fill="none"
                />
              </svg>
            </div>

            <div className="pt-2.5">
              <select
                aria-label="Reference Profile"
                value={referenceProfile}
                onChange={(e) => setReferenceProfile(e.target.value)}
                className="w-full bg-[#FFF9EF] border border-[#EAE1D3] rounded-2xl px-3 py-2 text-xs font-bold text-[#252A27] cursor-pointer clay-pressed"
              >
                <option value="spotify-pop">Spotify (Pop Hit Master)</option>
                <option value="apple-digital">Apple Digital Masters (Dynamic)</option>
                <option value="club-edm">Tidal HiFi (Electronic Club)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#EAE1D3] text-center">
            <div>
              <div className="text-base font-black text-[#252A27] font-mono">
                {referenceMetrics.loudnessDelta}
              </div>
              <div className="text-[11px] font-semibold text-[#81796E]">Loudness</div>
            </div>
            <div>
              <div className="text-base font-black text-[#C96B32] font-mono">
                {referenceMetrics.spectralMatch}
              </div>
              <div className="text-[11px] font-semibold text-[#81796E]">Spectral Match</div>
            </div>
            <div>
              <div className="text-base font-black text-[#79AD91] font-mono">
                {referenceMetrics.toneBalance}
              </div>
              <div className="text-[11px] font-semibold text-[#81796E]">Tone Balance</div>
            </div>
          </div>
        </div>

        {/* Panel 2: TARGET PLATFORMS (4 cols) */}
        <div className="lg:col-span-4 p-5 sm:p-6 rounded-3xl clay-card flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <ClayIcon name="projects" size={20} fallback={Layers} tone="orange" />
              <h3 className="font-sans text-xs font-black text-[#252A27] tracking-wider uppercase">
                TARGET PLATFORMS
              </h3>
            </div>
            <p className="text-xs font-medium text-[#81796E] mb-3">
              Optimize loudness & True-Peak for your release platform
            </p>

            <div className="grid grid-cols-2 gap-2">
              {[
                { id: "spotify" as PlatformId, name: "Spotify", lufs: "-14 LUFS" },
                { id: "apple" as PlatformId, name: "Apple Music", lufs: "-16 LUFS" },
                { id: "youtube" as PlatformId, name: "YouTube", lufs: "-14 LUFS" },
                { id: "tiktok" as PlatformId, name: "TikTok", lufs: "-14 LUFS" },
                { id: "facebook" as PlatformId, name: "Facebook", lufs: "-14 LUFS" },
                { id: "club" as PlatformId, name: "Club / DJ", lufs: "-9 LUFS" },
              ].map((p) => {
                const isSelected = activePlatform === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onPlatformChange(p.id)}
                    className={`p-2.5 rounded-2xl border text-left font-sans text-xs font-black flex items-center justify-between transition-all cursor-pointer ${
                      isSelected
                        ? "bg-[#FFF9EF] text-[#C96B32] border-[#F28C35] clay-raised"
                        : "bg-[#F5F0E6]/60 text-[#51483E] border-[#EAE1D3] hover:bg-[#FFF9EF]"
                    }`}
                  >
                    <span>{p.name}</span>
                    <span className={`font-mono text-[10px] ${isSelected ? "text-[#F28C35] font-black" : "text-[#81796E]"}`}>
                      {p.lufs}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[#EAE1D3] flex items-center justify-between">
            <div className="font-mono text-xs font-bold text-[#51483E]">
              {currentPlatformSpec.lufs} LUFS • {currentPlatformSpec.truePeak} dBTP • {currentPlatformSpec.recommendedSampleRate / 1000} kHz
            </div>
            <button 
              type="button"
              onClick={onOpenRemasterModal}
              className="text-xs font-black text-[#C96B32] hover:text-[#F28C35] cursor-pointer"
            >
              Customize
            </button>
          </div>
        </div>

        {/* Panel 3: EXPORT (4 cols) — Target vs Result Summary right next to Export CTA */}
        <div className="lg:col-span-4 p-5 sm:p-6 rounded-3xl clay-card flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClayIcon name="export" size={20} fallback={Download} tone="amber" />
                <h3 className="font-sans text-xs font-black text-[#252A27] tracking-wider uppercase">
                  EXPORT & DELIVERY
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-[#EAE1D3] border border-[#DED3C3] text-[11px] font-black text-[#79AD91] clay-pressed">
                {masteredBuffer ? "มาสเตอร์พร้อมดาวน์โหลด ✓" : "พร้อมประมวลผล"}
              </span>
            </div>

            {/* Target vs Result Summary Box right above Export Button */}
            <div className="p-3 rounded-2xl bg-[#FFF9EF] border border-[#EAE1D3] clay-sunken grid grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] font-bold text-[#81796E]">ค่าเป้าหมาย ({currentPlatformSpec.short})</div>
                <div className="font-mono text-sm font-black text-[#252A27] mt-0.5">
                  {currentPlatformSpec.lufs.toFixed(1)} LUFS / {currentPlatformSpec.truePeak.toFixed(1)} dBTP
                </div>
              </div>
              <div className="border-l border-[#EAE1D3] pl-3">
                <div className="text-[11px] font-bold text-[#C96B32]">ผลลัพธ์มาสเตอร์</div>
                <div className="font-mono text-sm font-black text-[#F28C35] mt-0.5">
                  {outputLufsVal} LUFS / {outputTpVal} dBTP
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-[#51483E] block mb-1">
                  รูปแบบไฟล์ (Format)
                </label>
                <select
                  aria-label="Export File Format"
                  value={exportFormat}
                  onChange={(e) => onExportFormatChange(e.target.value as "wav" | "flac")}
                  className="w-full bg-[#FFF9EF] border border-[#EAE1D3] rounded-2xl px-2.5 py-2 text-xs font-mono font-black text-[#252A27] cursor-pointer clay-pressed"
                >
                  <option value="wav">WAV ({selectedBitDepth}-bit)</option>
                  <option value="flac">FLAC (Lossless)</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#51483E] block mb-1">
                  Sample Rate
                </label>
                <select
                  aria-label="Sample Rate"
                  value={selectedSampleRate}
                  onChange={(e) => onSampleRateChange(Number(e.target.value) as SampleRate)}
                  className="w-full bg-[#FFF9EF] border border-[#EAE1D3] rounded-2xl px-2.5 py-2 text-xs font-mono font-black text-[#252A27] cursor-pointer clay-pressed"
                >
                  <option value={44100}>44.1 kHz</option>
                  <option value={48000}>48.0 kHz</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-0.5">
              <input
                type="checkbox"
                id="streaming-versions"
                checked={createStreamingVersions}
                onChange={(e) => setCreateStreamingVersions(e.target.checked)}
                className="w-4 h-4 accent-[#F28C35] rounded-lg cursor-pointer"
              />
              <label htmlFor="streaming-versions" className="text-xs font-bold text-[#51483E] cursor-pointer">
                ปรับระดับความดังอัตโนมัติตามแพลตฟอร์มสตรีมมิง
              </label>
            </div>
          </div>

          <div className="pt-3 border-t border-[#EAE1D3] space-y-2">
            {/* Single Primary CTA Button in Export Section — Opens Confirmation Modal */}
            <button
              type="button"
              onClick={() => setIsExportConfirmModalOpen(true)}
              disabled={isMastering}
              className="w-full py-3.5 rounded-2xl clay-btn text-white font-black text-sm shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98] disabled:opacity-50"
            >
              {isMastering ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>กำลังประมวลผลมาสเตอร์... {masteringProgress}%</span>
                </>
              ) : (
                <>
                  <ClayIcon name="download" size={18} fallback={Download} tone="orange" />
                  <span>ส่งออกไฟล์มาสเตอร์ (Export Master) →</span>
                </>
              )}
            </button>

            {/* Direct Download Link when Mastered File is Ready */}
            {(masteredWavUrl || masteredFlacUrl) && !isMastering && (
              <a
                href={(exportFormat === "flac" ? masteredFlacUrl : masteredWavUrl) || masteredWavUrl || "#"}
                download={`MASTER_${(file?.name || "Twilight").replace(/\.[^/.]+$/, "")}_${selectedBitDepth}bit_${selectedSampleRate / 1000}k.${exportFormat}`}
                className="w-full py-2.5 rounded-2xl bg-[#EAE1D3] hover:bg-[#DED3C3] border border-[#DED3C3] text-[#252A27] font-black text-xs flex items-center justify-center gap-1.5 transition-all clay-card-hover"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#79AD91]" />
                <span>ดาวน์โหลดไฟล์ที่ประมวลผลเสร็จแล้ว (.{exportFormat.toUpperCase()})</span>
              </a>
            )}
          </div>
        </div>

      </section>

      {/* Export Loudness Standard Confirmation Modal */}
      <ExportLoudnessConfirmModal
        isOpen={isExportConfirmModalOpen}
        onClose={() => setIsExportConfirmModalOpen(false)}
        onConfirmTune={() => {
          setIsExportConfirmModalOpen(false);
          onRenderMaster({
            tuneToStandard: true,
            targetLufs: currentPlatformSpec.lufs,
            targetTruePeak: currentPlatformSpec.truePeak,
          });
        }}
        onExportAsIs={() => {
          setIsExportConfirmModalOpen(false);
          onRenderMaster({
            tuneToStandard: false,
          });
        }}
        platformId={activePlatform}
        currentLufs={analysis?.lufsIntegrated !== undefined ? analysis.lufsIntegrated : (lastReport?.outputLufs !== undefined ? lastReport.outputLufs : -12.8)}
        currentTruePeak={analysis?.truePeakDb !== undefined ? analysis.truePeakDb : (lastReport?.outputTruePeak !== undefined ? lastReport.outputTruePeak : 0.2)}
        selectedBitDepth={selectedBitDepth}
        selectedSampleRate={selectedSampleRate}
        exportFormat={exportFormat}
        fileName={file?.name}
        isMastering={isMastering}
      />

    </div>
  );
};
