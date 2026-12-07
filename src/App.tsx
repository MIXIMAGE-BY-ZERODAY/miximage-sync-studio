/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from "react";
import { AudioStyle, AnalysisResults, MasteringPreset, BitDepth, SampleRate, PlatformId } from "./types";
import { analyzeAudioBuffer } from "./dsp/classifier";
import { MASTERING_PRESETS, getPresetForStyle, computeProducerMasteringPreset } from "./dsp/presets";
import { renderMasteredAudio, encodeWAV, encodeFLAC, dbToGain, getLastRenderReport, formatRenderReport } from "./dsp/rendering";
import { PLATFORM_TARGETS, PLATFORM_ORDER, getPlatformTarget } from "./dsp/platforms";
import { GoogleGenAI } from "@google/genai";

import { AudioVisualizer } from "./components/AudioVisualizer";
import { FFTSpectrumAnalyzer } from "./components/FFTSpectrumAnalyzer";
import { AnalysisPanel } from "./components/AnalysisPanel";
import { DspRackPanel } from "./components/DspRackPanel";
import { DspBypassControl } from "./components/DspBypassControl";
import { WorkflowOverview } from "./components/WorkflowOverview";
import { DspFeatureExtraction } from "./components/DspFeatureExtraction";
import { GeminiEngineChip } from "./components/GeminiEngineChip";
import { BottomBandsPanel } from "./components/BottomBandsPanel";
import { FooterBar } from "./components/FooterBar";
import { MediaDownloaderPanel } from "./components/MediaDownloaderPanel";
import { StemMixerPanel } from "./components/StemMixerPanel";
import { CoverArtStudio } from "./components/CoverArtStudio";
import { SubtitleStudioPanel } from "./components/SubtitleStudioPanel";
import { RemasterConfirmModal } from "./components/RemasterConfirmModal";
import { HeaderNav, StudioTab } from "./components/HeaderNav";
import { LeftSidebar } from "./components/LeftSidebar";
import { HomeDashboard } from "./components/HomeDashboard";
import { MasteringStudioDesk } from "./components/MasteringStudioDesk";
import { MediaStudioDesk } from "./components/MediaStudioDesk";
import { LyricsStudioDesk } from "./components/LyricsStudioDesk";
import { WorkflowStepperBar, WorkflowStep, SystemLifecycleStatus } from "./components/WorkflowStepperBar";

