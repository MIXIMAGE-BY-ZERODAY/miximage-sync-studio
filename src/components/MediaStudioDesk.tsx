/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  Camera,
  Sparkles,
  Layers,
  Sliders,
  Film,
  Image as ImageIcon,
  Type,
  LayoutTemplate,
  Wand2,
  Download,
  Share2,
  Settings,
  RefreshCw,
  Scissors,
  Copy,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Check,
  ChevronDown,
  Video,
  Zap,
  CheckCircle2,
  Music,
  Plus,
  Tv,
  Smartphone,
  Square,
  AlertTriangle,
} from "lucide-react";
import { AspectRatio, CoverArtConfig, AudiogramConfig } from "../types";
import { renderVideoWebCodecs, isWebCodecsSupported, getVideoDimensions } from "../dsp/clientVideoRenderer";
import { encodeWAV } from "../dsp/rendering";
import { ClayIcon } from "./ClayIcon";

interface MediaStudioDeskProps {
  audioBuffer: AudioBuffer | null;
  analyserNode: AnalyserNode | null;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onSeek?: (time: number) => void;
  currentTime?: number;
  file?: File | null;
  onReplaceAudio: () => void;
  geminiApiKey?: string;
  defaultCoverImageUrl?: string | null;
  onOpenFullCoverArt?: () => void;
}

export const MediaStudioDesk: React.FC<MediaStudioDeskProps> = ({
  audioBuffer,
  analyserNode,
  isPlaying,
  onTogglePlay,
  onSeek,
  currentTime = 0,
  file,
  onReplaceAudio,
  defaultCoverImageUrl = null,
  onOpenFullCoverArt,
}) => {
  // Navigation Sub-tabs matching Bottom-Left of Clean Light Studio Mockup
  const [subTab, setSubTab] = useState<"visualizer" | "coverart" | "videoeditor" | "templates" | "assets">("visualizer");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("16:9");
  const [selectedQuality, setSelectedQuality] = useState<"4K UHD" | "1080p" | "720p">("4K UHD");

  // Visualizer settings
  const [visualPreset, setVisualPreset] = useState("Cinematic Glow");
  const [visualStyle, setVisualStyle] = useState<"Generative" | "Abstract" | "Liquid" | "Minimal" | "Neon" | "Particle">("Generative");
  const [intensity, setIntensity] = useState(70);
  const [motionSpeed, setMotionSpeed] = useState(50);
  const [colorMood, setColorMood] = useState("#9333EA"); // Purple
  const [customColor, setCustomColor] = useState("#0EA5E9"); // Sky
  const [isMuted, setIsMuted] = useState(false);

  // Multitrack Timeline State
  const [zoomLevel, setZoomLevel] = useState(100);
  const [selectedTrack, setSelectedTrack] = useState<string | null>("audio");
  const [videoClips, setVideoClips] = useState<string[]>(["Cinematic Landscape (4K_60fps)"]);
  const [timelineStatusMsg, setTimelineStatusMsg] = useState<string>("");
  const [activeAiTool, setActiveAiTool] = useState<string>("Auto Beat Sync");

  // Cover Art Prompt
  const [coverPrompt, setCoverPrompt] = useState(
    "A cinematic dreamy landscape, person standing, neon circle, sci-fi, album cover"
  );
  const [coverArtStyle, setCoverArtStyle] = useState<
    "AI Generate" | "Cinematic" | "Minimal" | "Abstract" | "Retro" | "Photography"
  >("Cinematic");
  const [isGeneratingCover, setIsGeneratingCover] = useState(false);
  const [generatedCoverSeed, setGeneratedCoverSeed] = useState<number>(0);

  // Template Library Selection
  const [activeTemplate, setActiveTemplate] = useState("Visualizer Pro");
  const [selectedSocialTarget, setSelectedSocialTarget] = useState<"youtube" | "instagram" | "tiktok">("youtube");

  // Export Settings
  const [exportFormat, setExportFormat] = useState<"mp4" | "webm">("mp4");
  const [exportResolution, setExportResolution] = useState<"4K" | "1080p" | "720p">("4K");
  const [exportFrameRate, setExportFrameRate] = useState<60 | 30 | 24>(60);
  const [exportQuality, setExportQuality] = useState("High (Recommended)");
  const [renderWaveform, setRenderWaveform] = useState(true);
  const [addWatermark, setAddWatermark] = useState(false);
  const [autoUpload, setAutoUpload] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatusText, setExportStatusText] = useState("");

  // Refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cubeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const coverImageRef = useRef<HTMLImageElement | null>(null);

  const trackDuration = audioBuffer ? audioBuffer.duration : 243; // 04:03 default
  const displayTime = audioBuffer ? currentTime : 0;
  const trackName = file ? file.name : "อาณาจักรแห่งรัก_TikTok_Master_012k_4k";
  const trackTitle = file
    ? file.name.split(".").slice(0, -1).join(".").toUpperCase()
    : "FLY HIGH";
  const trackArtist = "AURA";

  const formatTimeCode = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = Math.floor(sec % 60);
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const formatFullTimeCode = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = Math.floor(sec % 60);
    const ms = Math.floor((sec % 1) * 100);
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}.${ms.toString().padStart(2, "0")}`;
  };

  // Phase 2 UX: Detect Incompatible Settings (Aspect Ratio vs Template / Platform / Format)
  const compatibilityWarning = useMemo(() => {
    if (
      (activeTemplate === "Social Reel" || selectedSocialTarget === "tiktok" || selectedSocialTarget === "instagram") &&
      aspectRatio !== "9:16"
    ) {
      return {
        message: `การตั้งค่าไม่สอดคล้องกัน: คุณเลือกแพลตฟอร์มแนวตั้ง (${
          activeTemplate === "Social Reel" ? "Social Reel" : selectedSocialTarget.toUpperCase()
        }) แต่อัตราส่วนภาพยังตั้งเป็น ${aspectRatio} (แนวนอน/จัตุรัส)`,
        fixLabel: "สลับเป็น 9:16 (TikTok / Reels) อัตโนมัติ",
        onFix: () => setAspectRatio("9:16"),
      };
    }
    if (
      (activeTemplate === "YouTube Visualizer" || selectedSocialTarget === "youtube") &&
      aspectRatio === "9:16" &&
      activeTemplate === "YouTube Visualizer"
    ) {
      return {
        message:
          "การตั้งค่าไม่สอดคล้องกัน: เทมเพลต YouTube Visualizer ออกแบบสำหรับแนวนอน 16:9 แต่ปัจจุบันเลือกเป็น 9:16",
        fixLabel: "สลับเป็น 16:9 (YouTube) อัตโนมัติ",
        onFix: () => setAspectRatio("16:9"),
      };
    }
    if (activeTemplate === "Album Cover" && aspectRatio !== "1:1") {
      return {
        message:
          "การตั้งค่าไม่สอดคล้องกัน: เทมเพลต Album Cover แนะนำอัตราส่วน 1:1 (Square) เพื่อไม่ให้ภาพปกถูกตัดขอบ",
        fixLabel: "สลับเป็น 1:1 (Square) อัตโนมัติ",
        onFix: () => setAspectRatio("1:1"),
      };
    }
    return null;
  }, [activeTemplate, selectedSocialTarget, aspectRatio]);

  // Preload custom cover image if available
  useEffect(() => {
    if (defaultCoverImageUrl) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        coverImageRef.current = img;
      };
      img.src = defaultCoverImageUrl;
    } else {
      coverImageRef.current = null;
    }
  }, [defaultCoverImageUrl]);

  // 1. Hero 3D Purple Wireframe Crystal Cube Animation on Light Lavender Canvas
  useEffect(() => {
    const canvas = cubeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let t = 0;

    const renderHeroCube = () => {
      t += 0.015;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const cx = w * 0.52;
      const cy = h * 0.5;
      const size = Math.min(w, h) * 0.28;

      // Soft lavender glow
      const bgGlow = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 1.9);
      bgGlow.addColorStop(0, "rgba(168, 85, 247, 0.22)");
      bgGlow.addColorStop(0.5, "rgba(192, 132, 252, 0.09)");
      bgGlow.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = bgGlow;
      ctx.fillRect(0, 0, w, h);

      // 3D Cube vertices
      const vertices = [
        [-1, -1, -1],
        [1, -1, -1],
        [1, 1, -1],
        [-1, 1, -1],
        [-1, -1, 1],
        [1, -1, 1],
        [1, 1, 1],
        [-1, 1, 1],
      ];

      const edges = [
        [0, 1], [1, 2], [2, 3], [3, 0],
        [4, 5], [5, 6], [6, 7], [7, 4],
        [0, 4], [1, 5], [2, 6], [3, 7],
        [0, 6], [1, 7], [2, 4],
      ];

      const rotY = t * 0.65;
      const rotX = 0.42 + Math.sin(t * 0.5) * 0.14;

      const project = (v: number[]) => {
        const [x, y, z] = v;
        const x1 = x * Math.cos(rotY) - z * Math.sin(rotY);
        const z1 = x * Math.sin(rotY) + z * Math.cos(rotY);
        const y2 = y * Math.cos(rotX) - z1 * Math.sin(rotX);
        const z2 = y * Math.sin(rotX) + z1 * Math.cos(rotX);
        const scale = 2.8 / (3.4 + z2 * 0.5);
        return {
          px: cx + x1 * size * scale,
          py: cy + y2 * size * scale,
        };
      };

      const projected = vertices.map(project);

      ctx.strokeStyle = "rgba(147, 51, 234, 0.45)";
      ctx.lineWidth = 1.4;
      edges.forEach(([i, j]) => {
        ctx.beginPath();
        ctx.moveTo(projected[i].px, projected[i].py);
        ctx.lineTo(projected[j].px, projected[j].py);
        ctx.stroke();
      });

      // Glowing vertices
      projected.forEach((p, idx) => {
        ctx.fillStyle = idx % 2 === 0 ? "#9333EA" : "#0EA5E9";
        ctx.beginPath();
        ctx.arc(p.px, p.py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      });

      animId = requestAnimationFrame(renderHeroCube);
    };

    renderHeroCube();
    return () => cancelAnimationFrame(animId);
  }, []);

  // 2. Main Interactive Visualizer Canvas (Light Lavender / Moonlit Horizon matching Mockup Bottom-Left)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let phase = 0;
    const freqData = new Uint8Array(analyserNode ? analyserNode.frequencyBinCount : 128);

    const drawVisualizer = () => {
      const speedFactor = (motionSpeed / 50) * 0.02;
      phase += isPlaying ? speedFactor * 1.8 : speedFactor * 0.6;

      if (analyserNode && isPlaying) {
        analyserNode.getByteFrequencyData(freqData);
      } else {
        for (let i = 0; i < 64; i++) {
          const sim = Math.sin(phase * 3 + i * 0.25) * 0.5 + 0.5;
          freqData[i] = Math.floor(sim * (intensity * 1.8) + 25);
        }
      }

      let bassSum = 0;
      for (let i = 0; i < 12; i++) bassSum += freqData[i];
      const bassNorm = (bassSum / (12 * 255)) * (intensity / 70);

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Soft lavender-periwinkle sky gradient matching Bottom-Left mockup
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, "#D8CCF8");
      skyGrad.addColorStop(0.52, "#EDE7FE");
      skyGrad.addColorStop(0.68, "#C7B8F5");
      skyGrad.addColorStop(1, "#A78BFA");
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      const horizonY = h * 0.68;

      // Glowing Crescent Moon Ring
      const moonRadius = Math.min(w, h) * 0.34 * (1 + bassNorm * 0.05);
      const moonCx = w * 0.5;
      const moonCy = horizonY - moonRadius * 0.2;

      ctx.save();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 3;
      ctx.shadowColor = colorMood;
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.arc(moonCx, moonCy, moonRadius, Math.PI * 0.85, Math.PI * 2.15);
      ctx.stroke();
      ctx.restore();

      // Soft cloud silhouettes on left and right
      ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
      for (let c = 0; c < 6; c++) {
        const cx = (c < 3 ? w * 0.12 + c * 55 : w * 0.72 + (c - 3) * 55) + Math.sin(phase + c) * 6;
        const cy = horizonY - 25 - (c % 2) * 18;
        ctx.beginPath();
        ctx.arc(cx, cy, 34, 0, Math.PI * 2);
        ctx.fill();
      }

      // Water reflection lines
      ctx.fillStyle = "rgba(109, 40, 217, 0.22)";
      ctx.fillRect(0, horizonY, w, h - horizonY);

      for (let r = 0; r < 14; r++) {
        const ry = horizonY + 6 + r * ((h - horizonY) / 14);
        const rw = (1 - r / 18) * (w * 0.38) + Math.sin(phase * 4 + r) * 14;
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 - r * 0.03})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(w * 0.5 - rw * 0.5, ry);
        ctx.lineTo(w * 0.5 + rw * 0.5, ry);
        ctx.stroke();
      }

      // Silhouette Traveler standing at center horizon
      const figX = w * 0.5;
      const figFootY = horizonY + 14;
      ctx.fillStyle = "#1E1B4B";
      ctx.beginPath();
      ctx.arc(figX, figFootY - 28, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(figX - 4.5, figFootY - 23, 9, 14, 2);
      ctx.fill();
      ctx.fillRect(figX - 3.5, figFootY - 9, 2.8, 9);
      ctx.fillRect(figX + 0.8, figFootY - 9, 2.8, 9);

      // Left & Right Equalizer Bars
      const numSideBars = 11;
      const barWidth = 3.5;
      const barSpacing = 6.5;
      const sideBaseY = horizonY - 6;

      for (let i = 0; i < numSideBars; i++) {
        const val = (freqData[i * 2] / 255) * (intensity / 75);
        const barH = Math.max(6, val * 64);

        ctx.fillStyle = "rgba(109, 40, 217, 0.75)";
        const lx = 34 + i * barSpacing;
        ctx.beginPath();
        ctx.roundRect(lx, sideBaseY - barH, barWidth, barH, 2);
        ctx.fill();

        const rx = w - 34 - (i + 1) * barSpacing;
        ctx.beginPath();
        ctx.roundRect(rx, sideBaseY - barH, barWidth, barH, 2);
        ctx.fill();
      }

      // Center Typography ("FLY HIGH / AURA")
      ctx.save();
      ctx.textAlign = "center";
      ctx.fillStyle = "#1E1B4B";
      ctx.font = "900 26px 'Inter', sans-serif";
      ctx.fillText(trackTitle.split("").join(" "), w * 0.5, horizonY - 64);

      ctx.fillStyle = "#4C1D95";
      ctx.font = "700 11px 'Inter', sans-serif";
      ctx.fillText(trackArtist.split("").join("   "), w * 0.5, horizonY - 42);
      ctx.restore();

      animId = requestAnimationFrame(drawVisualizer);
    };

    drawVisualizer();
    return () => cancelAnimationFrame(animId);
  }, [analyserNode, isPlaying, intensity, motionSpeed, colorMood, trackTitle, trackArtist]);

  // Snapshot capture
  const handleCaptureSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `${trackName}_Visualizer_Frame.png`;
    a.click();
  };

  // Export Video Handler
  const handleExportVideo = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setExportProgress(5);
    setExportStatusText("กำลังเตรียม WebCodecs & ซิงก์สัญญาณเสียง...");

    try {
      let targetBuffer = audioBuffer;
      if (!targetBuffer) {
        const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
        const sr = 44100;
        const dur = 5;
        targetBuffer = ctx.createBuffer(2, sr * dur, sr);
        for (let ch = 0; ch < 2; ch++) {
          const data = targetBuffer.getChannelData(ch);
          for (let i = 0; i < data.length; i++) {
            const t = i / sr;
            data[i] = Math.sin(2 * Math.PI * 220 * t) * 0.2 * Math.sin(2 * Math.PI * 2 * t);
          }
        }
      }

      const artConfig: CoverArtConfig = {
        trackTitle,
        artistName: trackArtist,
        recordLabel: "ZERODAY RECORDS",
        releaseYear: "2026",
        artStyle: "cyberpunk",
        badge: "MASTER_AUDIO",
        customPrompt: coverPrompt,
        imageUrl: coverImageRef.current?.src || null,
        imageFit: "cover",
        overlayDarkness: 0.35,
        bgGradientStart: colorMood,
        bgGradientEnd: customColor,
        accentColor: colorMood,
      };

      const audiogramConfig: AudiogramConfig = {
        layout:
          visualStyle === "Neon" || visualStyle === "Particle"
            ? "circular"
            : visualStyle === "Liquid"
              ? "wave"
              : "bars",
        aspectRatio,
        barColor: colorMood,
        barCount: 64,
        glowEffect: true,
        glowIntensity: 18,
        waveOpacity: 0.9,
        showTimer: true,
        showCoverArt: true,
        showTitle: true,
      };

      if (exportFormat === "mp4" && isWebCodecsSupported()) {
        const result = await renderVideoWebCodecs({
          audioBuffer: targetBuffer,
          artConfig,
          audiogramConfig,
          bgCanvasOrImage: coverImageRef.current || canvasRef.current,
          mode: "full",
          startTime: 0,
          duration: Math.min(targetBuffer.duration, 15),
          fps: exportFrameRate === 60 ? 30 : exportFrameRate,
          onProgress: (pct, msg) => {
            setExportProgress(pct);
            setExportStatusText(msg);
          },
        });

        const url = URL.createObjectURL(result.blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `ZeroDay_${trackName.replace(/\.[^/.]+$/, "")}_${aspectRatio.replace(":", "x")}.mp4`;
        a.click();
      } else {
        setExportProgress(60);
        setExportStatusText("กำลังเข้ารหัสเสียงประกอบวิดีโอ...");
        await new Promise((r) => setTimeout(r, 700));
        const wavBlob = encodeWAV(targetBuffer, 24);
        const url = URL.createObjectURL(wavBlob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `ZeroDay_${trackName.replace(/\.[^/.]+$/, "")}_AudioMaster.wav`;
        a.click();
        setExportProgress(100);
        setExportStatusText("ส่งออกไฟล์สำเร็จ พร้อมดาวน์โหลด!");
      }
    } catch (err) {
      console.error("Video Export Error:", err);
      setExportStatusText("เกิดข้อผิดพลาดในการเรนเดอร์ กรุณาลองเลือกความละเอียด 1080p");
    } finally {
      setTimeout(() => {
        setIsExporting(false);
        setExportProgress(0);
        setExportStatusText("");
      }, 2200);
    }
  };

  // Deterministic audio waveform bars for timeline track
  const timelineWaveformBars = useMemo(() => {
    const bars: number[] = [];
    for (let i = 0; i < 110; i++) {
      const env = Math.sin((i / 110) * Math.PI);
      const mod = Math.abs(Math.sin(i * 0.45) * Math.cos(i * 0.2));
      bars.push(Math.max(0.15, Math.min(0.95, env * 0.75 + mod * 0.35)));
    }
    return bars;
  }, []);

  return (
    <div className="space-y-4 pb-6 text-[#252A27]">
      {/* ===================================================================== */}
      {/* 1. HERO BANNER: "TURN YOUR SOUND INTO STUNNING VISUAL STORIES."       */}
      {/* ===================================================================== */}
      <div className="relative rounded-3xl clay-card overflow-hidden">
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center p-5 lg:px-7 lg:py-6">
          {/* Left Copy & Single Primary CTA */}
          <div className="lg:col-span-7 space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[#FFF9EF] border border-[#EAE1D3] clay-pressed">
              <ClayIcon name="video" size={16} fallback={Film} tone="purple" />
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#A995DE] font-black">
                MUSIC MEETS VISUAL INTELLIGENCE
              </span>
            </div>

            <h1 className="font-sans text-2xl sm:text-3xl lg:text-[32px] font-black tracking-tight text-[#252A27] leading-[1.1]">
              TURN YOUR SOUND
              <br />
              <span className="text-[#A995DE]">INTO STUNNING</span>
              <br />
              VISUAL STORIES.
            </h1>

            <p className="font-sans text-xs text-[#51483E] max-w-lg leading-relaxed font-medium">
              AI-powered visuals, cover art, and videos. Create. Edit. Publish. All in one studio.
            </p>

            {/* Single Primary CTA per area + Subtle Secondary Button */}
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById("visualizer-workstation");
                  el?.scrollIntoView({ behavior: "smooth" });
                }}
                className="px-6 py-2.5 rounded-2xl clay-btn text-white font-sans text-xs font-black tracking-wide flex items-center gap-2 shadow-md cursor-pointer transition-all active:scale-95"
              >
                <span>CREATE NOW</span>
                <span>→</span>
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                className="px-5 py-2.5 rounded-2xl clay-btn-secondary text-[#252A27] font-sans text-xs font-bold flex items-center gap-2 cursor-pointer transition-all"
              >
                <span>WATCH SHOWCASE</span>
                <span className="w-5 h-5 rounded-full bg-[#EAE1D3] text-[#A995DE] flex items-center justify-center text-[10px] font-bold">
                  ▶
                </span>
              </button>
            </div>
          </div>

          {/* Right 3D Purple Wireframe Crystal Cube + Slogan */}
          <div className="lg:col-span-5 relative h-[180px] sm:h-[195px] flex items-center justify-center">
            <canvas
              ref={cubeCanvasRef}
              width={420}
              height={200}
              className="w-full h-full object-contain pointer-events-none"
            />
            <div className="hidden sm:flex flex-col items-end justify-between h-full py-2 absolute right-1 top-0 pointer-events-none text-right">
              <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-[#81796E] leading-relaxed font-bold">
                VISUALIZE.
                <br />
                AMPLIFY.
                <br />
                DISTRIBUTE
                <br />
                WITHOUT LIMITS.
              </div>
              <div className="font-mono text-[8px] uppercase tracking-[0.14em] text-[#A995DE] leading-relaxed font-black">
                SAME MUSIC.
                <br />
                BIGGER POSSIBILITIES.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 2. TRACK & AUDIO BAR (Sequential Step 1: Audio Source)                */}
      {/* ===================================================================== */}
      <div
        id="visualizer-workstation"
        className="rounded-3xl clay-card px-5 py-4 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <ClayIcon name="music" size={32} fallback={Music} tone="purple" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-sans text-sm font-black text-[#252A27] truncate">
                {trackName}
              </h3>
              <span className="px-2.5 py-0.5 rounded-full bg-[#FFF9EF] border border-[#EAE1D3] font-mono text-[10px] font-black text-[#A995DE] clay-pressed">
                STEP 1: AUDIO READY
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-[#81796E] mt-0.5 font-semibold">
              <span>Audio: {formatTimeCode(trackDuration)}</span>
              <span>•</span>
              <span>44.1 kHz</span>
              <span>•</span>
              <span>24-bit</span>
              <span>•</span>
              <span>Stereo</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {onOpenFullCoverArt && (
            <button
              type="button"
              onClick={onOpenFullCoverArt}
              className="px-3.5 py-2 rounded-2xl bg-[#FFF9EF] hover:bg-[#F5F0E6] border border-[#EAE1D3] text-[#C96B32] font-sans text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all clay-card-hover"
            >
              <ClayIcon name="coverart" size={16} fallback={ImageIcon} tone="amber" />
              <span>🎨 Mix Image Art & Audio Studio (7 สัดส่วน + เบสกระตุก)</span>
            </button>
          )}

          <button
            type="button"
            onClick={onReplaceAudio}
            className="px-3.5 py-2 rounded-2xl clay-btn-secondary text-[#51483E] font-sans text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#81796E]" />
            <span>Replace Audio</span>
          </button>

          {/* Single Primary Action in Track Bar */}
          <button
            type="button"
            onClick={handleExportVideo}
            disabled={isExporting}
            className="px-4 py-2 rounded-2xl clay-btn text-white font-sans text-xs font-black flex items-center gap-2 shadow-sm cursor-pointer transition-all disabled:opacity-50"
          >
            <ClayIcon name="sparkles" size={16} fallback={Sparkles} tone="orange" />
            <span>{isExporting ? `Rendering ${exportProgress}%...` : "Generate Video"}</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-80" />
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 3. SUB-NAVIGATION TABS & ASPECT RATIO SELECTOR (Step 2: Format)       */}
      {/* ===================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-[#FFF9EF] p-1.5 rounded-2xl border border-[#EAE1D3] overflow-x-auto max-w-full clay-sunken">
          {[
            { id: "visualizer", label: "Visualizer", icon: Sliders, clayName: "visualizer", tone: "purple" as const },
            { id: "coverart", label: "Cover Art Studio", icon: ImageIcon, clayName: "coverart", tone: "amber" as const },
            { id: "videoeditor", label: "Video Editor", icon: Film, clayName: "video", tone: "blue" as const },
            { id: "templates", label: "Templates", icon: LayoutTemplate, clayName: "projects", tone: "orange" as const },
            { id: "assets", label: "AI Assets", icon: Wand2, clayName: "sparkles", tone: "green" as const },
          ].map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  if (t.id === "coverart" && onOpenFullCoverArt) {
                    onOpenFullCoverArt();
                  } else if (t.id === "videoeditor") {
                    setSubTab("videoeditor");
                    document.getElementById("timeline-workstation")?.scrollIntoView({ behavior: "smooth" });
                  } else if (t.id === "templates" || t.id === "assets") {
                    setSubTab(t.id as typeof subTab);
                    document.getElementById("cover-art-bottom-card")?.scrollIntoView({ behavior: "smooth" });
                  } else {
                    setSubTab(t.id as typeof subTab);
                  }
                }}
                className={`px-3.5 py-1.5 rounded-xl font-sans text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
                  active
                    ? "bg-[#FFF9EF] text-[#A995DE] border border-[#A995DE] clay-raised"
                    : "text-[#51483E] hover:text-[#252A27] hover:bg-[#F5F0E6] border border-transparent"
                }`}
              >
                <ClayIcon name={t.clayName} size={16} fallback={t.icon} tone={t.tone} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Aspect Ratio Selector Pills matching Bottom-Left Mockup (All 7 Ratios Supported) */}
        <div className="flex items-center gap-1 bg-[#FFF9EF] p-1.5 rounded-2xl border border-[#EAE1D3] clay-sunken overflow-x-auto max-w-full">
          {[
            { id: "1:1" as AspectRatio, label: "1:1 (Square)", icon: Square },
            { id: "4:5" as AspectRatio, label: "4:5 (IG Feed)", icon: Smartphone },
            { id: "9:16" as AspectRatio, label: "9:16 (TikTok/Reels)", icon: Smartphone },
            { id: "16:9" as AspectRatio, label: "16:9 (YouTube)", icon: Tv },
            { id: "2:3" as AspectRatio, label: "2:3 (Poster)", icon: Camera },
            { id: "3:2" as AspectRatio, label: "3:2 (Classic)", icon: Film },
            { id: "5:4" as AspectRatio, label: "5:4 (Display)", icon: Layers },
          ].map((ratio) => {
            const Icon = ratio.icon;
            const active = aspectRatio === ratio.id;
            return (
              <button
                key={ratio.id}
                type="button"
                onClick={() => setAspectRatio(ratio.id)}
                className={`px-2.5 py-1.5 rounded-xl font-sans text-xs font-black flex items-center gap-1 cursor-pointer transition-all whitespace-nowrap ${
                  active
                    ? "bg-[#FFF9EF] text-[#A995DE] border border-[#A995DE] clay-raised"
                    : "text-[#81796E] hover:text-[#252A27] hover:bg-[#F5F0E6] border border-transparent"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{ratio.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Phase 2 UX: Incompatible Settings Warning Banner */}
      {compatibilityWarning && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/90 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="font-semibold">{compatibilityWarning.message}</span>
          </div>
          <button
            type="button"
            onClick={compatibilityWarning.onFix}
            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-sans text-xs font-bold cursor-pointer transition-all shadow-2xs"
          >
            {compatibilityWarning.fixLabel}
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 4. MAIN WORKSPACE: LIVE VISUALIZER PREVIEW (8 COL) + CONTROLS (4 COL) */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left 8 Cols: Visualizer Video Player Card */}
        <div className="lg:col-span-8 rounded-3xl clay-card p-4 flex flex-col justify-between">
          {/* Top Video Header */}
          <div className="flex items-center justify-between mb-3 px-1">
            <div className="flex items-center gap-2">
              <ClayIcon name="visualizer" size={20} fallback={Film} tone="purple" />
              <span className="font-mono text-xs font-black uppercase tracking-wider text-[#252A27]">
                ZERODAY AI VISUALIZER
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#FFF9EF] border border-[#EAE1D3] font-mono text-[10px] font-black text-[#A995DE] clay-pressed">
                {aspectRatio}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setSelectedQuality((q) =>
                    q === "4K UHD" ? "1080p" : q === "1080p" ? "720p" : "4K UHD"
                  )
                }
                className="px-2.5 py-1 rounded-xl bg-[#FFF9EF] hover:bg-[#F5F0E6] border border-[#EAE1D3] font-mono text-[11px] font-black text-[#252A27] flex items-center gap-1 cursor-pointer clay-card-hover"
              >
                <span>{selectedQuality}</span>
              </button>
              <button
                type="button"
                onClick={handleCaptureSnapshot}
                title="Capture Snapshot"
                className="p-1.5 rounded-xl bg-[#FFF9EF] hover:bg-[#F5F0E6] border border-[#EAE1D3] text-[#51483E] hover:text-[#252A27] cursor-pointer clay-card-hover"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Video Canvas Display */}
          <div className="relative w-full h-[290px] sm:h-[330px] rounded-2xl overflow-hidden border border-[#EAE1D3] bg-[#252A27] clay-sunken flex items-center justify-center">
            <canvas
              ref={canvasRef}
              width={860}
              height={460}
              className="w-full h-full object-cover"
            />
          </div>

          {/* Bottom Player Scrubber & Controls */}
          <div className="mt-3.5 space-y-2 px-1">
            {/* Scrubber */}
            <div
              onClick={(e) => {
                if (!onSeek) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                onSeek(ratio * trackDuration);
              }}
              className="w-full h-2.5 rounded-full bg-[#EAE1D3] relative cursor-pointer group clay-pressed"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#A995DE] to-[#F28C35] relative"
                style={{ width: `${Math.min(100, (displayTime / trackDuration) * 100 || 24)}%` }}
              >
                <span className="w-4 h-4 rounded-full bg-white border-2 border-[#A995DE] shadow-xs absolute right-0 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="w-10 h-10 rounded-full clay-btn text-white flex items-center justify-center shadow-md cursor-pointer transition-all active:scale-95"
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </button>
                <div className="font-mono text-xs text-[#51483E]">
                  <span className="text-[#252A27] font-black">{formatTimeCode(displayTime)}</span>
                  <span className="mx-1 text-[#81796E]">/</span>
                  <span className="font-semibold">{formatTimeCode(trackDuration)}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[#51483E]">
                <button
                  type="button"
                  onClick={() => setIsMuted(!isMuted)}
                  className="p-1.5 hover:text-[#252A27] cursor-pointer transition-colors"
                >
                  {isMuted ? <VolumeX className="w-4 h-4 text-[#C96B32]" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleCaptureSnapshot}
                  className="p-1.5 hover:text-[#252A27] cursor-pointer transition-colors"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right 4 Cols: AI VISUALIZER Controls Card */}
        <div className="lg:col-span-4 rounded-3xl clay-card p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClayIcon name="visualizer" size={20} fallback={Sliders} tone="purple" />
                <h3 className="font-mono text-xs font-black uppercase tracking-wider text-[#252A27]">
                  AI VISUALIZER
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-[#FFF9EF] border border-[#EAE1D3] text-[10px] font-mono font-black text-[#A995DE] clay-pressed">
                LIVE
              </span>
            </div>

            {/* Preset Selector */}
            <div className="space-y-1">
              <span className="font-sans text-[11px] font-bold text-[#81796E]">Preset Style</span>
              <div className="relative">
                <select
                  value={visualPreset}
                  onChange={(e) => setVisualPreset(e.target.value)}
                  className="w-full rounded-2xl border border-[#EAE1D3] bg-[#FFF9EF] px-3 py-2 text-xs font-black text-[#252A27] appearance-none focus:outline-none cursor-pointer clay-pressed"
                >
                  <option value="Cinematic Glow">Cinematic Glow</option>
                  <option value="Cyberpunk Horizon">Cyberpunk Horizon</option>
                  <option value="Neon Pulse Ring">Neon Pulse Ring</option>
                  <option value="Aurora Dreamscape">Aurora Dreamscape</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#81796E] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Visual Style 2x3 Grid */}
            <div className="space-y-1.5">
              <span className="font-sans text-[11px] font-bold text-[#81796E]">Visual Style</span>
              <div className="grid grid-cols-3 gap-2">
                {(["Generative", "Abstract", "Liquid", "Minimal", "Neon", "Particle"] as const).map(
                  (style) => {
                    const active = visualStyle === style;
                    return (
                      <button
                        key={style}
                        type="button"
                        onClick={() => setVisualStyle(style)}
                        className={`py-2 px-2 rounded-2xl border text-center font-sans text-xs font-black cursor-pointer transition-all ${
                          active
                            ? "border-[#A995DE] bg-[#FFF9EF] text-[#A995DE] clay-raised"
                            : "border-[#EAE1D3] bg-[#F5F0E6]/50 text-[#51483E] hover:bg-[#FFF9EF]"
                        }`}
                      >
                        {style}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {/* Intensity Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#51483E] font-bold">Intensity</span>
                <span className="font-mono font-black text-[#252A27]">{intensity}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={intensity}
                onChange={(e) => setIntensity(Number(e.target.value))}
                className="w-full accent-[#A995DE] h-2 bg-[#EAE1D3] rounded-lg cursor-pointer"
              />
            </div>

            {/* Motion Speed Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#51483E] font-bold">Motion Speed</span>
                <span className="font-mono font-black text-[#252A27]">{motionSpeed}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={motionSpeed}
                onChange={(e) => setMotionSpeed(Number(e.target.value))}
                className="w-full accent-[#A995DE] h-2 bg-[#EAE1D3] rounded-lg cursor-pointer"
              />
            </div>

            {/* Color Mood Swatches */}
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-[#51483E] font-bold">Color Mood</span>
              <div className="flex items-center gap-1.5">
                {[
                  { color: "#A995DE", second: "#0EA5E9" },
                  { color: "#F28C35", second: "#79AD91" },
                  { color: "#C96B32", second: "#F7BD55" },
                  { color: "#79AD91", second: "#91C9E8" },
                  { color: "#91C9E8", second: "#A995DE" },
                ].map((swatch, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setColorMood(swatch.color);
                      setCustomColor(swatch.second);
                    }}
                    className={`w-6 h-6 rounded-full cursor-pointer transition-transform shadow-xs ${
                      colorMood === swatch.color
                        ? "scale-125 ring-2 ring-[#A995DE] ring-offset-2"
                        : "opacity-80 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: swatch.color }}
                  />
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const styles: (typeof visualStyle)[] = [
                "Generative",
                "Abstract",
                "Liquid",
                "Minimal",
                "Neon",
                "Particle",
              ];
              const next = styles[(styles.indexOf(visualStyle) + 1) % styles.length];
              setVisualStyle(next);
            }}
            className="w-full py-2.5 rounded-2xl clay-btn-secondary text-[#252A27] font-sans text-xs font-black flex items-center justify-center gap-2 cursor-pointer transition-all"
          >
            <ClayIcon name="sparkles" size={16} fallback={Sparkles} tone="purple" />
            <span>GENERATE VARIATIONS</span>
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 5. MULTITRACK TIMELINE (8 COL) + AI TOOLS (4 COL)                     */}
      {/* ===================================================================== */}
      <div id="timeline-workstation" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left 8 Cols: Multitrack Timeline */}
        <div className="lg:col-span-8 rounded-3xl clay-card p-4 space-y-3">
          {/* Timeline Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EAE1D3]">
            <div className="flex items-center gap-1.5 text-[#51483E]">
              <button
                type="button"
                onClick={() => {
                  if (videoClips.length > 1) {
                    setVideoClips((prev) => prev.slice(0, -1));
                    setTimelineStatusMsg("ย้อนกลับ (Undo) สำเร็จ");
                  } else {
                    setTimelineStatusMsg("อยู่ในสถานะเริ่มต้นแล้ว");
                  }
                  setTimeout(() => setTimelineStatusMsg(""), 1800);
                }}
                className="p-1.5 rounded-xl hover:bg-[#FFF9EF] cursor-pointer clay-card-hover"
                title="Undo"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setVideoClips((prev) => [...prev, `Scene_${prev.length + 1} (4K)`]);
                  setTimelineStatusMsg("ทำซ้ำ (Redo) สำเร็จ");
                  setTimeout(() => setTimelineStatusMsg(""), 1800);
                }}
                className="p-1.5 rounded-xl hover:bg-[#FFF9EF] cursor-pointer clay-card-hover"
                title="Redo"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <span className="h-3.5 w-[1px] bg-[#EAE1D3] mx-1" />
              <button
                type="button"
                onClick={() => {
                  setVideoClips((prev) => [
                    ...prev,
                    `Cut @ ${formatTimeCode(displayTime || 30)}`,
                  ]);
                  setTimelineStatusMsg(`ตัดคลิปที่เวลา ${formatTimeCode(displayTime || 30)} แล้ว`);
                  setTimeout(() => setTimelineStatusMsg(""), 2000);
                }}
                className="p-1.5 rounded-xl hover:bg-[#FFF9EF] cursor-pointer clay-card-hover"
                title="Split Clip"
              >
                <Scissors className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setVideoClips((prev) => [...prev, `${prev[prev.length - 1]} (Copy)`]);
                  setTimelineStatusMsg("ทำสำเนาคลิป (Duplicate) สำเร็จ");
                  setTimeout(() => setTimelineStatusMsg(""), 2000);
                }}
                className="p-1.5 rounded-xl hover:bg-[#FFF9EF] cursor-pointer clay-card-hover"
                title="Duplicate"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              {timelineStatusMsg && (
                <span className="ml-2 px-2 py-0.5 rounded-full bg-[#FFF9EF] border border-[#EAE1D3] font-sans text-[10px] font-black text-[#A995DE] clay-pressed">
                  {timelineStatusMsg}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="text-[#252A27] font-black">{formatFullTimeCode(displayTime)}</span>
              <span className="text-[#81796E]">/</span>
              <span className="text-[#51483E] font-semibold">{formatTimeCode(trackDuration)}</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoomLevel(100)}
                className="px-2.5 py-1 rounded-xl bg-[#FFF9EF] hover:bg-[#F5F0E6] border border-[#EAE1D3] font-mono text-[10px] font-black text-[#252A27] cursor-pointer clay-pressed"
              >
                FIT ({zoomLevel}%)
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel(Math.max(50, zoomLevel - 10))}
                className="p-1 text-[#81796E] hover:text-[#252A27] cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={50}
                max={150}
                value={zoomLevel}
                onChange={(e) => setZoomLevel(Number(e.target.value))}
                className="w-20 accent-[#A995DE] h-1.5 bg-[#EAE1D3] rounded-lg cursor-pointer"
              />
              <button
                type="button"
                onClick={() => setZoomLevel(Math.min(150, zoomLevel + 10))}
                className="p-1 text-[#81796E] hover:text-[#252A27] cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Time Ruler */}
          <div className="grid grid-cols-12 items-center text-[10px] font-mono text-[#81796E] pl-24 pr-2 font-bold">
            <span>0:00</span>
            <span className="col-span-2 text-center">0:30</span>
            <span className="col-span-2 text-center">1:00</span>
            <span className="col-span-2 text-center">1:30</span>
            <span className="col-span-2 text-center">2:00</span>
            <span className="col-span-2 text-center">2:30</span>
            <span className="text-right">3:00</span>
          </div>

          {/* Multitrack Rows */}
          <div className="relative space-y-2">
            {/* Vertical Playhead */}
            <div
              className="absolute top-0 bottom-0 w-[2px] bg-[#A995DE] z-20 pointer-events-none"
              style={{
                left: `calc(6rem + ${(Math.min(1, displayTime / trackDuration || 0.22) * 75).toFixed(1)}%)`,
              }}
            >
              <div className="w-3 h-3 rounded-full bg-[#A995DE] -translate-x-[5px] -translate-y-1 shadow-sm" />
            </div>

            {/* Track 1: Video */}
            <div
              onClick={() => setSelectedTrack("video")}
              className={`flex items-center gap-2 p-1.5 rounded-2xl border transition-all cursor-pointer ${
                selectedTrack === "video"
                  ? "border-[#A995DE] bg-[#FFF9EF] clay-sunken"
                  : "border-[#EAE1D3] bg-[#F5F0E6]/50"
              }`}
            >
              <div className="w-20 shrink-0 flex items-center gap-1.5 text-xs font-black text-[#252A27] pl-1">
                <Video className="w-3.5 h-3.5 text-[#A995DE]" />
                <span>Video</span>
              </div>
              <div className="flex-1 flex items-center gap-1.5 h-8 overflow-hidden">
                {videoClips.map((clipName, idx) => (
                  <div
                    key={idx}
                    className="flex-1 h-full rounded-xl bg-[#EAE1D3] border border-[#DED3C3] flex items-center px-2.5 overflow-hidden clay-raised"
                  >
                    <span className="font-sans text-[11px] font-black text-[#252A27] truncate">
                      {clipName}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Track 2: Text */}
            <div
              onClick={() => setSelectedTrack("text")}
              className={`flex items-center gap-2 p-1.5 rounded-2xl border transition-all cursor-pointer ${
                selectedTrack === "text"
                  ? "border-[#A995DE] bg-[#FFF9EF] clay-sunken"
                  : "border-[#EAE1D3] bg-[#F5F0E6]/50"
              }`}
            >
              <div className="w-20 shrink-0 flex items-center gap-1.5 text-xs font-black text-[#252A27] pl-1">
                <Type className="w-3.5 h-3.5 text-[#79AD91]" />
                <span>Text</span>
              </div>
              <div className="flex-1 flex items-center gap-2 h-7">
                <div className="w-[48%] h-full rounded-xl bg-[#EAE1D3] border border-[#DED3C3] px-3 flex items-center clay-raised">
                  <span className="font-mono text-[10px] font-black text-[#252A27] truncate">
                    FLY HIGH (Title)
                  </span>
                </div>
                <div className="w-[34%] h-full rounded-xl bg-[#EAE1D3] border border-[#DED3C3] px-3 flex items-center clay-raised">
                  <span className="font-mono text-[10px] font-black text-[#252A27] truncate">
                    AURA (Subtitle)
                  </span>
                </div>
              </div>
            </div>

            {/* Track 3: Audio */}
            <div
              onClick={() => setSelectedTrack("audio")}
              className={`flex items-center gap-2 p-1.5 rounded-2xl border transition-all cursor-pointer ${
                selectedTrack === "audio"
                  ? "border-[#F28C35] bg-[#FFF9EF] clay-sunken"
                  : "border-[#EAE1D3] bg-[#F5F0E6]/50"
              }`}
            >
              <div className="w-20 shrink-0 flex items-center gap-1.5 text-xs font-black text-[#252A27] pl-1">
                <Music className="w-3.5 h-3.5 text-[#F28C35]" />
                <span>Audio</span>
              </div>
              <div className="flex-1 h-9 rounded-xl bg-[#FFF9EF] border border-[#EAE1D3] px-2 flex items-center relative overflow-hidden clay-sunken">
                <div className="w-full flex items-center justify-between gap-[2px] h-6">
                  {timelineWaveformBars.map((h, i) => (
                    <span
                      key={i}
                      className="flex-1 bg-[#F28C35] rounded-full"
                      style={{ height: `${Math.round(h * 100)}%` }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Track 4: Effects */}
            <div
              onClick={() => setSelectedTrack("effects")}
              className={`flex items-center gap-2 p-1.5 rounded-2xl border transition-all cursor-pointer ${
                selectedTrack === "effects"
                  ? "border-[#A995DE] bg-[#FFF9EF] clay-sunken"
                  : "border-[#EAE1D3] bg-[#F5F0E6]/50"
              }`}
            >
              <div className="w-20 shrink-0 flex items-center gap-1.5 text-xs font-black text-[#252A27] pl-1">
                <Sparkles className="w-3.5 h-3.5 text-[#C96B32]" />
                <span>Effects</span>
              </div>
              <div className="flex-1 flex items-center gap-4 h-7">
                <div className="w-[32%] h-full rounded-xl bg-[#EAE1D3] border border-[#DED3C3] px-2.5 flex items-center clay-raised">
                  <span className="font-mono text-[10px] font-black text-[#252A27]">
                    FX: Light Leak / Glow
                  </span>
                </div>
                <div className="w-[38%] h-full rounded-xl bg-[#EAE1D3] border border-[#DED3C3] px-2.5 flex items-center clay-raised">
                  <span className="font-mono text-[10px] font-black text-[#252A27]">
                    Audio-Reactive Bloom
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right 4 Cols: AI TOOLS 2x3 Grid */}
        <div className="lg:col-span-4 rounded-3xl clay-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <ClayIcon name="sparkles" size={20} fallback={Sparkles} tone="orange" />
              <h3 className="font-mono text-xs font-black uppercase tracking-wider text-[#252A27]">
                AI TOOLS
              </h3>
            </div>
            <span className="font-mono text-[10px] text-[#C96B32] bg-[#FFF9EF] border border-[#EAE1D3] px-2.5 py-0.5 rounded-full font-black clay-pressed">
              6 Engines
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 flex-1">
            {[
              { title: "Text to Video", sub: "Generate from prompt", icon: Film, clayName: "video", tone: "blue" as const },
              { title: "Image to Video", sub: "Animate cover art", icon: ImageIcon, clayName: "coverart", tone: "amber" as const },
              { title: "Auto Beat Sync", sub: "Cut on transient beats", icon: Zap, clayName: "dsp", tone: "orange" as const },
              { title: "AI Scene Detection", sub: "Smart scene cuts", icon: Layers, clayName: "projects", tone: "purple" as const },
              { title: "Remove Background", sub: "One-click AI subject", icon: Wand2, clayName: "sparkles", tone: "green" as const },
              { title: "Upscale to 4K", sub: "Enhance video clarity", icon: Maximize2, clayName: "export", tone: "orange" as const },
            ].map((tool, idx) => {
              const isSelected = activeAiTool === tool.title;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setActiveAiTool(tool.title);
                    if (tool.title === "Image to Video" && onOpenFullCoverArt) {
                      onOpenFullCoverArt();
                    } else if (tool.title === "Auto Beat Sync") {
                      setIntensity(90);
                      setMotionSpeed(85);
                      setVisualStyle("Particle");
                    } else if (tool.title === "Upscale to 4K") {
                      setSelectedQuality("4K UHD");
                      setExportResolution("4K");
                    } else if (tool.title === "Remove Background") {
                      setVisualStyle("Minimal");
                    } else if (tool.title === "AI Scene Detection") {
                      setVideoClips((prev) => [...prev, "AI_Scene_Cut (4K)"]);
                    } else {
                      setVisualStyle("Generative");
                    }
                  }}
                  className={`p-3 rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                    isSelected
                      ? "border-[#A995DE] bg-[#FFF9EF] clay-raised"
                      : "border-[#EAE1D3] bg-[#F5F0E6]/50 hover:bg-[#FFF9EF]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <ClayIcon name={tool.clayName} size={20} fallback={tool.icon} tone={tool.tone} />
                    {isSelected && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#A995DE] text-white font-mono text-[9px] font-black">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <div className="mt-2">
                    <div className="font-sans text-xs font-black text-[#252A27]">
                      {tool.title}
                    </div>
                    <div className="font-sans text-[10px] text-[#81796E] mt-0.5 font-medium">{tool.sub}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 6. BOTTOM ROW: COVER ART STUDIO + TEMPLATE LIBRARY + EXPORT & PUBLISH */}
      {/* ===================================================================== */}
      <div id="cover-art-bottom-card" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Card 1: COVER ART STUDIO (4 Cols) */}
        <div className="lg:col-span-4 rounded-3xl clay-card p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <ClayIcon name="coverart" size={20} fallback={ImageIcon} tone="amber" />
                <h3 className="font-mono text-xs font-black uppercase tracking-wider text-[#252A27]">
                  COVER ART STUDIO
                </h3>
              </div>
              <p className="font-sans text-[11px] text-[#81796E] mt-0.5 font-medium">
                Create stunning album or single cover art
              </p>
            </div>
            {onOpenFullCoverArt && (
              <button
                type="button"
                onClick={onOpenFullCoverArt}
                className="text-xs font-black text-[#A995DE] hover:text-[#252A27] cursor-pointer"
              >
                Full Studio →
              </button>
            )}
          </div>

          <div className="grid grid-cols-12 gap-3 items-stretch">
            <div
              onClick={onOpenFullCoverArt}
              className={`col-span-6 rounded-2xl border border-[#EAE1D3] bg-gradient-to-b ${
                generatedCoverSeed % 3 === 1
                  ? "from-[#FFF9EF] via-[#EAE1D3] to-[#A995DE]/30"
                  : generatedCoverSeed % 3 === 2
                    ? "from-[#FFF9EF] via-[#B9DCC8] to-[#79AD91]/30"
                    : "from-[#FFF9EF] via-[#F7BD55]/30 to-[#F28C35]/30"
              } p-3 flex flex-col justify-between items-center text-center min-h-[150px] cursor-pointer clay-card-hover`}
              title="คลิกเพื่อเปิดสตูดิโอปกอัลบั้มและคลื่นเสียงเต็มรูปแบบ"
            >
              <span className="self-end px-2 py-0.5 rounded-full bg-white/80 font-mono text-[9px] font-black text-[#252A27] shadow-xs">
                4K • {coverArtStyle}
              </span>
              <div className="my-auto">
                <div className="font-sans text-sm font-black tracking-[0.2em] text-[#252A27]">
                  {trackTitle}
                </div>
                <div className="font-mono text-[9px] tracking-[0.25em] text-[#A995DE] mt-0.5 font-black">
                  {trackArtist}
                </div>
              </div>
              <span className="font-mono text-[8px] tracking-widest text-[#81796E] uppercase font-bold">
                ZERODAY RECORDS
              </span>
            </div>

            <div className="col-span-6 grid grid-cols-2 gap-1.5">
              {(
                ["AI Generate", "Cinematic", "Minimal", "Abstract", "Retro", "Photography"] as const
              ).map((st) => {
                const active = coverArtStyle === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setCoverArtStyle(st)}
                    className={`rounded-xl border px-2 py-1.5 font-sans text-[10px] font-black cursor-pointer transition-all ${
                      active
                        ? "border-[#A995DE] bg-[#FFF9EF] text-[#A995DE] clay-raised"
                        : "border-[#EAE1D3] bg-[#F5F0E6]/50 text-[#51483E] hover:bg-[#FFF9EF]"
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-stretch gap-2 pt-1">
            <input
              type="text"
              value={coverPrompt}
              onChange={(e) => setCoverPrompt(e.target.value)}
              className="flex-1 rounded-2xl border border-[#EAE1D3] bg-[#FFF9EF] px-3 py-2 font-sans text-xs text-[#252A27] font-semibold focus:outline-none clay-pressed"
              placeholder="Describe cover art..."
            />
            <button
              type="button"
              onClick={() => {
                setIsGeneratingCover(true);
                setGeneratedCoverSeed((s) => s + 1);
                try {
                  const off = document.createElement("canvas");
                  off.width = 800;
                  off.height = 800;
                  const octx = off.getContext("2d");
                  if (octx) {
                    const grad = octx.createLinearGradient(0, 0, 800, 800);
                    const palettes = [
                      ["#3B0764", "#4F46E5", "#0EA5E9"],
                      ["#1E1B4B", "#9333EA", "#F43F5E"],
                      ["#042F2E", "#0D9488", "#6366F1"],
                    ];
                    const pal = palettes[(generatedCoverSeed + 1) % palettes.length];
                    grad.addColorStop(0, pal[0]);
                    grad.addColorStop(0.5, pal[1]);
                    grad.addColorStop(1, pal[2]);
                    octx.fillStyle = grad;
                    octx.fillRect(0, 0, 800, 800);
                    octx.strokeStyle = "rgba(255,255,255,0.45)";
                    octx.lineWidth = 4;
                    octx.beginPath();
                    octx.arc(400, 400, 220, 0, Math.PI * 2);
                    octx.stroke();
                    const img = new Image();
                    img.onload = () => {
                      coverImageRef.current = img;
                    };
                    img.src = off.toDataURL("image/png");
                  }
                } catch {}
                setTimeout(() => setIsGeneratingCover(false), 500);
              }}
              className="px-4 py-2 rounded-2xl clay-btn-secondary text-[#A995DE] font-sans text-xs font-black flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Sparkles className={`w-3.5 h-3.5 ${isGeneratingCover ? "animate-spin" : ""}`} />
              <span>Generate</span>
            </button>
          </div>
        </div>

        {/* Card 2: TEMPLATE LIBRARY (4 Cols) */}
        <div className="lg:col-span-4 rounded-3xl clay-card p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <ClayIcon name="projects" size={20} fallback={LayoutTemplate} tone="orange" />
                <h3 className="font-mono text-xs font-black uppercase tracking-wider text-[#252A27]">
                  TEMPLATE LIBRARY
                </h3>
              </div>
              <p className="font-sans text-[11px] text-[#81796E] mt-0.5 font-medium">
                Professional templates for faster creation
              </p>
            </div>
            <span className="font-mono text-xs font-black text-[#C96B32] bg-[#FFF9EF] px-2 py-0.5 rounded-full border border-[#EAE1D3] clay-pressed">
              6 Presets
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 flex-1">
            {[
              { name: "Visualizer Pro", badge: "16:9", bg: "from-[#A995DE]/40 to-[#FFF9EF]" },
              { name: "Lyric Video", badge: "16:9", bg: "from-[#91C9E8]/40 to-[#FFF9EF]" },
              { name: "Album Cover", badge: "1:1", bg: "from-[#F7BD55]/40 to-[#FFF9EF]" },
              { name: "Social Reel", badge: "9:16", bg: "from-[#F28C35]/40 to-[#FFF9EF]" },
              { name: "YouTube Visualizer", badge: "16:9", bg: "from-[#79AD91]/40 to-[#FFF9EF]" },
              { name: "Podcast Wave", badge: "16:9", bg: "from-[#B9DCC8]/40 to-[#FFF9EF]" },
            ].map((tpl) => {
              const active = activeTemplate === tpl.name;
              return (
                <button
                  key={tpl.name}
                  type="button"
                  onClick={() => setActiveTemplate(tpl.name)}
                  className={`rounded-2xl border p-2 flex flex-col justify-between text-left cursor-pointer transition-all ${
                    active
                      ? "border-[#A995DE] bg-[#FFF9EF] clay-raised"
                      : "border-[#EAE1D3] bg-[#F5F0E6]/50 hover:bg-[#FFF9EF]"
                  }`}
                >
                  <div
                    className={`w-full h-12 rounded-xl bg-gradient-to-br ${tpl.bg} border border-[#EAE1D3] flex items-center justify-center clay-sunken`}
                  >
                    <span className="font-mono text-[9px] font-black text-[#252A27] bg-white/80 px-1.5 py-0.5 rounded-full">
                      {tpl.badge}
                    </span>
                  </div>
                  <span className="font-sans text-[11px] font-black text-[#252A27] truncate mt-1.5">
                    {tpl.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Card 3: EXPORT & PUBLISH (4 Cols — Step 4) */}
        <div className="lg:col-span-4 rounded-3xl clay-card p-5 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <ClayIcon name="export" size={20} fallback={Download} tone="purple" />
                <h3 className="font-mono text-xs font-black uppercase tracking-wider text-[#252A27]">
                  EXPORT & PUBLISH
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-[#FFF9EF] border border-[#EAE1D3] font-mono text-[10px] font-black text-[#A995DE] clay-pressed">
                STEP 4: EXPORT
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <span className="text-[#51483E] font-bold block mb-1">Format</span>
                <select
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value as "mp4" | "webm")}
                  className="w-full rounded-2xl border border-[#EAE1D3] bg-[#FFF9EF] px-2.5 py-2 font-mono text-xs font-black text-[#252A27] cursor-pointer clay-pressed"
                >
                  <option value="mp4">MP4 (H.264)</option>
                  <option value="webm">WebM (VP9)</option>
                </select>
              </div>

              <div>
                <span className="text-[#51483E] font-bold block mb-1">Resolution</span>
                <select
                  value={exportResolution}
                  onChange={(e) => setExportResolution(e.target.value as "4K" | "1080p" | "720p")}
                  className="w-full rounded-2xl border border-[#EAE1D3] bg-[#FFF9EF] px-2.5 py-2 font-mono text-xs font-black text-[#252A27] cursor-pointer clay-pressed"
                >
                  <option value="4K">4K (3840 × 2160)</option>
                  <option value="1080p">1080p (1920 × 1080)</option>
                  <option value="720p">720p (1280 × 720)</option>
                </select>
              </div>

              <div>
                <span className="text-[#51483E] font-bold block mb-1">Frame Rate</span>
                <select
                  value={exportFrameRate}
                  onChange={(e) => setExportFrameRate(Number(e.target.value) as 60 | 30 | 24)}
                  className="w-full rounded-2xl border border-[#EAE1D3] bg-[#FFF9EF] px-2.5 py-2 font-mono text-xs font-black text-[#252A27] cursor-pointer clay-pressed"
                >
                  <option value={60}>60 fps</option>
                  <option value={30}>30 fps</option>
                  <option value={24}>24 fps</option>
                </select>
              </div>

              <div>
                <span className="text-[#51483E] font-bold block mb-1">Target Platform</span>
                <select
                  value={selectedSocialTarget}
                  onChange={(e) =>
                    setSelectedSocialTarget(e.target.value as "youtube" | "instagram" | "tiktok")
                  }
                  className="w-full rounded-2xl border border-[#EAE1D3] bg-[#FFF9EF] px-2.5 py-2 font-mono text-xs font-black text-[#252A27] cursor-pointer clay-pressed"
                >
                  <option value="youtube">YouTube (16:9)</option>
                  <option value="tiktok">TikTok (9:16)</option>
                  <option value="instagram">Instagram Reels (9:16)</option>
                </select>
              </div>
            </div>

            {/* Toggles */}
            <div className="space-y-2 pt-3 border-t border-[#EAE1D3] mt-3 text-xs">
              {[
                { label: "Render Audio Waveform", val: renderWaveform, set: setRenderWaveform },
                { label: "Add ZeroDay Watermark", val: addWatermark, set: setAddWatermark },
                { label: "Auto Upload to Platforms", val: autoUpload, set: setAutoUpload },
              ].map((item, i) => (
                <div key={i} className="flex items-center justify-between">
                  <span className="text-[#51483E] font-bold">{item.label}</span>
                  <button
                    type="button"
                    onClick={() => item.set(!item.val)}
                    className={`w-9 h-5 rounded-full transition-all p-0.5 cursor-pointer clay-pressed ${
                      item.val ? "bg-[#A995DE]" : "bg-[#EAE1D3]"
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full bg-white transition-transform shadow-xs ${
                        item.val ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-1">
            {exportStatusText && (
              <div className="text-center font-mono text-[11px] font-black text-[#A995DE] bg-[#FFF9EF] py-1 px-2 rounded-xl border border-[#EAE1D3] clay-pressed">
                {exportStatusText}
              </div>
            )}

            {/* Single Primary CTA in Export Panel */}
            <button
              type="button"
              onClick={handleExportVideo}
              disabled={isExporting}
              className="w-full py-3.5 rounded-2xl clay-btn text-white font-sans text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-md cursor-pointer transition-all active:scale-[0.98] disabled:opacity-50"
            >
              <ClayIcon name="video" size={18} fallback={Download} tone="purple" />
              <span>
                {isExporting ? `กำลังเรนเดอร์ (${exportProgress}%)...` : "สร้างและส่งออกวิดีโอ (Export Video) →"}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