import { 
  Music, 
  UploadCloud, 
  Zap, 
  Download, 
  Settings, 
  Sparkles, 
  CheckCircle, 
  AudioLines,
  FileText,
  Key,
  Play,
  Pause,
  Repeat,
  Sliders,
  ShieldCheck,
  Award,
  Monitor,
  Layers,
  Image as ImageIcon,
  Lock,
  LogOut,
  User as UserIcon,
  Radio
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { SystemBlueprint } from "./components/SystemBlueprint";
import { ApiKeyModal } from "./components/ApiKeyModal";
import { AuthPortal } from "./components/AuthPortal";
import { StudioPinLock } from "./components/StudioPinLock";
import { UserAccount, logout as firebaseLogout } from "./lib/firebase";

export default function App() {
  // Studio PIN Lock State (Locked at 144990)
  const [isPinUnlocked, setIsPinUnlocked] = useState<boolean>(() => {
    return localStorage.getItem("zfm_pin_unlocked") === "true" || sessionStorage.getItem("zfm_pin_unlocked") === "true";
  });

  // Authentication State
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
    try {
      const saved = localStorage.getItem("zfm_active_user");
      return saved ? JSON.parse(saved) : { username: "Personal Studio Admin", email: "admin@zeroday.local" };
    } catch {
      return { username: "Personal Studio Admin", email: "admin@zeroday.local" };
    }
  });

  // App state matching the MasteringState schema
  const [file, setFile] = useState<File | null>(null);
  const [importedCoverArtUrl, setImportedCoverArtUrl] = useState<string | null>(null);
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResults | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<MasteringPreset | null>(null);
  const [isBlueprintOpen, setIsBlueprintOpen] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState(() => localStorage.getItem("gemini_api_key") || "");
  const [bedrockApiKey, setBedrockApiKey] = useState(() => localStorage.getItem("bedrock_api_key") || "");
  const [aiProvider, setAiProvider] = useState(() => localStorage.getItem("active_ai_provider") || "bedrock");
  const [bedrockModel, setBedrockModel] = useState(() => localStorage.getItem("bedrock_model") || "deepseek.v3.2");
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);
  
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isMastering, setIsMastering] = useState(false);
  const [masteringProgress, setMasteringProgress] = useState(0);
  const [masteringLogs, setMasteringLogs] = useState<string[]>([]);
  
  const [isGeminiTuning, setIsGeminiTuning] = useState(false);
  const [geminiExplanation, setGeminiExplanation] = useState<string | null>(null);
  const [geminiError, setGeminiError] = useState<string | null>(null);
  
  const [masteredBuffer, setMasteredBuffer] = useState<AudioBuffer | null>(null);
  const [masteredWavBlob, setMasteredWavBlob] = useState<Blob | null>(null);
  const [masteredWavUrl, setMasteredWavUrl] = useState<string | null>(null);
  const [masteredFlacBlob, setMasteredFlacBlob] = useState<Blob | null>(null);
  const [masteredFlacUrl, setMasteredFlacUrl] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<"flac" | "wav">("wav");
  const [selectedBitDepth, setSelectedBitDepth] = useState<BitDepth>(24);
  const [selectedSampleRate, setSelectedSampleRate] = useState<SampleRate>(48000);
  const [activePlatform, setActivePlatform] = useState<PlatformId>(() => {
    return (localStorage.getItem("zfm_target_platform") as PlatformId) || "spotify";
  });
  const [isRemasterModalOpen, setIsRemasterModalOpen] = useState(false);
  const [activeStudioTab, setActiveStudioTab] = useState<StudioTab>("home");
  const [showFullCoverArt, setShowFullCoverArt] = useState(false);
  const [showFullSubtitles, setShowFullSubtitles] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPlayingMastered, setIsPlayingMastered] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);

  // Live DSP Gain Reduction & Module Bypass States
  const [compressorReductionDb, setCompressorReductionDb] = useState(0);
  const [limiterReductionDb, setLimiterReductionDb] = useState(0);
  const [bypassEq, setBypassEq] = useState(false);
  const [bypassCompressor, setBypassCompressor] = useState(false);
  const [bypassLimiter, setBypassLimiter] = useState(false);

  // Web Audio Refs for Live Playback
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const analyserNodeRef = useRef<AnalyserNode | null>(null);
  const inputGainNodeRef = useRef<GainNode | null>(null);
  const lowCutNodeRef = useRef<BiquadFilterNode | null>(null);
  const lowShelfNodeRef = useRef<BiquadFilterNode | null>(null);
  const midPeakNodeRef = useRef<BiquadFilterNode | null>(null);
  const highShelfNodeRef = useRef<BiquadFilterNode | null>(null);
  const compressorNodeRef = useRef<DynamicsCompressorNode | null>(null);
  const makeupGainNodeRef = useRef<GainNode | null>(null);
  const limiterNodeRef = useRef<DynamicsCompressorNode | null>(null);
  const ceilingGainNodeRef = useRef<GainNode | null>(null);
  const dryGainNodeRef = useRef<GainNode | null>(null);
  const wetGainNodeRef = useRef<GainNode | null>(null);
  const volumeGainNodeRef = useRef<GainNode | null>(null);
  
  const startTimeRef = useRef<number>(0);
  const pausedTimeRef = useRef<number>(0);
  const playbackIntervalRef = useRef<any>(null);

  // Drag over state
  const [isDragging, setIsDragging] = useState(false);

  // Clean up Web Audio refs on unmount
  useEffect(() => {
    return () => {
      if (playbackIntervalRef.current) clearInterval(playbackIntervalRef.current);
      if (audioCtxRef.current) {
        audioCtxRef.current.close();
      }
    };
  }, []);

  // Global tactile keyboard shortcuts (Space: Play/Pause, A/B: Dry/Wet, 1-4: Studio Tabs)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === "a" || e.key === "A") {
        setIsPlayingMastered(false);
      } else if (e.key === "b" || e.key === "B") {
        setIsPlayingMastered(true);
      } else if (e.key === "0" || e.key === "h" || e.key === "H") {
        setActiveStudioTab("home");
      } else if (e.key === "1") {
        setActiveStudioTab("mastering");
      } else if (e.key === "2") {
        setActiveStudioTab("stems");
      } else if (e.key === "3") {
        setActiveStudioTab("art");
      } else if (e.key === "4") {
        setActiveStudioTab("subtitles");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPlaying, isPlayingMastered, audioBuffer]);

  // Update live volume on change (smooth 15ms time constant per Web DSP Engine Section 4.3)
  useEffect(() => {
    if (volumeGainNodeRef.current && audioCtxRef.current) {
      volumeGainNodeRef.current.gain.setTargetAtTime(volume, audioCtxRef.current.currentTime, 0.015);
    }
  }, [volume]);

  // Sync Slider changes into Live DSP Nodes in Real Time with Zero-Click Exponential Smoothing (tau = 15ms)
  const updateLiveNodes = () => {
    if (!selectedPreset || !audioCtxRef.current) return;
    const now = audioCtxRef.current.currentTime;
    const tau = 0.015; // 15 ms one-pole smoothing (~8 render quanta of 128 samples) to prevent zipper noise

    // 1. Stage original peak dynamic gain staging (-2dB leveler)
    if (inputGainNodeRef.current) {
      const originalPeak = analysis?.peak || 1;
      let stagingGainDb = 0;
      if (originalPeak > 0) {
        const currentPeakDb = 20 * Math.log10(originalPeak);
        stagingGainDb = Math.max(-2.5, Math.min(2.0, -2.0 - currentPeakDb));
      }
      const totalGain = dbToGain(stagingGainDb + (selectedPreset.inputGain || 0));
      inputGainNodeRef.current.gain.setTargetAtTime(totalGain, now, tau);
    }

    // 2. EQ parameters
    if (lowCutNodeRef.current) {
      const freq = bypassEq ? 10 : selectedPreset.eq.lowCut.frequency;
      lowCutNodeRef.current.frequency.setTargetAtTime(freq, now, tau);
      lowCutNodeRef.current.Q.setTargetAtTime(selectedPreset.eq.lowCut.Q, now, tau);
    }
    if (lowShelfNodeRef.current) {
      lowShelfNodeRef.current.frequency.setTargetAtTime(selectedPreset.eq.lowShelf.frequency, now, tau);
      lowShelfNodeRef.current.Q.setTargetAtTime(selectedPreset.eq.lowShelf.Q, now, tau);
      lowShelfNodeRef.current.gain.setTargetAtTime(bypassEq ? 0 : selectedPreset.eq.lowShelf.gain, now, tau);
    }
    if (midPeakNodeRef.current) {
      midPeakNodeRef.current.frequency.setTargetAtTime(selectedPreset.eq.midPeak.frequency, now, tau);
      midPeakNodeRef.current.Q.setTargetAtTime(selectedPreset.eq.midPeak.Q, now, tau);
      midPeakNodeRef.current.gain.setTargetAtTime(bypassEq ? 0 : selectedPreset.eq.midPeak.gain, now, tau);
    }
    if (highShelfNodeRef.current) {
      highShelfNodeRef.current.frequency.setTargetAtTime(selectedPreset.eq.highShelf.frequency, now, tau);
      highShelfNodeRef.current.Q.setTargetAtTime(selectedPreset.eq.highShelf.Q, now, tau);
      highShelfNodeRef.current.gain.setTargetAtTime(bypassEq ? 0 : selectedPreset.eq.highShelf.gain, now, tau);
    }

    // 3. Compressor parameters
    if (compressorNodeRef.current) {
      if (bypassCompressor) {
        compressorNodeRef.current.threshold.setTargetAtTime(0, now, tau);
        compressorNodeRef.current.ratio.setTargetAtTime(1, now, tau);
        compressorNodeRef.current.knee.setTargetAtTime(0, now, tau);
      } else {
        compressorNodeRef.current.threshold.setTargetAtTime(selectedPreset.compressor.threshold, now, tau);
        compressorNodeRef.current.knee.setTargetAtTime(selectedPreset.compressor.knee, now, tau);
        compressorNodeRef.current.ratio.setTargetAtTime(selectedPreset.compressor.ratio, now, tau);
        compressorNodeRef.current.attack.setTargetAtTime(selectedPreset.compressor.attack, now, tau);
        compressorNodeRef.current.release.setTargetAtTime(selectedPreset.compressor.release, now, tau);
      }
    }

    // 4. Makeup & Limiter Ceiling parameters
    if (makeupGainNodeRef.current) {
      const mGain = bypassCompressor ? 0 : (selectedPreset.makeupGain || 0);
      makeupGainNodeRef.current.gain.setTargetAtTime(dbToGain(mGain), now, tau);
    }
    if (limiterNodeRef.current) {
      if (bypassLimiter) {
        limiterNodeRef.current.threshold.setTargetAtTime(0, now, tau);
        limiterNodeRef.current.ratio.setTargetAtTime(1, now, tau);
        limiterNodeRef.current.knee.setTargetAtTime(0, now, tau);
      } else {
        limiterNodeRef.current.threshold.setTargetAtTime(selectedPreset.limiter.threshold || -1.0, now, tau);
        limiterNodeRef.current.knee.setTargetAtTime(0, now, tau);
        limiterNodeRef.current.ratio.setTargetAtTime(16, now, tau);
        limiterNodeRef.current.attack.setTargetAtTime(0.0015, now, tau);
        limiterNodeRef.current.release.setTargetAtTime(selectedPreset.limiter.release || 0.09, now, tau);
      }
    }
    if (ceilingGainNodeRef.current) {
      const cGain = bypassLimiter ? 0 : (selectedPreset.limiter.ceiling ?? -1.0);
      ceilingGainNodeRef.current.gain.setTargetAtTime(dbToGain(cGain), now, tau);
    }
  };

  useEffect(() => {
    updateLiveNodes();
  }, [selectedPreset, analysis, bypassEq, bypassCompressor, bypassLimiter]);

  // Clean-crossfade bypass switching
  useEffect(() => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;

    if (dryGainNodeRef.current && wetGainNodeRef.current) {
      if (isPlayingMastered) {
        dryGainNodeRef.current.gain.linearRampToValueAtTime(0, now + 0.05);
        wetGainNodeRef.current.gain.linearRampToValueAtTime(1, now + 0.05);
      } else {
        dryGainNodeRef.current.gain.linearRampToValueAtTime(1, now + 0.05);
        wetGainNodeRef.current.gain.linearRampToValueAtTime(0, now + 0.05);
      }
    }
  }, [isPlayingMastered]);

  const initAudioCtx = () => {
    if (audioCtxRef.current) return audioCtxRef.current;

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new AudioCtx();
    audioCtxRef.current = ctx;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 4096;
    analyserNodeRef.current = analyser;

    const volumeGain = ctx.createGain();
    volumeGain.gain.setValueAtTime(volume, ctx.currentTime);
    volumeGainNodeRef.current = volumeGain;

    const dryGain = ctx.createGain();
    const wetGain = ctx.createGain();
    dryGainNodeRef.current = dryGain;
    wetGainNodeRef.current = wetGain;

    dryGain.gain.setValueAtTime(isPlayingMastered ? 0 : 1, ctx.currentTime);
    wetGain.gain.setValueAtTime(isPlayingMastered ? 1 : 0, ctx.currentTime);

    const inputGain = ctx.createGain();
    const lowCut = ctx.createBiquadFilter();
    lowCut.type = "highpass";
    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = "lowshelf";
    const midPeak = ctx.createBiquadFilter();
    midPeak.type = "peaking";
    const highShelf = ctx.createBiquadFilter();
    highShelf.type = "highshelf";

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, ctx.currentTime);
    compressor.knee.setValueAtTime(6, ctx.currentTime);
    compressor.ratio.setValueAtTime(1.8, ctx.currentTime);
    compressor.attack.setValueAtTime(0.03, ctx.currentTime);
    compressor.release.setValueAtTime(0.12, ctx.currentTime);

    const makeupGain = ctx.createGain();
    makeupGain.gain.setValueAtTime(dbToGain(1.4), ctx.currentTime);

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.setValueAtTime(-1.0, ctx.currentTime);
    limiter.knee.setValueAtTime(0, ctx.currentTime);
    limiter.ratio.setValueAtTime(16, ctx.currentTime);
    limiter.attack.setValueAtTime(0.0015, ctx.currentTime);
    limiter.release.setValueAtTime(0.09, ctx.currentTime);

    const ceilingGain = ctx.createGain();
    ceilingGain.gain.setValueAtTime(dbToGain(-1.0), ctx.currentTime);

    inputGainNodeRef.current = inputGain;
    lowCutNodeRef.current = lowCut;
    lowShelfNodeRef.current = lowShelf;
    midPeakNodeRef.current = midPeak;
    highShelfNodeRef.current = highShelf;
    compressorNodeRef.current = compressor;
    makeupGainNodeRef.current = makeupGain;
    limiterNodeRef.current = limiter;
    ceilingGainNodeRef.current = ceilingGain;

    // Chain nodes
    inputGain
      .connect(lowCut)
      .connect(lowShelf)
      .connect(midPeak)
      .connect(highShelf)
      .connect(compressor)
      .connect(makeupGain)
      .connect(limiter)
      .connect(ceilingGain)
      .connect(wetGain);

    dryGain.connect(analyser);
    wetGain.connect(analyser);
    analyser.connect(volumeGain);
    volumeGain.connect(ctx.destination);

    setAnalyserNode(analyser);
    return ctx;
  };

  const startPlayback = (offsetSeconds: number) => {
    if (!audioBuffer) return;
    const ctx = initAudioCtx();

    if (ctx.state === "suspended") {
      ctx.resume();
    }

    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop();
        sourceNodeRef.current.disconnect();
      } catch (e) {}
    }

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;

    if (dryGainNodeRef.current && inputGainNodeRef.current) {
      source.connect(dryGainNodeRef.current);
      source.connect(inputGainNodeRef.current);
    }

    sourceNodeRef.current = source;
    startTimeRef.current = ctx.currentTime - offsetSeconds;
    pausedTimeRef.current = offsetSeconds;

    updateLiveNodes();
    source.start(0, offsetSeconds);
    setIsPlaying(true);

    if (playbackIntervalRef.current) clearInterval(playbackIntervalRef.current);
    playbackIntervalRef.current = setInterval(() => {
      const elapsed = ctx.currentTime - startTimeRef.current;
      if (elapsed >= audioBuffer.duration) {
        pausePlayback();
        setCurrentTime(0);
        pausedTimeRef.current = 0;
      } else {
        setCurrentTime(elapsed);
      }

      // Live Gain Reduction polling
      if (compressorNodeRef.current) {
        setCompressorReductionDb(compressorNodeRef.current.reduction);
      }
      if (limiterNodeRef.current) {
        setLimiterReductionDb(limiterNodeRef.current.reduction);
      }
    }, 120);
  };

  const pausePlayback = () => {
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop();
        sourceNodeRef.current.disconnect();
      } catch (e) {}
      sourceNodeRef.current = null;
    }
    if (playbackIntervalRef.current) clearInterval(playbackIntervalRef.current);
    setIsPlaying(false);
    setCompressorReductionDb(0);
    setLimiterReductionDb(0);
  };

  const togglePlayPause = () => {
    if (isPlaying) {
      pausePlayback();
    } else {
      startPlayback(currentTime);
    }
  };

  const seekPlayback = (timeSecs: number) => {
    setCurrentTime(timeSecs);
    pausedTimeRef.current = timeSecs;
    if (isPlaying) {
      startPlayback(timeSecs);
    }
  };

  const handleAudioUpload = async (
    uploadedFile: File,
    coverImageUrl?: string | null,
    openMasteringModal: boolean = false
  ) => {
    pausePlayback();
    if (activeStudioTab === "home") {
      setActiveStudioTab("mastering");
    }
    setFile(uploadedFile);
    if (coverImageUrl !== undefined) {
      setImportedCoverArtUrl(coverImageUrl);
    }
    setIsAnalyzing(true);
    setAudioBuffer(null);
    setAnalysis(null);
    setSelectedPreset(null);
    setMasteredBuffer(null);
    setMasteredWavBlob(null);
    setMasteredWavUrl(null);
    setGeminiExplanation(null);
    setGeminiError(null);
    setCurrentTime(0);

    try {
      if (uploadedFile.size < 64) {
        alert("ไฟล์มีขนาดเล็กเกินไป หรือไม่สมบูรณ์");
        return;
      }

      if (uploadedFile.type === "text/html" || uploadedFile.name.toLowerCase().endsWith(".html")) {
        alert("ไฟล์ที่นำเข้าเป็นหน้าเว็บ HTML ไม่ใช่ไฟล์เสียง/วิดีโอ");
        return;
      }

      const arrayBuffer = await uploadedFile.arrayBuffer();

      // Check header bytes for HTML doctype/tags
      const headerSnippet = new TextDecoder().decode(new Uint8Array(arrayBuffer.slice(0, 100)));
      if (headerSnippet.toLowerCase().includes("<!doctype") || headerSnippet.toLowerCase().includes("<html")) {
        alert("ไฟล์ที่ได้รับไม่สมบูรณ์ (เซิร์ฟเวอร์ส่งคืนหน้าเว็บแทนไฟล์สื่อ) กรุณาลองใหม่อีกครั้ง");
        return;
      }

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const tempCtx = new AudioCtx();
      let decodedBuffer: AudioBuffer;

      try {
        decodedBuffer = await tempCtx.decodeAudioData(arrayBuffer);
      } catch (decodeErr) {
        if (uploadedFile.type.includes("video") || uploadedFile.name.toLowerCase().endsWith(".mp4")) {
          throw new Error("เบราว์เซอร์ไม่สามารถถอดรหัสแทร็กเสียงจากวิดีโอนี้ได้ กรุณาลองเลือกดาวน์โหลดเป็นรูปแบบ Audio เพื่อความสมบูรณ์สูงสุด");
        }
        throw decodeErr;
      } finally {
        tempCtx.close();
      }

      setAudioBuffer(decodedBuffer);

      // Perform parallel DSP feature extraction
      const analysisResult = await analyzeAudioBuffer(decodedBuffer);
      setAnalysis(analysisResult);

      const matchedPreset = getPresetForStyle(analysisResult.style, analysisResult, activePlatform);
      setSelectedPreset(matchedPreset);
      if (matchedPreset.diagnosis?.explanation) {
        setGeminiExplanation(matchedPreset.diagnosis.explanation);
      }

      if (openMasteringModal) {
        setIsRemasterModalOpen(true);
      }

      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      console.error("Audio Decode/Analysis failed:", err);
      alert(err.message || "Failed to read audio file. Please check file format.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleAudioUpload(e.target.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleAudioUpload(e.dataTransfer.files[0]);
    }
  };

  const handleLoadDemoTrack = (title: string = "Twilight (Fly High)") => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const sampleRate = 48000;
      const duration = 12;
      const numFrames = sampleRate * duration;
      const buffer = ctx.createBuffer(2, numFrames, sampleRate);
      const ch0 = buffer.getChannelData(0);
      const ch1 = buffer.getChannelData(1);

      const chords = [
        [220.00, 261.63, 329.63, 392.00],
        [174.61, 220.00, 261.63, 329.63],
        [130.81, 164.81, 196.00, 246.94],
        [196.00, 246.94, 293.66, 349.23],
      ];

      for (let i = 0; i < numFrames; i++) {
        const t = i / sampleRate;
        const chordIdx = Math.floor((t % 8) / 2);
        const currentChord = chords[chordIdx % chords.length];
        
        let sampleL = 0;
        let sampleR = 0;

        for (let k = 0; k < currentChord.length; k++) {
          const freq = currentChord[k];
          const detune = 1.002;
          const osc1 = Math.sin(2 * Math.PI * freq * t);
          const osc2 = Math.sin(2 * Math.PI * freq * detune * t);
          sampleL += (osc1 * 0.10);
          sampleR += (osc2 * 0.10);
        }

        const bassFreq = currentChord[0] * 0.5;
        const bass = Math.sin(2 * Math.PI * bassFreq * t) * 0.18;
        sampleL += bass;
        sampleR += bass;

        const beatTime = t % 0.5;
        if (beatTime < 0.1) {
          const kickFreq = 140 * Math.exp(-beatTime * 35);
          const kickEnv = Math.exp(-beatTime * 25);
          const kick = Math.sin(2 * Math.PI * kickFreq * beatTime) * kickEnv * 0.4;
          sampleL += kick;
          sampleR += kick;
        }

        const hatTime = (t + 0.25) % 0.5;
        if (hatTime < 0.05) {
          const noise = (Math.random() * 2 - 1) * Math.exp(-hatTime * 60) * 0.06;
          sampleL += noise * 0.7;
          sampleR += noise * 1.2;
        }

        ch0[i] = Math.max(-0.95, Math.min(0.95, sampleL));
        ch1[i] = Math.max(-0.95, Math.min(0.95, sampleR));
      }
      ctx.close();

      setAudioBuffer(buffer);
      const mockFile = new File([new Uint8Array(100)], `${title}.wav`, { type: "audio/wav" });
      setFile(mockFile);

      setIsAnalyzing(true);
      analyzeAudioBuffer(buffer).then((analysisResult) => {
        setAnalysis(analysisResult);
        const matchedPreset = getPresetForStyle(AudioStyle.CyberpunkTrap, analysisResult, activePlatform);
        setSelectedPreset(matchedPreset);
        if (matchedPreset.diagnosis?.explanation) {
          setGeminiExplanation(matchedPreset.diagnosis.explanation);
        }
      }).catch(console.error).finally(() => {
        setIsAnalyzing(false);
      });

      setActiveStudioTab("mastering");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      console.error("Demo track generation failed:", e);
      setActiveStudioTab("mastering");
    }
  };

  const handleRenderMaster = async (options?: { tuneToStandard?: boolean; targetLufs?: number; targetTruePeak?: number }) => {
    if (!audioBuffer || !selectedPreset) return;

    const tuneToStandard = options?.tuneToStandard ?? true;
    const targetLufs = options?.targetLufs ?? selectedPreset.targetLufs;
    const targetTruePeak = options?.targetTruePeak ?? selectedPreset.targetTruePeak;

    setIsMastering(true);
    setMasteringProgress(0);
    setMasteringLogs([]);

    const log = (msg: string) => {
      setMasteringLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
    };

    try {
      const rateLabel = selectedSampleRate === 48000 ? "48.0 kHz (HD Broadcast)" : "44.1 kHz (CD Streaming)";
      log(`Initializing Offline Audio Context at ${rateLabel}...`);
      if (tuneToStandard) {
        log(`Applying strict DSP tuning to platform standard [Target: ${targetLufs.toFixed(1)} LUFS / ${targetTruePeak.toFixed(1)} dBTP]...`);
      } else {
        log(`Rendering with current custom parameters (no standard normalization)...`);
      }

      const rendered = await renderMasteredAudio(
        audioBuffer,
        selectedPreset,
        (progress) => setMasteringProgress(progress),
        selectedSampleRate,
        {
          strictStandard: tuneToStandard,
          targetLufs,
          targetTruePeak,
        }
      );

      log(`Encoding ${selectedBitDepth}-bit PCM WAV container at ${selectedSampleRate} Hz...`);
      setMasteredBuffer(rendered);

      const wavBlob = encodeWAV(rendered, selectedBitDepth);
      const wavUrl = URL.createObjectURL(wavBlob);
      setMasteredWavBlob(wavBlob);
      setMasteredWavUrl(wavUrl);

      const baseName = file ? file.name.replace(/\.[^/.]+$/, "") : "ZeroDay_Master";
      const rateShort = selectedSampleRate === 48000 ? "48kHz" : "44.1kHz";
      const platLabel = activePlatform ? activePlatform.toUpperCase() : "MASTER";
      let autoDownloadUrl = wavUrl;
      let autoDownloadFilename = `MASTER_${baseName}_${platLabel}_${selectedBitDepth}bit_${rateShort}.wav`;

      if (exportFormat === "flac") {
        log(`Encoding Lossless FLAC compressed audio codec at ${selectedSampleRate} Hz...`);
        try {
          const flacBlob = await encodeFLAC(rendered);
          const flacUrl = URL.createObjectURL(flacBlob);
          setMasteredFlacBlob(flacBlob);
          setMasteredFlacUrl(flacUrl);
          autoDownloadUrl = flacUrl;
          autoDownloadFilename = `MASTER_${baseName}_${platLabel}_${rateShort}.flac`;
          log("FLAC Lossless encoding complete!");
        } catch (flacErr) {
          console.warn("FLAC encoding error:", flacErr);
        }
      }

      // Read real ITU-R BS.1770-4 loudness report
      const rep = getLastRenderReport();
      if (rep) {
        log(formatRenderReport(rep));
      }

      // Trigger direct browser download immediately so the user gets their mastered file right away
      try {
        const a = document.createElement("a");
        a.href = autoDownloadUrl;
        a.download = autoDownloadFilename;
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          try {
            document.body.removeChild(a);
          } catch {}
        }, 300);
      } catch {}

      log(`Mastering successful! ${platLabel} [${targetLufs.toFixed(1)} LUFS / ${targetTruePeak.toFixed(1)} dBTP] ${selectedBitDepth}-bit / ${rateShort} Master ready and downloaded.${tuneToStandard ? " (จูนระดับเสียงมาตรฐานจริงตามสเปกแพลตฟอร์มแล้ว)" : ""}`);
      setIsPlayingMastered(true);
    } catch (err: any) {
      console.error("Mastering failed:", err);
      log(`[ERROR] Rendering failed: ${err.message}`);
    } finally {
      setIsMastering(false);
    }
  };

  const handleMasteringModalComplete = (
    mastered: AudioBuffer,
    preset: MasteringPreset,
    wavBlob: Blob,
    wavUrl: string,
    flacBlob?: Blob,
    flacUrl?: string,
    bitDepth?: BitDepth,
    sampleRate?: SampleRate
  ) => {
    setMasteredBuffer(mastered);
    setSelectedPreset(preset);
    setMasteredWavBlob(wavBlob);
    setMasteredWavUrl(wavUrl);
    if (flacBlob && flacUrl) {
      setMasteredFlacBlob(flacBlob);
      setMasteredFlacUrl(flacUrl);
    }
    if (bitDepth) {
      setSelectedBitDepth(bitDepth);
    }
    if (sampleRate) {
      setSelectedSampleRate(sampleRate);
    }
    if (preset.description) {
      setGeminiExplanation(preset.description);
    }
    setIsPlayingMastered(true);
  };

  const handleGeminiTune = async () => {
    if (!analysis) return;

    setIsGeminiTuning(true);
    setGeminiError(null);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);

    try {
      let result: any = null;
      const activeEngine = aiProvider === "bedrock" ? `AWS Bedrock (${bedrockModel})` : "Multi-Model AI Engine";

      // 1. Direct AWS Bedrock Mantle Gateway (DeepSeek v3.2 / GPT-OSS 120B)
      if (aiProvider === "bedrock" && bedrockApiKey) {
        try {
          const sysPrompt = `You are an elite Senior Audio Mastering Engineer and DSP Architect. Calculate unrounded bespoke DSP mastering parameters based on the track metrics. Return ONLY valid raw JSON with fields: inputGain (number), eq { lowCut { frequency }, lowShelf { frequency, gain }, midPeak { frequency, gain, Q }, highShelf { frequency, gain } }, compressor { threshold, ratio, attack, release, knee }, makeupGain (number), limiter { ceiling, threshold }, diagnosis { mixDeficiencies: string[], spectralHighlights: string[], dynamicStrategy: string, correctiveEqRationale: string, lufsTargetExplanation: string, masteringGrade: string, recommendedBitDepth: number, explanation: string }, explanation: string.`;
          const usrPrompt = `Analyze: Genre=${analysis.style}, RMS=${analysis.rms > 0 ? (20 * Math.log10(analysis.rms)).toFixed(1) : -18}dBFS, Peak=${analysis.peak > 0 ? (20 * Math.log10(analysis.peak)).toFixed(1) : -1}dBFS, CrestFactor=${analysis.crestFactor}dB, Energy=Bass:${analysis.spectralEnergy?.bass}% Mids:${analysis.spectralEnergy?.mids}% Highs:${analysis.spectralEnergy?.highs}%. Return exact JSON.`;

          const bRes = await fetch("https://bedrock-mantle.us-east-1.api.aws/v1/chat/completions", {
            method: "POST",
            signal: controller.signal,
            headers: {
              "Authorization": `Bearer ${bedrockApiKey}`,
              "OpenAI-Project": "default",
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              model: bedrockModel || "deepseek.v3.2",
              messages: [
                { role: "system", content: sysPrompt },
                { role: "user", content: usrPrompt }
              ],
              temperature: 0.25,
              max_tokens: 1600
            })
          });

          if (bRes.ok) {
            const bJson = await bRes.json();
            const rawContent = bJson?.choices?.[0]?.message?.content;
            if (rawContent) {
              const cleaned = rawContent.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
              const firstBrace = cleaned.indexOf("{");
              const lastBrace = cleaned.lastIndexOf("}");
              if (firstBrace !== -1 && lastBrace !== -1) {
                result = JSON.parse(cleaned.substring(firstBrace, lastBrace + 1));
              }
            }
          }
        } catch (bErr) {
          console.warn("Direct Bedrock Mantle attempt in handleGeminiTune failed, falling back:", bErr);
        }
      }

      // 2. Direct Google Gemini 3.8 Flash browser call if geminiApiKey is provided
      const activeGeminiKey = geminiApiKey || localStorage.getItem("gemini_api_key") || "";
      if (!result && (aiProvider === "gemini" || activeGeminiKey)) {
        try {
          if (activeGeminiKey) {
            const ai = new GoogleGenAI({ apiKey: activeGeminiKey });
            const sysPrompt = `You are an elite Senior Audio Mastering Engineer and DSP Architect. Calculate unrounded bespoke DSP mastering parameters based on the track metrics. Return ONLY valid raw JSON with fields: inputGain (number), eq { lowCut { frequency }, lowShelf { frequency, gain }, midPeak { frequency, gain, Q }, highShelf { frequency, gain } }, compressor { threshold, ratio, attack, release, knee }, makeupGain (number), limiter { ceiling, threshold }, diagnosis { mixDeficiencies: string[], spectralHighlights: string[], dynamicStrategy: string, correctiveEqRationale: string, lufsTargetExplanation: string, masteringGrade: string, recommendedBitDepth: number, explanation: string }, explanation: string.`;
            const usrPrompt = `Analyze: Genre=${analysis.style}, RMS=${analysis.rms > 0 ? (20 * Math.log10(analysis.rms)).toFixed(1) : -18}dBFS, Peak=${analysis.peak > 0 ? (20 * Math.log10(analysis.peak)).toFixed(1) : -1}dBFS, CrestFactor=${analysis.crestFactor}dB, Energy=Bass:${analysis.spectralEnergy?.bass}% Mids:${analysis.spectralEnergy?.mids}% Highs:${analysis.spectralEnergy?.highs}%. Return exact JSON.`;

            const modelsToTry = [
              "gemini-3.8-flash",
              "gemini-3.5-flash",
              "gemini-3.0-flash",
              "gemini-2.5-flash",
              "gemini-2.5-pro",
            ];

            for (const model of modelsToTry) {
              try {
                const res = await ai.models.generateContent({
                  model,
                  contents: `${sysPrompt}\n\n${usrPrompt}`,
                  config: { responseMimeType: "application/json" },
                });
                const txt = res?.text;
                if (txt) {
                  const cleaned = txt.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
                  const firstBrace = cleaned.indexOf("{");
                  const lastBrace = cleaned.lastIndexOf("}");
                  if (firstBrace !== -1 && lastBrace !== -1) {
                    const parsed = JSON.parse(cleaned.substring(firstBrace, lastBrace + 1));
                    if (parsed && (parsed.eq || parsed.compressor)) {
                      result = parsed;
                      if (!result.diagnosis) result.diagnosis = {};
                      result.diagnosis.aiEngine = `Google Gemini (${model})`;
                      break;
                    }
                  }
                }
              } catch (gErr) {
                console.warn(`Browser Gemini (${model}) failed:`, gErr);
              }
            }
          }
        } catch (geminiErr) {
          console.warn("Direct browser Gemini attempt failed:", geminiErr);
        }
      }

      // 3. Fallback to /api/gemini/analyze if on local server, otherwise use Client-Side DSP Acoustic Core
      if (!result) {
        try {
          const response = await fetch("/api/gemini/analyze", {
            method: "POST",
            signal: controller.signal,
            headers: {
              "Content-Type": "application/json",
              "x-ai-provider": aiProvider,
              "x-bedrock-api-key": bedrockApiKey,
              "x-bedrock-model": bedrockModel,
              ...(geminiApiKey ? { "x-gemini-api-key": geminiApiKey } : {}),
            },
            body: JSON.stringify({
              analysis,
              aiProvider,
              bedrockApiKey,
              bedrockModel,
              geminiApiKey: geminiApiKey || undefined,
            }),
          });

          if (response.ok && (response.headers.get("content-type") || "").includes("application/json")) {
            result = await response.json();
          }
        } catch {}
      }

      // 4. Zero-Cloud Client-Side Producer Acoustic Engine (Always succeeds 100% locally in browser)
      if (!result) {
        const targetStyle = selectedPreset?.style || analysis.style;
        const producerResult = computeProducerMasteringPreset(analysis, targetStyle, activePlatform);
        clearTimeout(timer);
        setSelectedPreset(producerResult.preset);
        setGeminiExplanation(producerResult.diagnosis?.explanation || producerResult.preset.description);
        return;
      }

      clearTimeout(timer);

      const platSpec = getPlatformTarget(activePlatform);
      const geminiPreset: MasteringPreset = {
        name: result.diagnosis?.aiEngine ? `✨ ${result.diagnosis.aiEngine} [${platSpec.short}]` : (aiProvider === "gemini" && geminiApiKey ? `✨ GEMINI 3.8 FLASH [${platSpec.short}]` : (aiProvider === "bedrock" && bedrockApiKey ? `⚡ AWS BEDROCK (${bedrockModel}) [${platSpec.short}]` : `🪄 PRODUCER DSP [${platSpec.short}]`)),
        style: selectedPreset?.style || analysis.style,
        platform: activePlatform,
        targetLufs: platSpec.lufs,
        targetTruePeak: platSpec.truePeak,
        sampleRate: platSpec.recommendedSampleRate,
        description: `Custom DSP optimized for ${platSpec.label} (${platSpec.lufs} LUFS / ${platSpec.truePeak} dBTP). ${result.explanation || ""}`,
        inputGain: result.inputGain ?? 0,
        eq: {
          lowCut: { type: "highpass", frequency: result.eq?.lowCut?.frequency ?? 30, Q: 0.707, gain: 0 },
          lowShelf: { type: "lowshelf", frequency: result.eq?.lowShelf?.frequency ?? 100, Q: 0.707, gain: result.eq?.lowShelf?.gain ?? 0.8 },
          midPeak: { type: "peaking", frequency: result.eq?.midPeak?.frequency ?? 2200, Q: result.eq?.midPeak?.Q ?? 0.9, gain: result.eq?.midPeak?.gain ?? 0.3 },
          highShelf: { type: "highshelf", frequency: result.eq?.highShelf?.frequency ?? 10500, Q: 0.707, gain: result.eq?.highShelf?.gain ?? 1.2 }
        },
        compressor: {
          threshold: result.compressor?.threshold ?? -14,
          knee: result.compressor?.knee ?? 8,
          ratio: result.compressor?.ratio ?? 1.8,
          attack: result.compressor?.attack ?? 0.03,
          release: result.compressor?.release ?? 0.12
        },
        makeupGain: result.makeupGain ?? 1.6,
        limiter: {
          threshold: platSpec.truePeak,
          ceiling: platSpec.truePeak,
          release: 0.1
        },
        diagnosis: result.diagnosis
      };

      setSelectedPreset(geminiPreset);
      setGeminiExplanation(result.explanation);
    } catch (err: any) {
      console.error("Auto-Tune failed:", err);
      setGeminiError(err.message || "การจูนเสียงล้มเหลว กรุณาลองใหม่อีกครั้ง");
    } finally {
      setIsGeminiTuning(false);
    }
  };

  const handleSelectPlatform = (pId: PlatformId) => {
    setActivePlatform(pId);
    localStorage.setItem("zfm_target_platform", pId);
    const platSpec = getPlatformTarget(pId);
    if (platSpec.recommendedSampleRate) {
      setSelectedSampleRate(platSpec.recommendedSampleRate);
    }
    if (analysis || selectedPreset) {
      const targetStyle = selectedPreset?.style || analysis?.style || AudioStyle.PopRock;
      const dynamicTargetPreset = getPresetForStyle(targetStyle, analysis, pId);
      setSelectedPreset(dynamicTargetPreset);
      if (dynamicTargetPreset.diagnosis?.explanation) {
        setGeminiExplanation(dynamicTargetPreset.diagnosis.explanation);
      }
    }
  };

  const handleApplyStemMaster = async (mixedBuffer: AudioBuffer) => {
    pausePlayback();
    setAudioBuffer(mixedBuffer);
    setMasteredBuffer(null);
    setMasteredWavBlob(null);
    setMasteredWavUrl(null);
    setMasteredFlacBlob(null);
    setMasteredFlacUrl(null);
    setIsPlayingMastered(false);
    setActiveStudioTab("mastering");

    setIsAnalyzing(true);
    try {
      const newAnalysis = await analyzeAudioBuffer(mixedBuffer);
      setAnalysis(newAnalysis);
      const newPreset = getPresetForStyle(newAnalysis.style, newAnalysis, activePlatform);
      setSelectedPreset(newPreset);
      if (newPreset.diagnosis?.explanation) {
        setGeminiExplanation(newPreset.diagnosis.explanation);
      }
    } catch (e) {
      console.error("Re-analysis of stem mix failed:", e);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleLogout = async () => {
    try {
      await firebaseLogout();
    } catch (_) {}
    localStorage.removeItem("zfm_active_user");
    setCurrentUser(null);
  };

  const handleLoginSuccess = (user: UserAccount) => {
    localStorage.setItem("zfm_active_user", JSON.stringify(user));
    setCurrentUser(user);
  };

  // Phase 2 UX: Auto-Save Project State & Unsaved Changes Guard
  const [activeFeatureItem, setActiveFeatureItem] = useState<string>("");
  const [lastSavedTime, setLastSavedTime] = useState<string>(() => {
    return new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
  });

  useEffect(() => {
    try {
      const payload = {
        activeStudioTab,
        activePlatform,
        selectedBitDepth,
        selectedSampleRate,
        exportFormat,
        trackName: file?.name || null,
        presetName: selectedPreset?.name || null,
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem("zfm_project_autosave_v5", JSON.stringify(payload));
      setLastSavedTime(
        new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })
      );
    } catch {}
  }, [
    activeStudioTab,
    activePlatform,
    selectedBitDepth,
    selectedSampleRate,
    exportFormat,
    file,
    selectedPreset,
  ]);

  const hasUnsavedWork = Boolean(audioBuffer && !masteredBuffer);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedWork) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedWork]);

  // Phase 2 UX: Compute 4-Step Workflow Stage & System Status
  const currentWorkflowStep: WorkflowStep = masteredBuffer
    ? 4
    : audioBuffer && isPlaying
      ? 3
      : audioBuffer
        ? 2
        : 1;

  const systemStatus: SystemLifecycleStatus = geminiError
    ? "error"
    : isAnalyzing
      ? "analyzing"
      : isMastering || isGeminiTuning
        ? "processing"
        : masteredBuffer || audioBuffer
          ? "ready"
          : "idle";

  // Studio PIN Lock Screen (Personal Studio Locked at 144990)
  if (!isPinUnlocked) {
    return (
      <StudioPinLock
        requiredPin="144990"
        onUnlock={() => setIsPinUnlocked(true)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-slate-900 flex flex-col font-sans antialiased selection:bg-sky-500/20 selection:text-sky-900 relative overflow-x-hidden">
      {/* Top HeaderNav (Unified Clean Light Studio Navigation) */}
      <HeaderNav
        activeTab={activeStudioTab}
        onTabChange={(tab) => {
          setActiveStudioTab(tab);
          setActiveFeatureItem("");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
        onOpenBlueprint={() => setIsBlueprintOpen(true)}
        onLockStudio={() => {
          localStorage.removeItem("zfm_pin_unlocked");
          sessionStorage.removeItem("zfm_pin_unlocked");
          setIsPinUnlocked(false);
        }}
        isApiKeyActive={Boolean(geminiApiKey || bedrockApiKey)}
        currentUserTitle={currentUser?.username || "Personal Studio Admin"}
        onOpenCoverArtStudio={() => {
          setActiveStudioTab("art");
          setShowFullCoverArt(true);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onOpenSunoImporter={() => {
          setTimeout(() => {
            document.getElementById("media-downloader-section")?.scrollIntoView({ behavior: "smooth" });
          }, 120);
        }}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-[1850px] w-full mx-auto px-4 lg:px-6 py-4">
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={handleFileInputChange}
        />

        {/* 2-Column Responsive Layout: Left Sidebar Dock + Main Content Stage */}
        <div className="flex flex-col lg:flex-row gap-5 items-start">
          
          {/* Left Navigation Dock */}
          <LeftSidebar
            activeTab={activeStudioTab}
            onTabChange={(tab) => {
              setActiveStudioTab(tab);
              setActiveFeatureItem("");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onNewSessionClick={() => {
              if (fileInputRef.current) {
                fileInputRef.current.click();
              }
            }}
            onOpenBlueprint={() => setIsBlueprintOpen(true)}
            onOpenSettings={() => setIsApiKeyModalOpen(true)}
            activeFeatureItem={activeFeatureItem}
            onSelectFeatureItem={(itemId) => {
              setActiveFeatureItem(itemId);
              if (activeStudioTab === "art") {
                if (itemId === "cover-art") {
                  setShowFullCoverArt(true);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                } else if (itemId === "media-desk" || itemId === "ai-visualizer") {
                  setShowFullCoverArt(false);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                } else if (itemId === "video-editor") {
                  setShowFullCoverArt(false);
                  setTimeout(() => {
                    document.getElementById("timeline-workstation")?.scrollIntoView({ behavior: "smooth" });
                  }, 100);
                } else {
                  setShowFullCoverArt(false);
                  setTimeout(() => {
                    document.getElementById("cover-art-bottom-card")?.scrollIntoView({ behavior: "smooth" });
                  }, 100);
                }
              } else if (activeStudioTab === "subtitles") {
                if (
                  itemId === "subtitles" ||
                  itemId === "autolyrics" ||
                  itemId === "subtitle-editor" ||
                  itemId === "auto-lyrics"
                ) {
                  setShowFullSubtitles(true);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                } else if (itemId === "distribute" || itemId === "export-dist") {
                  setShowFullSubtitles(false);
                  setTimeout(() => {
                    document.getElementById("lyrics-export-section")?.scrollIntoView({ behavior: "smooth" });
                  }, 100);
                } else {
                  setShowFullSubtitles(false);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              } else if (activeStudioTab === "mastering" || activeStudioTab === "stems") {
                if (itemId === "export-delivery" || itemId === "reference-match") {
                  setActiveStudioTab("mastering");
                  setTimeout(() => {
                    document.getElementById("mastering-export-section")?.scrollIntoView({ behavior: "smooth" });
                  }, 100);
                } else if (itemId === "batch-processing") {
                  setTimeout(() => {
                    document.getElementById("media-downloader-section")?.scrollIntoView({ behavior: "smooth" });
                  }, 100);
                } else {
                  setActiveStudioTab("mastering");
                  if (!audioBuffer) {
                    handleLoadDemoTrack("Twilight (Original Mix)");
                  }
                }
              }
            }}
          />

          {/* Right Main Stage */}
          <div className="flex-1 min-w-0 w-full space-y-4">
            {/* Phase 2 UX: 4-Step Workflow Bar + System Status + Auto-Save Indicator */}
            <WorkflowStepperBar
              activeTab={activeStudioTab}
              currentStep={currentWorkflowStep}
              systemStatus={systemStatus}
              errorMessage={geminiError}
              errorActionHint="ตรวจสอบการเชื่อมต่อ API Key ที่มุมขวาบน หรือใช้โหมด Client-Side DSP อัตโนมัติได้ทันทีโดยไม่ต้องใช้คีย์"
              onClearError={() => setGeminiError(null)}
              lastSavedTime={lastSavedTime}
              hasUnsavedChanges={hasUnsavedWork}
              onStepClick={(step) => {
                if (step === 1 && fileInputRef.current) {
                  fileInputRef.current.click();
                } else if (step === 3 && audioBuffer) {
                  togglePlayPause();
                } else if (step === 4 && audioBuffer) {
                  handleRenderMaster();
                }
              }}
            />
            
            {/* 1. Home Dashboard Hub (Matching Top-Left Mockup) */}
            {activeStudioTab === "home" && (
              <HomeDashboard
                onNavigate={(tab) => {
                  setActiveStudioTab(tab);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                onNewSessionClick={() => {
                  if (fileInputRef.current) {
                    fileInputRef.current.click();
                  }
                }}
                onLoadDemoTrack={handleLoadDemoTrack}
                onOpenBlueprint={() => setIsBlueprintOpen(true)}
                onOpenSunoImporter={() => {
                  setActiveStudioTab("mastering");
                  setTimeout(() => {
                    document.getElementById("media-downloader-section")?.scrollIntoView({ behavior: "smooth" });
                  }, 150);
                }}
              />
            )}
        
            {/* 2. Mastering Studio - When No Audio is Loaded (Clean Light Studio Dropzone) */}
            {activeStudioTab === "mastering" && !audioBuffer && (
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                className="w-full"
              >
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`w-full min-h-[420px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center p-8 text-center transition-all relative overflow-hidden group shadow-xs ${
                    isDragging
                      ? "border-sky-500 bg-sky-50"
                      : "border-slate-300 bg-white hover:border-sky-400"
                  }`}
                >
                  <div className="relative z-10 space-y-5 max-w-lg">
                    <div className="w-18 h-18 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center mx-auto shadow-2xs group-hover:scale-105 transition-all">
                      {isAnalyzing ? (
                        <Sparkles className="w-9 h-9 text-sky-500 animate-spin" />
                      ) : (
                        <UploadCloud className="w-9 h-9 text-sky-500" />
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <h2 className="font-sans text-2xl font-black text-slate-900 tracking-tight">
                        {isAnalyzing ? "กำลังวิเคราะห์สัญญาณเสียง..." : "1. เพิ่มไฟล์เสียงเพื่อเริ่มมาสเตอริง"}
                      </h2>
                      <p className="font-sans text-xs text-slate-600 leading-relaxed">
                        {isAnalyzing 
                          ? "กำลังถอดรหัส PCM และวัดค่าความดัง ITU-R BS.1770-5 LUFS / True-Peak..." 
                          : "ลากไฟล์เสียง (.wav, .mp3, .flac, .m4a) มาวางที่นี่ หรือกดปุ่มด้านล่าง ประมวลผลในเบราว์เซอร์ 100%"}
                      </p>
                    </div>

                    {!isAnalyzing && (
                      <div className="space-y-4">
                        {/* Single Primary CTA + Subtle Secondary Button */}
                        <div className="flex flex-wrap items-center justify-center gap-3">
                          <label className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-sky-500 hover:bg-sky-600 text-xs font-sans font-extrabold uppercase tracking-wider text-white shadow-sm cursor-pointer transition-all select-none active:scale-[0.98]">
                            <Music className="w-4 h-4" />
                            เริ่มมาสเตอริง (เลือกไฟล์เสียง)
                            <input
                              type="file"
                              accept="audio/*"
                              className="hidden"
                              onChange={handleFileInputChange}
                            />
                          </label>

                          <button
                            type="button"
                            onClick={() => handleLoadDemoTrack("Twilight (Fly High)")}
                            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-sans font-bold transition-all cursor-pointer"
                          >
                            <Sparkles className="w-4 h-4 text-sky-500" />
                            ทดลองด้วยเพลงตัวอย่าง (Load Demo)
                          </button>
                        </div>

                        {/* Major Target Platforms Pre-Selector */}
                        <div className="pt-2 space-y-2">
                          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                            🎯 เลือกแพลตฟอร์มเป้าหมาย (TARGET PLATFORM LUFS)
                          </span>
                          <div className="flex flex-wrap items-center justify-center gap-2">
                            {PLATFORM_ORDER.map((pId) => {
                              const p = PLATFORM_TARGETS[pId];
                              const isSelected = activePlatform === pId;
                              return (
                                <button
                                  key={pId}
                                  type="button"
                                  onClick={() => handleSelectPlatform(pId)}
                                  className={`px-3 py-1.5 rounded-xl border font-mono text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                                    isSelected
                                      ? "bg-sky-50 text-sky-700 border-sky-400 font-extrabold shadow-2xs"
                                      : "bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900"
                                  }`}
                                >
                                  <span>{p.icon}</span>
                                  <span>{p.short}</span>
                                  <span className={`text-[10px] ${isSelected ? "text-sky-700 font-extrabold" : "text-slate-500"}`}>
                                    ({p.lufs} LUFS)
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          <p className="font-sans text-xs text-slate-500">
                            {PLATFORM_TARGETS[activePlatform]?.note}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* 3. Mastering Studio Desk (Matching Image 1) */}
            {activeStudioTab === "mastering" && audioBuffer && (
              <MasteringStudioDesk
                audioBuffer={audioBuffer}
                masteredBuffer={masteredBuffer}
                analysis={analysis}
                selectedPreset={selectedPreset}
                activePlatform={activePlatform}
                onPlatformChange={handleSelectPlatform}
                onUpdatePreset={setSelectedPreset}
                isPlaying={isPlaying}
                isPlayingMastered={isPlayingMastered}
                currentTime={currentTime}
                onTogglePlay={togglePlayPause}
                onSeek={seekPlayback}
                onToggleMastered={setIsPlayingMastered}
                file={file}
                onReplaceAudio={() => {
                  if (fileInputRef.current) {
                    fileInputRef.current.click();
                  }
                }}
                onOpenRemasterModal={() => setIsRemasterModalOpen(true)}
                onRenderMaster={handleRenderMaster}
                isMastering={isMastering}
                masteringProgress={masteringProgress}
                analyserNode={analyserNode}
                bypassEq={bypassEq}
                bypassCompressor={bypassCompressor}
                bypassLimiter={bypassLimiter}
                onToggleEqBypass={() => setBypassEq(prev => !prev)}
                onToggleCompressorBypass={() => setBypassCompressor(prev => !prev)}
                onToggleLimiterBypass={() => setBypassLimiter(prev => !prev)}
                compressorReductionDb={compressorReductionDb}
                limiterReductionDb={limiterReductionDb}
                exportFormat={exportFormat}
                onExportFormatChange={setExportFormat}
                selectedBitDepth={selectedBitDepth}
                onBitDepthChange={setSelectedBitDepth}
                selectedSampleRate={selectedSampleRate}
                onSampleRateChange={setSelectedSampleRate}
                masteredWavUrl={masteredWavUrl}
                masteredFlacUrl={masteredFlacUrl}
                onLoadDemoTrack={() => handleLoadDemoTrack("Twilight (Original Mix)")}
              />
            )}

            {/* 4. Tab: Stem Separation */}
            {activeStudioTab === "stems" && (
              <div className="space-y-4">
                <StemMixerPanel
                  audioBuffer={audioBuffer}
                  genreStyle={analysis?.style}
                  geminiApiKey={geminiApiKey}
                  onApplyStemMaster={handleApplyStemMaster}
                />
              </div>
            )}

            {/* 5. Tab: Media Studio (Matching Image 2) */}
            {activeStudioTab === "art" && (
              <div className="space-y-4">
                {showFullCoverArt ? (
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => setShowFullCoverArt(false)}
                      className="py-2 px-4 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white font-sans text-xs font-bold flex items-center gap-2 cursor-pointer transition-all border border-slate-700"
                    >
                      ← Back to Media Studio Workstation
                    </button>
                    <CoverArtStudio
                      audioBuffer={audioBuffer}
                      analyserNode={analyserNode}
                      isPlaying={isPlaying}
                      onTogglePlay={togglePlayPause}
                      defaultTitle={file ? file.name.split(".").slice(0, -1).join(".") : "Twilight (Fly High)"}
                      defaultArtist={file ? "AURA Artist" : "AURA Artist"}
                      defaultGenre={analysis?.style || "Pop / Electronic"}
                      defaultCoverImageUrl={importedCoverArtUrl}
                      geminiApiKey={geminiApiKey}
                    />
                  </div>
                ) : (
                  <MediaStudioDesk
                    audioBuffer={audioBuffer}
                    analyserNode={analyserNode}
                    isPlaying={isPlaying}
                    onTogglePlay={togglePlayPause}
                    onSeek={seekPlayback}
                    currentTime={currentTime}
                    file={file}
                    onReplaceAudio={() => {
                      if (fileInputRef.current) fileInputRef.current.click();
                    }}
                    geminiApiKey={geminiApiKey}
                    defaultCoverImageUrl={importedCoverArtUrl}
                    onOpenFullCoverArt={() => setShowFullCoverArt(true)}
                  />
                )}
              </div>
            )}

            {/* 6. Tab: Lyrics Studio (Matching Image 3) */}
            {activeStudioTab === "subtitles" && (
              <div className="space-y-4">
                {showFullSubtitles ? (
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => setShowFullSubtitles(false)}
                      className="py-2 px-4 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white font-sans text-xs font-bold flex items-center gap-2 cursor-pointer transition-all border border-slate-700"
                    >
                      ← Back to Lyrics Studio Workstation
                    </button>
                    <SubtitleStudioPanel
                      defaultTitle={file ? file.name.split(".").slice(0, -1).join(".") : "Twilight (Fly High)"}
                      defaultArtist="AURA Artist"
                      defaultGenre={analysis?.style || "Pop / Electronic"}
                      duration={audioBuffer?.duration || 202}
                      audioBuffer={audioBuffer}
                      currentTime={currentTime}
                      isPlaying={isPlaying}
                      onTogglePlay={togglePlayPause}
                      onSeek={seekPlayback}
                      geminiApiKey={geminiApiKey}
                      bedrockApiKey={bedrockApiKey}
                      bedrockModel={bedrockModel}
                      aiProvider={aiProvider}
                      onAudioUploadRequested={() => {
                        if (fileInputRef.current) fileInputRef.current.click();
                      }}
                    />
                  </div>
                ) : (
                  <LyricsStudioDesk
                    audioBuffer={audioBuffer}
                    currentTime={currentTime}
                    isPlaying={isPlaying}
                    onTogglePlay={togglePlayPause}
                    onSeek={seekPlayback}
                    defaultTitle={file ? file.name.split(".").slice(0, -1).join(".") : "Twilight (Fly High)"}
                    defaultArtist="AURA Artist"
                    defaultGenre={analysis?.style || "Pop / Electronic"}
                    duration={audioBuffer?.duration || 202}
                    geminiApiKey={geminiApiKey}
                    bedrockApiKey={bedrockApiKey}
                    bedrockModel={bedrockModel}
                    aiProvider={aiProvider}
                    onReplaceAudio={() => {
                      if (fileInputRef.current) fileInputRef.current.click();
                    }}
                    onOpenFullSubtitles={() => setShowFullSubtitles(true)}
                  />
                )}
              </div>
            )}

          </div>
        </div>

        {/* Media Downloader & Import Desk (Replaced Google Drive) */}
        <div id="media-downloader-section" className="pt-6">
          <MediaDownloaderPanel
            onFileImported={handleAudioUpload}
            masteredBlob={masteredWavBlob}
            masteredFilename={file ? `MASTER_${file.name.split(".").slice(0, -1).join(".")}.${exportFormat}` : null}
          />
        </div>
      </main>

      {/* Footer Bar */}
      <FooterBar
        onOpenBlueprint={() => setIsBlueprintOpen(true)}
        onOpenSettings={() => setIsApiKeyModalOpen(true)}
      />

      {/* Interactive AI Remastering Modal (DeepSeek v3.2 / Bedrock & Gemini 3.8 + Bit-Depth 16/24/32-Bit Selection + Confirm Step) */}
      <RemasterConfirmModal
        isOpen={isRemasterModalOpen}
        onClose={() => setIsRemasterModalOpen(false)}
        audioBuffer={audioBuffer}
        analysis={analysis}
        file={file}
        geminiApiKey={geminiApiKey}
        bedrockApiKey={bedrockApiKey}
        aiProvider={aiProvider}
        bedrockModel={bedrockModel}
        initialSampleRate={selectedSampleRate}
        initialPlatform={activePlatform}
        onPlatformChange={handleSelectPlatform}
        onMasteringComplete={handleMasteringModalComplete}
      />

      {/* Blueprint Overlay */}
      <SystemBlueprint
        isOpen={isBlueprintOpen}
        onClose={() => setIsBlueprintOpen(false)}
      />

      {/* API Key Modal */}
      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
        geminiApiKey={geminiApiKey}
        bedrockApiKey={bedrockApiKey}
        aiProvider={aiProvider}
        bedrockModel={bedrockModel}
        onSaveKeys={({ gemini, bedrock, provider, bedrockModel: bModel }) => {
          localStorage.setItem("gemini_api_key", gemini);
          localStorage.setItem("bedrock_api_key", bedrock);
          localStorage.setItem("active_ai_provider", provider);
          localStorage.setItem("bedrock_model", bModel);
          setGeminiApiKey(gemini);
          setBedrockApiKey(bedrock);
          setAiProvider(provider);
          setBedrockModel(bModel);
        }}
      />
    </div>
  );
}
