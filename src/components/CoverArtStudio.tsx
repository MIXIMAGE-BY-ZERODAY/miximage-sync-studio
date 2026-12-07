/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useMemo } from "react";
import { 
  CoverArtConfig, 
  AudiogramConfig, 
  BadgeType, 
  AudiogramLayout, 
  AspectRatio,
  ImageFitMode
} from "../types";
import { 
  Image as ImageIcon, 
  Download, 
  Video, 
  UploadCloud, 
  Type, 
  Palette, 
  Layers, 
  Radio, 
  Play, 
  Pause, 
  Check, 
  Scissors, 
  Trash2,
  Maximize2,
  Sliders,
  Sparkles,
  Eye,
  RefreshCw,
  Zap,
  Film
} from "lucide-react";
import { encodeWAV } from "../dsp/rendering";
import { renderVideoWebCodecs, isWebCodecsSupported } from "../dsp/clientVideoRenderer";

interface CoverArtStudioProps {
  audioBuffer: AudioBuffer | null;
  analyserNode: AnalyserNode | null;
  isPlaying: boolean;
  onTogglePlay: () => void;
  defaultTitle?: string;
  defaultArtist?: string;
  defaultGenre?: string;
  defaultCoverImageUrl?: string | null;
  geminiApiKey?: string;
}

export function CoverArtStudio({
  audioBuffer,
  analyserNode,
  isPlaying,
  onTogglePlay,
  defaultTitle = "",
  defaultArtist = "",
  defaultGenre = "Pop / Electronic",
  defaultCoverImageUrl = null,
}: CoverArtStudioProps) {
  // State for Cover Art configuration (empty by default so no text is shown unless user types it)
  const [artConfig, setArtConfig] = useState<CoverArtConfig>({
    trackTitle: "",
    artistName: "",
    recordLabel: "",
    releaseYear: "",
    artStyle: "abstract_soundwave",
    badge: "NONE",
    customPrompt: "",
    imageUrl: defaultCoverImageUrl || null,
    imageFit: "cover",
    overlayDarkness: 0.35,
    bgGradientStart: "#18181B",
    bgGradientEnd: "#09090B",
    accentColor: "#F5D77F"
  });

  useEffect(() => {
    if (defaultCoverImageUrl) {
      setArtConfig((prev) => ({ ...prev, imageUrl: defaultCoverImageUrl }));
    }
  }, [defaultCoverImageUrl]);

  // State for Audiogram / Video configuration
  const [audiogramConfig, setAudiogramConfig] = useState<AudiogramConfig>({
    layout: "bars",
    aspectRatio: "1:1",
    barColor: "#F5D77F",
    timelineColor: "#F5D77F",
    cropHighlightColor: "#F5D77F",
    barCount: 64,
    glowEffect: true,
    glowIntensity: 14,
    waveOpacity: 0.95,
    showTimer: true,
    showCoverArt: true,
    showTitle: true,
    bassShakeEnabled: true,
    bassShakeIntensity: 45,
    bassSmoothness: 50
  });

  const [isRecordingVideo, setIsRecordingVideo] = useState(false);
  const [recordingProgress, setRecordingProgress] = useState(0);
  const [recordingElapsedSeconds, setRecordingElapsedSeconds] = useState(0);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);
  const [isServerRendering, setIsServerRendering] = useState(false);
  const [serverRenderStatus, setServerRenderStatus] = useState<string>("");
  const [isHardwareRendering, setIsHardwareRendering] = useState(false);
  const [hardwareProgress, setHardwareProgress] = useState(0);
  const [hardwareStatus, setHardwareStatus] = useState<string>("");

  // Video Export & Crop Settings
  const [exportFormat, setExportFormat] = useState<"mp4" | "webm">("mp4");
  const [exportFps, setExportFps] = useState<30 | 60>(30); // 30 FPS recommended for full songs
  const [cropPreset, setCropPreset] = useState<15 | 30 | 60 | "full" | "custom">(30);
  const [cropDuration, setCropDuration] = useState<number>(30); // in seconds
  const [cropStartTime, setCropStartTime] = useState<number>(0); // in seconds
  const [isPreviewingCrop, setIsPreviewingCrop] = useState(false);

  // Color picker UI toggle
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [bgKey, setBgKey] = useState<number>(0);
  const recordingElapsedRef = useRef<number>(recordingElapsedSeconds);
  useEffect(() => {
    recordingElapsedRef.current = recordingElapsedSeconds;
  }, [recordingElapsedSeconds]);

  const animationFrameRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const audioPlaybackSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const recordingAudioCtxRef = useRef<AudioContext | null>(null);
  const cropAudioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const cropAudioCtxRef = useRef<AudioContext | null>(null);
  const cropIntervalRef = useRef<number | null>(null);

  // Internal Analyser Node for standalone preview & video recording
  const internalAnalyserRef = useRef<AnalyserNode | null>(null);

  // Peak hold array for Dense Bars mode
  const peakHoldRef = useRef<number[]>([]);

  // Smoothed Bass Envelope Ref for Beat Shake & Pulse
  const smoothedBassRef = useRef<number>(0);

  const totalAudioDuration = audioBuffer ? audioBuffer.duration : 180;

  // Format seconds to MM:SS
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // Calculate actual effective duration based on crop presets
  const effectiveCropDuration = useMemo(() => {
    if (cropPreset === "full") {
      return Math.max(1, totalAudioDuration - cropStartTime);
    }
    return Math.min(cropDuration, Math.max(1, totalAudioDuration - cropStartTime));
  }, [cropPreset, cropDuration, cropStartTime, totalAudioDuration]);

  // Max allowed start time so crop duration doesn't exceed song length
  const maxCropStartTime = useMemo(() => {
    if (cropPreset === "full") return 0;
    return Math.max(0, totalAudioDuration - effectiveCropDuration);
  }, [totalAudioDuration, effectiveCropDuration, cropPreset]);

  // Handle Preset Changes (15s, 30s, 60s, full, custom)
  const handleSelectCropPreset = (preset: 15 | 30 | 60 | "full" | "custom") => {
    setCropPreset(preset);
    if (preset === 15) {
      setCropDuration(15);
      if (cropStartTime + 15 > totalAudioDuration) {
        setCropStartTime(Math.max(0, totalAudioDuration - 15));
      }
    } else if (preset === 30) {
      setCropDuration(30);
      if (cropStartTime + 30 > totalAudioDuration) {
        setCropStartTime(Math.max(0, totalAudioDuration - 30));
      }
    } else if (preset === 60) {
      setCropDuration(60);
      if (cropStartTime + 60 > totalAudioDuration) {
        setCropStartTime(Math.max(0, totalAudioDuration - 60));
      }
    } else if (preset === "full") {
      setCropDuration(Math.floor(totalAudioDuration));
      setCropStartTime(0);
    }
    stopCropPreview();
  };

  // Generate mini waveform overview peaks from AudioBuffer
  const waveformPeaks = useMemo(() => {
    if (!audioBuffer) return Array.from({ length: 70 }, () => 0.3);
    const rawData = audioBuffer.getChannelData(0);
    const samples = 70;
    const blockSize = Math.floor(rawData.length / samples);
    const peaks: number[] = [];
    for (let i = 0; i < samples; i++) {
      let sum = 0;
      for (let j = 0; j < blockSize; j += 10) {
        sum += Math.abs(rawData[i * blockSize + j] || 0);
      }
      const val = (sum / (blockSize / 10)) * 2.5;
      peaks.push(Math.min(1, Math.max(0.08, val)));
    }
    return peaks;
  }, [audioBuffer]);

  // Color Presets for quick selection
  const colorPalette = [
    { name: "Champagne Gold", hex: "#F5D77F", dark: "#18181B" },
    { name: "Cyber Emerald", hex: "#10B981", dark: "#062419" },
    { name: "Electric Cyan", hex: "#06B6D4", dark: "#082531" },
    { name: "Neon Violet", hex: "#A855F7", dark: "#200938" },
    { name: "Sunset Amber", hex: "#F59E0B", dark: "#2A1804" },
    { name: "Crimson Rose", hex: "#F43F5E", dark: "#2B0912" },
    { name: "Pure Platinum", hex: "#FFFFFF", dark: "#18181B" },
    { name: "Obsidian Silver", hex: "#D4D4D8", dark: "#09090B" },
  ];

  // Image Upload Handler (File selection or Drag & Drop)
  const processImageFile = (file: File) => {
    if (file && file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (ev.target?.result) {
          setArtConfig(prev => ({
            ...prev,
            imageUrl: ev.target!.result as string
          }));
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processImageFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processImageFile(file);
  };

  const handleRemoveImage = () => {
    setArtConfig(prev => ({
      ...prev,
      imageUrl: null
    }));
  };

  // Stop active crop preview
  const stopCropPreview = () => {
    if (cropAudioSourceRef.current) {
      try {
        cropAudioSourceRef.current.stop();
        cropAudioSourceRef.current.disconnect();
      } catch (_) {}
      cropAudioSourceRef.current = null;
    }
    if (cropIntervalRef.current) {
      clearInterval(cropIntervalRef.current);
      cropIntervalRef.current = null;
    }
    if (cropAudioCtxRef.current) {
      try { cropAudioCtxRef.current.close(); } catch (_) {}
      cropAudioCtxRef.current = null;
    }
    setIsPreviewingCrop(false);
  };

  // Preview cropped audio slice
  const handleToggleCropPreview = () => {
    if (!audioBuffer) return;
    if (isPreviewingCrop) {
      stopCropPreview();
      return;
    }

    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      cropAudioCtxRef.current = ctx;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      internalAnalyserRef.current = analyser;

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      cropAudioSourceRef.current = source;

      const start = Math.min(cropStartTime, Math.max(0, audioBuffer.duration - 0.5));
      const dur = effectiveCropDuration;

      source.start(0, start, dur);
      setIsPreviewingCrop(true);

      const startTimeStamp = Date.now();
      cropIntervalRef.current = window.setInterval(() => {
        const elapsed = (Date.now() - startTimeStamp) / 1000;
        if (elapsed >= dur) {
          stopCropPreview();
        }
      }, 100);

      source.onended = () => {
        stopCropPreview();
      };
    } catch (err) {
      console.error("Failed to audition cropped clip:", err);
      stopCropPreview();
    }
  };

  // High-Performance Offscreen Background Cache (Eliminates 60 FPS Gaussian blur & scaling stalls)
  useEffect(() => {
    let active = true;
    const { width: w, height: h } = getCanvasDimensions();

    if (!bgCanvasRef.current) {
      bgCanvasRef.current = document.createElement("canvas");
    }
    const offCanvas = bgCanvasRef.current;
    offCanvas.width = w;
    offCanvas.height = h;
    const offCtx = offCanvas.getContext("2d");
    if (!offCtx) return;

    offCtx.clearRect(0, 0, w, h);

    const renderBackground = (img: HTMLImageElement | null) => {
      if (!active) return;
      if (img && img.naturalWidth > 0) {
        const imgW = img.naturalWidth;
        const imgH = img.naturalHeight;

        if (artConfig.imageFit === "cover") {
          const scale = Math.max(w / imgW, h / imgH);
          const dw = imgW * scale;
          const dh = imgH * scale;
          const dx = (w - dw) / 2;
          const dy = (h - dh) / 2;
          offCtx.drawImage(img, dx, dy, dw, dh);
        } else if (artConfig.imageFit === "contain") {
          // Heavy Gaussian blur computed ONCE into offscreen cache instead of 60 FPS!
          offCtx.filter = "blur(18px) brightness(0.4)";
          offCtx.drawImage(img, -20, -20, w + 40, h + 40);
          offCtx.filter = "none";

          const scale = Math.min((w * 0.9) / imgW, (h * 0.9) / imgH);
          const dw = imgW * scale;
          const dh = imgH * scale;
          const dx = (w - dw) / 2;
          const dy = (h - dh) / 2;
          offCtx.drawImage(img, dx, dy, dw, dh);
        } else {
          // Framed artwork card in center
          const grad = offCtx.createLinearGradient(0, 0, w, h);
          grad.addColorStop(0, artConfig.bgGradientStart);
          grad.addColorStop(1, artConfig.bgGradientEnd);
          offCtx.fillStyle = grad;
          offCtx.fillRect(0, 0, w, h);

          const frameSize = Math.min(w, h) * 0.52;
          const fx = (w - frameSize) / 2;
          const fy = h * 0.18;

          offCtx.shadowColor = "rgba(0,0,0,0.7)";
          offCtx.shadowBlur = 24;
          offCtx.drawImage(img, fx, fy, frameSize, frameSize);
          offCtx.shadowBlur = 0;

          offCtx.strokeStyle = artConfig.accentColor;
          offCtx.lineWidth = 2;
          offCtx.strokeRect(fx, fy, frameSize, frameSize);
        }

        const darkness = artConfig.overlayDarkness ?? 0.35;
        const overlayGrad = offCtx.createLinearGradient(0, 0, 0, h);
        overlayGrad.addColorStop(0, `rgba(9, 9, 11, ${darkness * 0.7})`);
        overlayGrad.addColorStop(0.5, `rgba(9, 9, 11, ${darkness * 0.5})`);
        overlayGrad.addColorStop(1, `rgba(9, 9, 11, ${Math.min(0.95, darkness + 0.35)})`);
        offCtx.fillStyle = overlayGrad;
        offCtx.fillRect(0, 0, w, h);
      } else {
        // Procedural Luxury Mesh Background
        const grad = offCtx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, artConfig.bgGradientStart || "#18181B");
        grad.addColorStop(0.6, artConfig.bgGradientEnd || "#09090B");
        grad.addColorStop(1, "#030406");
        offCtx.fillStyle = grad;
        offCtx.fillRect(0, 0, w, h);

        offCtx.strokeStyle = "rgba(245, 215, 127, 0.05)";
        offCtx.lineWidth = 1;
        const gridSize = 40;
        for (let x = 0; x < w; x += gridSize) {
          offCtx.beginPath();
          offCtx.moveTo(x, 0);
          offCtx.lineTo(x, h);
          offCtx.stroke();
        }
        for (let y = 0; y < h; y += gridSize) {
          offCtx.beginPath();
          offCtx.moveTo(0, y);
          offCtx.lineTo(w, y);
          offCtx.stroke();
        }
      }
      setBgKey(Date.now());
    };

    if (artConfig.imageUrl) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => renderBackground(img);
      img.onerror = () => renderBackground(null);
      img.src = artConfig.imageUrl;
    } else {
      renderBackground(null);
    }

    return () => {
      active = false;
    };
  }, [
    artConfig.imageUrl,
    artConfig.imageFit,
    artConfig.overlayDarkness,
    artConfig.bgGradientStart,
    artConfig.bgGradientEnd,
    artConfig.accentColor,
    audiogramConfig.aspectRatio
  ]);

  // Canvas Real-Time Rendering Engine (Hardware-Accelerated 60 FPS Visualizer)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let angle = 0;
    let lastFrameTime = 0;
    let isCancelled = false;
    const frameInterval = 1000 / 60; // 60 FPS Target
    const activeAnalyser = internalAnalyserRef.current || analyserNode;
    const bufferLength = activeAnalyser ? activeAnalyser.frequencyBinCount : 128;
    const dataArray = new Uint8Array(bufferLength);

    const render = (time: number) => {
      if (isCancelled) return;
      animationFrameRef.current = requestAnimationFrame(render);

      // 60 FPS limiter to avoid over-spinning GPU on 120Hz/144Hz displays
      if (time - lastFrameTime < frameInterval - 1) return;
      lastFrameTime = time;

      const w = canvas.width;
      const h = canvas.height;

      // Clear canvas
      ctx.clearRect(0, 0, w, h);

      // 1.5 Calculate Sub-Bass Energy (20 Hz - 140 Hz) for Beat-Reactive Visual Shake & Pulse
      // Pure visual matrix displacement — zero impact on the audio stream!
      const isBassShake = audiogramConfig.bassShakeEnabled ?? true;
      const shakeIntensity = (audiogramConfig.bassShakeIntensity ?? 45) / 100;
      const smoothness = (audiogramConfig.bassSmoothness ?? 50) / 100;

      const b0 = dataArray[0] || 0;
      const b1 = dataArray[1] || 0;
      const b2 = dataArray[2] || 0;
      const b3 = dataArray[3] || 0;
      const rawBass = (b0 * 1.5 + b1 * 1.2 + b2 * 1.0 + b3 * 0.7) / (4.4 * 255);

      const attackRate = 0.85;
      const decayRate = 0.55 + smoothness * 0.40;

      if (rawBass > smoothedBassRef.current) {
        smoothedBassRef.current += (rawBass - smoothedBassRef.current) * attackRate;
      } else {
        smoothedBassRef.current *= decayRate;
      }

      ctx.save();
      if (isBassShake && shakeIntensity > 0) {
        const effectivePulse = Math.min(1.0, smoothedBassRef.current * (1.1 - smoothness * 0.25));
        const zoomScale = 1.0 + (effectivePulse * shakeIntensity * 0.045);
        const shakeX = Math.sin(angle * 42) * (effectivePulse * shakeIntensity * 5.0);
        const shakeY = Math.cos(angle * 32) * (effectivePulse * shakeIntensity * 5.0);

        ctx.translate(w * 0.5 + shakeX, h * 0.5 + shakeY);
        ctx.scale(zoomScale, zoomScale);
        ctx.translate(-w * 0.5, -h * 0.5);
      }

      // 1. Draw Pre-Rendered Cached Background (0.05ms hardware blit)
      if (bgCanvasRef.current) {
        ctx.drawImage(bgCanvasRef.current, 0, 0);
      }

      // Procedural animated aura if no custom photo uploaded
      if (!artConfig.imageUrl) {
        angle += 0.015;
        const cx = w * 0.5 + Math.sin(angle) * (w * 0.15);
        const cy = h * 0.45 + Math.cos(angle * 0.8) * (h * 0.15);
        const radialGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, w * 0.55);
        radialGrad.addColorStop(0, `${artConfig.accentColor}44`);
        radialGrad.addColorStop(0.6, `${artConfig.accentColor}11`);
        radialGrad.addColorStop(1, "transparent");
        ctx.fillStyle = radialGrad;
        ctx.fillRect(0, 0, w, h);
      }

      // 2. Sample Audio Frequency Data if playing or previewing
      const currentActiveAnalyser = internalAnalyserRef.current || analyserNode;
      const isAudioActive = (isPlaying || isPreviewingCrop || isRecordingVideo) && currentActiveAnalyser;

      if (isAudioActive) {
        currentActiveAnalyser.getByteFrequencyData(dataArray);
      } else {
        // Subtle resting idle waveform
        for (let i = 0; i < dataArray.length; i++) {
          dataArray[i] = Math.floor(20 + 18 * Math.sin(i * 0.22 + angle * 2));
        }
      }

      // 3. Render Audiogram Waveform (HIGH-PERFORMANCE BATCHED DRAW CALLS)
      ctx.save();
      const waveColor = audiogramConfig.barColor || "#F5D77F";
      const glowBlur = audiogramConfig.glowEffect ? (audiogramConfig.glowIntensity ?? 14) : 0;
      const waveOpacity = audiogramConfig.waveOpacity ?? 0.95;

      ctx.globalAlpha = waveOpacity;

      if (glowBlur > 0) {
        ctx.shadowColor = waveColor;
        ctx.shadowBlur = glowBlur;
      } else {
        ctx.shadowBlur = 0;
      }

      const normLayout = audiogramConfig.layout;

      // ─────────────────────────────────────────────────────────────
      // STYLE 1: Dynamic Equalizer Bars (Batched Single Path)
      // ─────────────────────────────────────────────────────────────
      if (normLayout === "bars" || normLayout === "wave") {
        const barCount = audiogramConfig.barCount || 64;
        const totalW = w * 0.84;
        const barWidth = totalW / barCount;
        const startX = w * 0.08;
        const baseY = h * 0.68;
        const maxBarHeight = h * 0.24;

        // Reusable vertical gradient created ONCE for all bars
        const barGrad = ctx.createLinearGradient(0, baseY - maxBarHeight, 0, baseY);
        barGrad.addColorStop(0, "#FFFFFF");
        barGrad.addColorStop(0.25, waveColor);
        barGrad.addColorStop(1, `${waveColor}33`);
        ctx.fillStyle = barGrad;

        // Batch all bars into ONE path so shadowBlur is applied ONCE, not 64 times!
        ctx.beginPath();
        const bw = Math.max(2, barWidth - 2.5);
        for (let i = 0; i < barCount; i++) {
          const dataIdx = Math.floor((i / barCount) * (dataArray.length * 0.65));
          const val = (dataArray[dataIdx] || 0) / 255;
          const barHeight = Math.max(5, val * maxBarHeight);
          const x = startX + i * barWidth;
          const y = baseY - barHeight;
          ctx.roundRect(x, y, bw, barHeight, 3);
        }
        ctx.fill();

        // Subtle reflection without shadow blur
        ctx.save();
        ctx.shadowBlur = 0;
        const reflGrad = ctx.createLinearGradient(0, baseY, 0, baseY + maxBarHeight * 0.35);
        reflGrad.addColorStop(0, `${waveColor}33`);
        reflGrad.addColorStop(1, "transparent");
        ctx.fillStyle = reflGrad;
        ctx.beginPath();
        for (let i = 0; i < barCount; i++) {
          const dataIdx = Math.floor((i / barCount) * (dataArray.length * 0.65));
          const val = (dataArray[dataIdx] || 0) / 255;
          const barHeight = Math.max(5, val * maxBarHeight);
          const x = startX + i * barWidth;
          ctx.rect(x, baseY + 2, bw, barHeight * 0.35);
        }
        ctx.fill();
        ctx.restore();
      } 
      // ─────────────────────────────────────────────────────────────
      // STYLE 2: Mirror Symmetrical Double Bars (Batched Single Path)
      // ─────────────────────────────────────────────────────────────
      else if (normLayout === "mirror_bars" || normLayout === "circular" || normLayout === "radial") {
        const barCount = 56;
        const totalW = w * 0.84;
        const barWidth = totalW / barCount;
        const startX = w * 0.08;
        const centerY = h * 0.62;
        const maxHalfHeight = h * 0.14;

        const barGrad = ctx.createLinearGradient(0, centerY - maxHalfHeight, 0, centerY + maxHalfHeight);
        barGrad.addColorStop(0, waveColor);
        barGrad.addColorStop(0.5, "#FFFFFF");
        barGrad.addColorStop(1, waveColor);
        ctx.fillStyle = barGrad;

        ctx.beginPath();
        const bw = Math.max(2, barWidth - 2.5);
        for (let i = 0; i < barCount; i++) {
          const dataIdx = Math.floor((i / barCount) * (dataArray.length * 0.6));
          const val = (dataArray[dataIdx] || 0) / 255;
          const halfH = Math.max(4, val * maxHalfHeight);
          const x = startX + i * barWidth;
          ctx.roundRect(x, centerY - halfH, bw, halfH * 2, 3);
        }
        ctx.fill();

        // Center horizon line
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = `${waveColor}66`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(startX, centerY);
        ctx.lineTo(startX + totalW, centerY);
        ctx.stroke();
        ctx.restore();
      } 
      // ─────────────────────────────────────────────────────────────
      // STYLE 3: Dense Harmonic Spectrum Bars + Peak Dots (Batched)
      // ─────────────────────────────────────────────────────────────
      else if (normLayout === "dense_bars" || normLayout === "spectrum") {
        const barCount = 84;
        const totalW = w * 0.86;
        const barWidth = totalW / barCount;
        const startX = w * 0.07;
        const baseY = h * 0.70;
        const maxBarHeight = h * 0.26;

        if (peakHoldRef.current.length !== barCount) {
          peakHoldRef.current = new Array(barCount).fill(0);
        }

        const barGrad = ctx.createLinearGradient(0, baseY - maxBarHeight, 0, baseY);
        barGrad.addColorStop(0, waveColor);
        barGrad.addColorStop(1, `${waveColor}22`);
        ctx.fillStyle = barGrad;

        ctx.beginPath();
        const bw = Math.max(1.5, barWidth - 1.8);
        for (let i = 0; i < barCount; i++) {
          const dataIdx = Math.floor((i / barCount) * (dataArray.length * 0.75));
          const val = (dataArray[dataIdx] || 0) / 255;
          const barHeight = Math.max(3, val * maxBarHeight);

          if (barHeight >= (peakHoldRef.current[i] || 0)) {
            peakHoldRef.current[i] = barHeight;
          } else {
            peakHoldRef.current[i] = Math.max(3, (peakHoldRef.current[i] || 0) - 1.2);
          }

          const x = startX + i * barWidth;
          ctx.rect(x, baseY - barHeight, bw, barHeight);
        }
        ctx.fill();

        // Batched floating peak dots
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        for (let i = 0; i < barCount; i++) {
          const x = startX + i * barWidth;
          const peakY = baseY - (peakHoldRef.current[i] || 3) - 3;
          ctx.rect(x, peakY, bw, 2);
        }
        ctx.fill();
        ctx.restore();
      } 
      // ─────────────────────────────────────────────────────────────
      // STYLE 4: Digital Segmented LED Block Bars (Reduced to 4 Path Batches)
      // ─────────────────────────────────────────────────────────────
      else if (normLayout === "segmented_bars") {
        const barCount = 48;
        const totalW = w * 0.84;
        const barWidth = totalW / barCount;
        const startX = w * 0.08;
        const baseY = h * 0.69;
        const numSegments = 16;
        const segHeight = 6;
        const segGap = 2;
        const bw = Math.max(3, barWidth - 2.5);

        const normalPath = new Path2D();
        const amberPath = new Path2D();
        const redPath = new Path2D();
        const inactivePath = new Path2D();

        for (let i = 0; i < barCount; i++) {
          const dataIdx = Math.floor((i / barCount) * (dataArray.length * 0.6));
          const val = (dataArray[dataIdx] || 0) / 255;
          const activeSegments = Math.max(1, Math.round(val * numSegments));
          const x = startX + i * barWidth;

          for (let s = 0; s < numSegments; s++) {
            const segY = baseY - (s + 1) * (segHeight + segGap);
            if (s < activeSegments) {
              if (s > numSegments - 4) {
                redPath.roundRect(x, segY, bw, segHeight, 1.5);
              } else if (s > numSegments - 7) {
                amberPath.roundRect(x, segY, bw, segHeight, 1.5);
              } else {
                normalPath.roundRect(x, segY, bw, segHeight, 1.5);
              }
            } else {
              inactivePath.roundRect(x, segY, bw, segHeight, 1.5);
            }
          }
        }

        ctx.fillStyle = waveColor;
        ctx.fill(normalPath);

        ctx.fillStyle = "#F59E0B";
        ctx.fill(amberPath);

        ctx.fillStyle = "#EF4444";
        ctx.fill(redPath);

        ctx.save();
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
        ctx.fill(inactivePath);
        ctx.restore();
      }

      ctx.restore();

      // 4. Render Elegant Bottom Scrim & Typography Layout (Only when details or badge are provided)
      const trimmedTitle = artConfig.trackTitle.trim();
      const trimmedArtist = artConfig.artistName.trim();
      const trimmedLabel = artConfig.recordLabel.trim();
      const hasAnyText = Boolean(
        audiogramConfig.showTitle && (trimmedTitle || trimmedArtist || trimmedLabel)
      );

      if (hasAnyText || artConfig.badge !== "NONE") {
        // Smooth bottom dark gradient scrim for maximum text legibility
        const bottomScrim = ctx.createLinearGradient(0, h * 0.65, 0, h);
        bottomScrim.addColorStop(0, "rgba(9, 9, 11, 0)");
        bottomScrim.addColorStop(0.45, "rgba(9, 9, 11, 0.75)");
        bottomScrim.addColorStop(1, "rgba(9, 9, 11, 0.95)");
        ctx.fillStyle = bottomScrim;
        ctx.fillRect(0, h * 0.65, w, h * 0.35);
      }

      const padX = w * 0.08;
      const rightX = w * 0.92;
      const contentWidth = rightX - padX;

      // Smart text fitting helper
      const fitText = (text: string, maxWidth: number) => {
        if (ctx.measureText(text).width <= maxWidth) return text;
        let truncated = text;
        while (truncated.length > 3 && ctx.measureText(truncated + "...").width > maxWidth) {
          truncated = truncated.slice(0, -1);
        }
        return truncated + "...";
      };

      // Layout Y-Coordinates by Aspect Ratio
      let titleY = h * 0.77;
      let artistY = h * 0.825;
      let bottomRowY = h * 0.88;

      if (audiogramConfig.aspectRatio === "9:16" || audiogramConfig.aspectRatio === "2:3") {
        titleY = h * 0.80;
        artistY = h * 0.85;
        bottomRowY = h * 0.90;
      } else if (audiogramConfig.aspectRatio === "4:5") {
        titleY = h * 0.78;
        artistY = h * 0.835;
        bottomRowY = h * 0.89;
      } else if (audiogramConfig.aspectRatio === "16:9" || audiogramConfig.aspectRatio === "3:2" || audiogramConfig.aspectRatio === "5:4") {
        titleY = h * 0.74;
        artistY = h * 0.80;
        bottomRowY = h * 0.86;
      }

      const badgeH = Math.min(34, Math.max(28, h * 0.06));
      const badgeW = Math.min(220, Math.max(160, w * 0.34));
      const badgeX = rightX - badgeW;

      // 4.1 Render Title, Artist & Record Label ONLY if user entered text
      if (audiogramConfig.showTitle) {
        if (trimmedTitle) {
          const titleFontSize = Math.round(Math.min(26, Math.max(18, w * 0.038)));
          ctx.font = `bold ${titleFontSize}px sans-serif`;
          ctx.fillStyle = "#FFFFFF";
          ctx.textAlign = "left";
          ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
          ctx.shadowBlur = 10;
          const displayTitle = fitText(trimmedTitle.toUpperCase(), contentWidth);
          ctx.fillText(displayTitle, padX, titleY);
        }

        if (trimmedArtist) {
          const artistFontSize = Math.round(Math.min(15, Math.max(12, w * 0.022)));
          ctx.font = `600 ${artistFontSize}px monospace`;
          ctx.fillStyle = artConfig.accentColor || "#F5D77F";
          ctx.textAlign = "left";
          ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
          ctx.shadowBlur = 6;
          const displayArtist = fitText(trimmedArtist.toUpperCase(), contentWidth);
          ctx.fillText(displayArtist, padX, artistY);
        }

        if (trimmedLabel) {
          const labelFontSize = Math.round(Math.min(11, Math.max(9, w * 0.016)));
          ctx.font = `bold ${labelFontSize}px monospace`;
          ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
          ctx.textAlign = "left";
          ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
          ctx.shadowBlur = 4;
          const maxLabelWidth = (artConfig.badge !== "NONE" ? badgeX - padX - 16 : contentWidth);
          const displayLabel = fitText(trimmedLabel.toUpperCase(), maxLabelWidth);
          const labelY = bottomRowY + badgeH / 2 + (labelFontSize * 0.35);
          ctx.fillText(displayLabel, padX, labelY);
        }
      }

      // 5. Render Audiophile Audio Badge (Right side of Bottom Row, level with Record Label)
      if (artConfig.badge !== "NONE") {
        ctx.fillStyle = "rgba(9, 9, 11, 0.92)";
        ctx.strokeStyle = artConfig.accentColor || "#F5D77F";
        ctx.lineWidth = 1.2;
        ctx.shadowColor = "rgba(0, 0, 0, 0.8)";
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.roundRect(badgeX, bottomRowY, badgeW, badgeH, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#FFFFFF";
        const badgeFontL1 = Math.round(Math.min(9.5, Math.max(8, badgeH * 0.28)));
        ctx.font = `bold ${badgeFontL1}px monospace`;
        ctx.textAlign = "center";
        ctx.shadowBlur = 0;

        const badgeLabels: Record<BadgeType, { l1: string; l2: string }> = {
          HI_RES_LOSSLESS: { l1: "HI-RES AUDIO", l2: "24-BIT / 96kHz LOSSLESS" },
          PARENTAL_ADVISORY: { l1: "PARENTAL", l2: "ADVISORY EXPLICIT" },
          DOLBY_ATMOS: { l1: "SPATIAL 3D", l2: "DOLBY ATMOS MASTER" },
          MASTER_AUDIO: { l1: "ZERODAY (ZFM)", l2: "CERTIFIED MASTER 100%" },
          NONE: { l1: "", l2: "" }
        };

        const label = badgeLabels[artConfig.badge];
        ctx.fillText(label.l1, badgeX + badgeW / 2, bottomRowY + badgeH * 0.42);
        ctx.fillStyle = artConfig.accentColor || "#F5D77F";
        const badgeFontL2 = Math.round(Math.min(8.5, Math.max(7, badgeH * 0.24)));
        ctx.font = `bold ${badgeFontL2}px monospace`;
        ctx.fillText(label.l2, badgeX + badgeW / 2, bottomRowY + badgeH * 0.78);
      }

      // 6. Optional Dynamic On-Screen Timecode / Crop Badge
      if (audiogramConfig.showTimer) {
        const timerText = isRecordingVideo
          ? `REC ${formatTime(recordingElapsedRef.current)} / ${formatTime(effectiveCropDuration)}`
          : `CLIP ${formatTime(cropStartTime)} - ${formatTime(cropStartTime + effectiveCropDuration)} (${Math.round(effectiveCropDuration)}s)`;

        ctx.fillStyle = "rgba(9, 9, 11, 0.85)";
        ctx.strokeStyle = `${artConfig.accentColor || "#F5D77F"}66`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(w * 0.08, h * 0.08, 165, 26, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isRecordingVideo ? "#EF4444" : (artConfig.accentColor || "#F5D77F");
        ctx.beginPath();
        ctx.arc(w * 0.08 + 13, h * 0.08 + 13, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#FFFFFF";
        ctx.font = "bold 9.5px monospace";
        ctx.textAlign = "left";
        ctx.fillText(timerText, w * 0.08 + 24, h * 0.08 + 16.5);
      }

      // Restore bass shake & zoom matrix
      ctx.restore();
    };

    render(performance.now());

    return () => {
      isCancelled = true;
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [artConfig, audiogramConfig, isPlaying, isPreviewingCrop, isRecordingVideo, cropStartTime, effectiveCropDuration, analyserNode, bgKey]);

  // Export High-Res Cover Art (PNG)
  const handleDownloadCoverArt = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `${artConfig.artistName}_${artConfig.trackTitle}_CoverArt_HD.png`.replace(/\s+/g, "_");
    link.href = canvas.toDataURL("image/png", 1.0);
    link.click();
  };

  // Hardware-Accelerated WebCodecs Video Render Engine (Zero 413 error, 0 dropped frames)
  const handleExportVideo60FPS = async (forceMode?: "teaser" | "full", overrideFps?: 30 | 60) => {
    const canvas = canvasRef.current;
    if (!canvas || !audioBuffer) {
      alert("กรุณาโหลดเพลงเข้าสู่สตูดิโอก่อนเริ่มเรนเดอร์วิดีโอ");
      return;
    }

    const activeMode = forceMode || (cropPreset === "full" ? "full" : "teaser");
    const targetDuration = activeMode === "full" ? audioBuffer.duration : effectiveCropDuration;
    const targetStartTime = activeMode === "full" ? 0 : cropStartTime;
    const activeFps = overrideFps || (activeMode === "teaser" ? 60 : exportFps);

    // 1. Primary Engine: GPU WebCodecs Engine (Local offline, works 100% client-side)
    if (isWebCodecsSupported()) {
      setIsHardwareRendering(true);
      setHardwareProgress(0);
      setHardwareStatus(`กำลังเชื่อมต่อ GPU WebCodecs ${activeFps} FPS Engine...`);

      try {
        let result;
        try {
          result = await renderVideoWebCodecs({
            audioBuffer,
            artConfig,
            audiogramConfig,
            bgCanvasOrImage: bgCanvasRef.current,
            mode: activeMode,
            startTime: targetStartTime,
            duration: targetDuration,
            fps: activeFps,
            onProgress: (percent, status) => {
              setHardwareProgress(percent);
              setHardwareStatus(status);
            }
          });
        } catch (firstErr: any) {
          // If 60 FPS failed on a weaker GPU, automatically retry at 30 FPS
          if (activeFps === 60) {
            console.warn("60 FPS failed, auto-retrying at 30 FPS:", firstErr);
            setHardwareStatus("กำลังสลับเป็นโหมด 30 FPS อัตโนมัติเพื่อความเสถียรสูงสุด...");
            result = await renderVideoWebCodecs({
              audioBuffer,
              artConfig,
              audiogramConfig,
              bgCanvasOrImage: bgCanvasRef.current,
              mode: activeMode,
              startTime: targetStartTime,
              duration: targetDuration,
              fps: 30,
              onProgress: (percent, status) => {
                setHardwareProgress(percent);
                setHardwareStatus(status);
              }
            });
          } else {
            throw firstErr;
          }
        }

        // Instant direct download without network transfer
        const url = URL.createObjectURL(result.blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = result.filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        setRecordedVideoUrl(url);
        setHardwareStatus(`🚀 เรนเดอร์วิดีโอ MP4 สำเร็จแล้ว! กำลังดาวน์โหลด (${result.filename})`);
        setTimeout(() => {
          setIsHardwareRendering(false);
          setHardwareStatus("");
        }, 6000);
        return;
      } catch (err: any) {
        console.error("Hardware WebCodecs render error:", err);
        if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
          setHardwareStatus("กำลังสลับไปใช้ FFmpeg บนเซิร์ฟเวอร์สำรอง...");
          await handleServerRenderVideo(activeMode);
          setIsHardwareRendering(false);
          return;
        } else {
          setIsHardwareRendering(false);
          setHardwareStatus("");
          await handleRecordVideo();
          return;
        }
      }
    }

    // 2. Fallback for older browsers without WebCodecs
    if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
      await handleServerRenderVideo(activeMode);
    } else {
      await handleRecordVideo();
    }
  };

  // High-Speed Server-Side 60 FPS FFmpeg Video Render Engine
  const handleServerRenderVideo = async (forceMode?: "teaser" | "full") => {
    const canvas = canvasRef.current;
    if (!canvas || !audioBuffer) {
      alert("กรุณาโหลดเพลงเข้าสู่สตูดิโอก่อนเริ่มเรนเดอร์วิดีโอ");
      return;
    }

    const activeMode = forceMode || (cropPreset === "full" ? "full" : "teaser");
    const targetDuration = activeMode === "full" ? audioBuffer.duration : effectiveCropDuration;
    const targetStartTime = activeMode === "full" ? 0 : cropStartTime;

    const isLocalhost =
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";

    if (!isLocalhost && isWebCodecsSupported()) {
      handleExportVideo60FPS(activeMode);
      return;
    }

    setIsServerRendering(true);
    setServerRenderStatus("กำลังเตรียมข้อมูลภาพปกความละเอียดสูง (1080p)...");

    try {
      // 1. Export current 1080p template canvas
      const templateImage = canvas.toDataURL("image/png", 1.0);

      // 2. Encode current audioBuffer to WAV blob then Base64
      setServerRenderStatus("กำลังส่งสัญญาณเสียงเข้าสู่ FFmpeg Engine...");
      const wavBlob = encodeWAV(audioBuffer, 16);

      const base64Audio: string = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(wavBlob);
      });

      setServerRenderStatus(`เซิร์ฟเวอร์กำลังเรนเดอร์วิดีโอ 60 FPS (${Math.round(targetDuration)}s)...`);

      const response = await fetch("/api/render-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateImage,
          audioBase64: base64Audio,
          mode: activeMode,
          startTime: targetStartTime,
          duration: targetDuration,
          aspectRatio: audiogramConfig.aspectRatio,
          visualizerStyle: audiogramConfig.layout,
          barColor: audiogramConfig.barColor,
          title: artConfig.trackTitle,
          artist: artConfig.artistName
        })
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || `Server render failed (${response.status})`);
      }

      const result = await response.json();
      setServerRenderStatus("เรนเดอร์ 60 FPS เสร็จสมบูรณ์! กำลังดาวน์โหลด...");

      // Auto download the rendered video
      const link = document.createElement("a");
      link.href = result.downloadUrl;
      link.download = result.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setRecordedVideoUrl(result.downloadUrl);
      setServerRenderStatus(`เรนเดอร์ 60 FPS สำเร็จใน ${result.elapsedSeconds}s! 🚀`);
      setTimeout(() => setServerRenderStatus(""), 6000);
    } catch (err: any) {
      console.error("Server render error:", err);
      alert("เกิดข้อผิดพลาดในการเรนเดอร์ผ่านเซิร์ฟเวอร์: " + (err.message || "กรุณาลองใหม่อีกครั้ง"));
      setServerRenderStatus("");
    } finally {
      setIsServerRendering(false);
    }
  };

  // Record Audiogram Video (MP4 / WebM with cropped audio and visualizer - Browser Fallback)
  const handleRecordVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !audioBuffer) return;

    if (isRecordingVideo) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    stopCropPreview();

    try {
      setIsRecordingVideo(true);
      setRecordingProgress(0);
      setRecordingElapsedSeconds(0);
      recordedChunksRef.current = [];

      const effectiveStart = Math.min(cropStartTime, Math.max(0, audioBuffer.duration - 0.5));
      const targetDuration = effectiveCropDuration;

      // 1. Create video stream from Canvas at 30 FPS
      const canvasStream = canvas.captureStream(30);

      // 2. Create audio stream from AudioBuffer starting at crop offset
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      recordingAudioCtxRef.current = audioCtx;
      const audioDest = audioCtx.createMediaStreamDestination();
      
      const recAnalyser = audioCtx.createAnalyser();
      recAnalyser.fftSize = 256;
      internalAnalyserRef.current = recAnalyser;

      const bufferSource = audioCtx.createBufferSource();
      bufferSource.buffer = audioBuffer;
      bufferSource.connect(audioDest);
      bufferSource.connect(recAnalyser);
      bufferSource.connect(audioCtx.destination);
      audioPlaybackSourceRef.current = bufferSource;

      // Combine video + audio into a single MediaStream
      const combinedTracks: MediaStreamTrack[] = [
        ...canvasStream.getVideoTracks(),
        ...audioDest.stream.getAudioTracks()
      ];
      const combinedStream = new MediaStream(combinedTracks);

      // 3. Determine best MIME Type for MP4 or WebM
      let mimeType = "video/webm";
      if (exportFormat === "mp4") {
        if (MediaRecorder.isTypeSupported("video/mp4;codecs=avc1,mp4a.40.2")) {
          mimeType = "video/mp4;codecs=avc1,mp4a.40.2";
        } else if (MediaRecorder.isTypeSupported("video/mp4")) {
          mimeType = "video/mp4";
        } else if (MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")) {
          mimeType = "video/webm;codecs=vp9,opus";
        }
      } else {
        if (MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")) {
          mimeType = "video/webm;codecs=vp9,opus";
        } else if (MediaRecorder.isTypeSupported("video/webm")) {
          mimeType = "video/webm";
        }
      }

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: 8000000 // 8 Mbps HD
      });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          recordedChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        try {
          if (audioPlaybackSourceRef.current) {
            audioPlaybackSourceRef.current.stop();
            audioPlaybackSourceRef.current.disconnect();
          }
          if (recordingAudioCtxRef.current) {
            recordingAudioCtxRef.current.close();
          }
        } catch (_) {}

        internalAnalyserRef.current = null;

        const outputType = exportFormat === "mp4" && (mimeType.includes("mp4") || !MediaRecorder.isTypeSupported("video/mp4"))
          ? "video/mp4"
          : "video/webm";
        const fileExt = exportFormat === "mp4" ? "mp4" : "webm";

        const videoBlob = new Blob(recordedChunksRef.current, { type: outputType });
        const videoUrl = URL.createObjectURL(videoBlob);
        setRecordedVideoUrl(videoUrl);
        setIsRecordingVideo(false);

        // Trigger automatic download
        const safeArtist = artConfig.artistName.trim().replace(/[^a-zA-Z0-9_-]/g, "_") || "Artist";
        const safeTitle = artConfig.trackTitle.trim().replace(/[^a-zA-Z0-9_-]/g, "_") || "Master";
        const clipLabel = `${Math.round(targetDuration)}s`;
        const a = document.createElement("a");
        a.href = videoUrl;
        a.download = `${safeArtist}_${safeTitle}_Clip_${clipLabel}_${audiogramConfig.aspectRatio.replace(":", "x")}.${fileExt}`;
        a.click();
      };

      // Start audio playback from cropped position
      bufferSource.start(0, effectiveStart, targetDuration);
      recorder.start(1000); // chunk every 1s

      let elapsedSeconds = 0;
      const interval = setInterval(() => {
        elapsedSeconds += 1;
        setRecordingElapsedSeconds(elapsedSeconds);
        const progress = Math.min(100, Math.round((elapsedSeconds / targetDuration) * 100));
        setRecordingProgress(progress);

        if (elapsedSeconds >= targetDuration) {
          clearInterval(interval);
          if (recorder.state !== "inactive") {
            recorder.stop();
          }
        }
      }, 1000);

    } catch (err: any) {
      console.error("Video recording failed:", err);
      setIsRecordingVideo(false);
      internalAnalyserRef.current = null;
    }
  };

  // Canvas aspect ratio dimension calculations
  const getCanvasDimensions = () => {
    switch (audiogramConfig.aspectRatio) {
      case "9:16":
        return { width: 540, height: 960 };
      case "16:9":
        return { width: 960, height: 540 };
      case "4:5":
        return { width: 600, height: 750 };
      case "5:4":
        return { width: 750, height: 600 };
      case "2:3":
        return { width: 540, height: 810 };
      case "3:2":
        return { width: 810, height: 540 };
      case "1:1":
      default:
        return { width: 700, height: 700 };
    }
  };

  const { width: cWidth, height: cHeight } = getCanvasDimensions();

  return (
    <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#141417]/80 backdrop-blur-xl p-5 shadow-xl space-y-6">
      
      {/* Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#D4AF37]/20 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#09090B] border border-[#D4AF37]/40 flex items-center justify-center shadow-xs">
            <ImageIcon className="w-5 h-5 text-[#F5D77F]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-sans text-sm font-extrabold tracking-wide text-white uppercase">
                MIX IMAGE ART & AUDIO STUDIO
              </h3>
              <span className="font-mono text-[9px] font-bold bg-[#09090B] border border-[#D4AF37]/40 text-[#F5D77F] px-2 py-0.5 rounded-full shadow-xs">
                CUSTOM PHOTO & AUDIOGRAM VIDEO PRO
              </span>
            </div>
            <p className="font-sans text-xs text-[#A1A1AA]">
              อัปโหลดภาพของคุณเอง ผสานคลื่นเสียง Audio-Reactive Bars 4 รูปแบบ และเลือกตัดช่วงความยาววิดีโอ MP4 ได้อย่างอิสระ
            </p>
          </div>
        </div>

        {/* Global Quick Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Play/Pause Audio Preview */}
          <button
            onClick={onTogglePlay}
            className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D77F] hover:opacity-90 text-black font-mono text-xs font-bold uppercase flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
          >
            {isPlaying ? <Pause className="w-4 h-4 text-black" /> : <Play className="w-4 h-4 text-black" />}
            {isPlaying ? "PAUSE FULL" : "PLAY FULL"}
          </button>

          {/* Download Cover Art PNG */}
          <button
            onClick={handleDownloadCoverArt}
            className="px-3 py-2 rounded-xl bg-[#09090B] border border-[#D4AF37]/60 hover:bg-[#D4AF37]/15 text-[#F5D77F] font-mono text-xs font-bold uppercase flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
          >
            <Download className="w-4 h-4" />
            COVER PNG
          </button>

          {/* Format Selector: MP4 vs WebM */}
          <div className="flex items-center bg-[#09090B] p-0.5 rounded-xl border border-white/10 font-mono text-[10px]">
            <button
              onClick={() => setExportFormat("mp4")}
              className={`px-2.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                exportFormat === "mp4"
                  ? "bg-[#F5D77F] text-black shadow-xs font-black"
                  : "text-[#A1A1AA] hover:text-white"
              }`}
            >
              MP4
            </button>
            <button
              onClick={() => setExportFormat("webm")}
              className={`px-2.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                exportFormat === "webm"
                  ? "bg-[#F5D77F] text-black shadow-xs font-black"
                  : "text-[#A1A1AA] hover:text-white"
              }`}
            >
              WEBM
            </button>
          </div>

          {/* Quick Preset Duration Selector */}
          <div className="flex items-center bg-[#09090B] p-0.5 rounded-xl border border-white/10 font-mono text-[10px]">
            {[15, 30, 60].map(dur => (
              <button
                key={dur}
                onClick={() => handleSelectCropPreset(dur as 15 | 30 | 60)}
                className={`px-2.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  cropPreset === dur
                    ? "bg-[#D4AF37] text-black shadow-xs font-black"
                    : "text-[#A1A1AA] hover:text-white"
                }`}
              >
                {dur}s
              </button>
            ))}
          </div>

          {/* FPS SELECTOR TOGGLE (30 FPS vs 60 FPS) */}
          <div className="flex items-center rounded-xl bg-[#09090B] border border-[#D4AF37]/40 p-0.5">
            <button
              onClick={() => setExportFps(30)}
              className={`px-2.5 py-1.5 rounded-lg font-mono text-[11px] font-bold cursor-pointer transition-all ${
                exportFps === 30 
                  ? "bg-[#D4AF37] text-black shadow-xs font-black" 
                  : "text-[#A1A1AA] hover:text-white"
              }`}
              title="30 FPS: แนะนำสำหรับเพลงเต็ม เร็วกว่า 2 เท่า แรมไม่ล้น เสถียร 100%"
            >
              30 FPS (แนะนำ)
            </button>
            <button
              onClick={() => setExportFps(60)}
              className={`px-2.5 py-1.5 rounded-lg font-mono text-[11px] font-bold cursor-pointer transition-all ${
                exportFps === 60 
                  ? "bg-[#D4AF37] text-black shadow-xs font-black" 
                  : "text-[#A1A1AA] hover:text-white"
              }`}
              title="60 FPS: ลื่นไหลเป็นพิเศษ (เหมาะสำหรับทีเซอร์หรือเครื่องคอมพิวเตอร์สเปกสูง)"
            >
              60 FPS
            </button>
          </div>

          {/* HARDWARE RENDER: TEASER */}
          <button
            onClick={() => handleExportVideo60FPS("teaser", 60)}
            disabled={isHardwareRendering || isServerRendering || isRecordingVideo}
            className={`px-3.5 py-2 rounded-xl font-mono text-xs font-black uppercase flex items-center gap-2 cursor-pointer transition-all shadow-[0_0_20px_rgba(212,175,55,0.35)] ${
              isHardwareRendering || isServerRendering
                ? "bg-amber-600 text-white animate-pulse"
                : "bg-gradient-to-r from-[#D4AF37] via-[#F5D77F] to-[#AA820A] text-black hover:scale-105 active:scale-95"
            }`}
          >
            <Zap className={`w-4 h-4 text-black ${(isHardwareRendering || isServerRendering) ? "animate-spin" : ""}`} />
            {(isHardwareRendering || isServerRendering)
              ? `กำลังเรนเดอร์ (${hardwareProgress || 0}%)...`
              : `เรนเดอร์ทีเซอร์ 60 FPS (${Math.round(effectiveCropDuration)}s)`
            }
          </button>

          {/* HARDWARE RENDER: FULL SONG */}
          <button
            onClick={() => handleExportVideo60FPS("full")}
            disabled={isHardwareRendering || isServerRendering || isRecordingVideo}
            className="px-3.5 py-2 rounded-xl bg-[#09090B] border border-[#D4AF37] hover:bg-[#D4AF37]/20 text-[#F5D77F] font-mono text-xs font-black uppercase flex items-center gap-1.5 shadow-xs cursor-pointer transition-all hover:scale-105 active:scale-95"
          >
            <Film className="w-4 h-4 text-[#F5D77F]" />
            เพลงเต็ม {exportFps} FPS {exportFps === 30 ? "⚡" : "✨"}
          </button>

          {/* BROWSER SCREEN-RECORDER FALLBACK */}
          <button
            onClick={handleRecordVideo}
            disabled={isHardwareRendering || isServerRendering}
            className={`px-2.5 py-2 rounded-xl font-mono text-[11px] font-bold uppercase flex items-center gap-1.5 cursor-pointer transition-all border border-white/10 ${
              isRecordingVideo
                ? "bg-rose-500 hover:bg-rose-600 text-white animate-pulse"
                : "bg-zinc-800/80 text-zinc-400 hover:text-white hover:bg-zinc-700"
            }`}
            title="อัดหน้าจอผ่านเบราว์เซอร์ (โหมดสำรอง)"
          >
            <Video className={`w-3.5 h-3.5 ${isRecordingVideo ? "animate-spin" : ""}`} />
            {isRecordingVideo ? `REC (${recordingProgress}%)` : `REC (Browser)`}
          </button>
        </div>

        {/* Hardware / Server Render Status Banner with Progress Bar */}
        {(hardwareStatus || serverRenderStatus) && (
          <div className="w-full mt-2 py-2 px-3 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex flex-col sm:flex-row items-center justify-between gap-2 font-mono text-xs text-[#F5D77F]">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 animate-bounce text-[#F5D77F] shrink-0" />
              <span>{hardwareStatus || serverRenderStatus}</span>
            </div>
            {hardwareProgress > 0 && isHardwareRendering && (
              <div className="w-full sm:w-48 bg-black/60 rounded-full h-2.5 overflow-hidden border border-[#D4AF37]/30 shrink-0">
                <div 
                  className="bg-gradient-to-r from-[#D4AF37] to-[#F5D77F] h-full transition-all duration-150" 
                  style={{ width: `${hardwareProgress}%` }} 
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────────
          1. MP4 VIDEO CROP & DURATION TIMELINE + FREE COLOR PICKER
      ───────────────────────────────────────────────────────────── */}
      <div className="p-4 rounded-2xl border border-[#D4AF37]/35 bg-[#09090B]/90 backdrop-blur-md space-y-4">
        
        {/* Top bar of Timeline with Title and Range Summary */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Scissors className="w-4 h-4 text-[#F5D77F]" />
            <h4 className="font-mono text-xs font-black text-white uppercase tracking-wider">
              MP4 VIDEO CROP & DURATION TIMELINE (เลือกตัดช่วงคลิปวิดีโอ)
            </h4>
          </div>

          <div className="flex items-center gap-3">
            {/* Toggle Color Customizer Button */}
            <button
              onClick={() => setShowColorPicker(!showColorPicker)}
              className={`px-3 py-1 rounded-lg border font-mono text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                showColorPicker
                  ? "bg-[#F5D77F] text-black border-[#F5D77F] shadow-xs"
                  : "bg-[#18181B] text-[#F5D77F] border-[#D4AF37]/40 hover:bg-[#27272A]"
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              {showColorPicker ? "ปิดพาเนลสี" : "🎨 เลือกสีไทม์ไลน์/คลื่นเสียงอิสระ"}
            </button>

            {/* Current Range Badge */}
            <div className="flex items-center gap-1.5 font-mono text-xs">
              <span className="text-[#A1A1AA] text-[11px]">ช่วงที่เลือก:</span>
              <span 
                className="px-2.5 py-0.5 rounded-md bg-[#18181B] border font-bold"
                style={{ 
                  borderColor: `${audiogramConfig.cropHighlightColor || "#F5D77F"}88`,
                  color: audiogramConfig.cropHighlightColor || "#F5D77F"
                }}
              >
                {formatTime(cropStartTime)} → {formatTime(cropStartTime + effectiveCropDuration)} ({Math.round(effectiveCropDuration)}s)
              </span>
            </div>
          </div>
        </div>

        {/* FREE COLOR CUSTOMIZATION SUITE (เลือกสีได้อย่างอิสระ) */}
        {showColorPicker && (
          <div className="p-3.5 rounded-xl bg-[#141417] border border-[#D4AF37]/40 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold text-white flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-[#F5D77F]" />
                FREE COLOR PALETTE CUSTOMIZER (ปรับแต่งสีได้อิสระตามใจชอบ)
              </span>
              <span className="font-mono text-[10px] text-[#A1A1AA]">LIVE CANVAS REALTIME REACTION</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-xs">
              
              {/* 1. Waveform / Timeline Color */}
              <div className="p-2.5 rounded-lg bg-[#09090B] border border-white/10 space-y-1.5">
                <span className="text-[10px] text-[#A1A1AA] block">สีคลื่นเสียง / เส้นไทม์ไลน์</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={audiogramConfig.barColor}
                    onChange={(e) => {
                      const c = e.target.value;
                      setAudiogramConfig(prev => ({ ...prev, barColor: c, timelineColor: c }));
                      setArtConfig(prev => ({ ...prev, accentColor: c }));
                    }}
                    className="w-8 h-8 rounded border border-white/20 cursor-pointer bg-transparent"
                  />
                  <input
                    type="text"
                    value={audiogramConfig.barColor}
                    onChange={(e) => {
                      const c = e.target.value;
                      setAudiogramConfig(prev => ({ ...prev, barColor: c, timelineColor: c }));
                      setArtConfig(prev => ({ ...prev, accentColor: c }));
                    }}
                    className="w-20 bg-[#18181B] border border-white/10 text-white text-xs px-2 py-1 rounded font-mono uppercase"
                  />
                </div>
              </div>

              {/* 2. Crop Highlight Box Color */}
              <div className="p-2.5 rounded-lg bg-[#09090B] border border-white/10 space-y-1.5">
                <span className="text-[10px] text-[#A1A1AA] block">สีกรอบตัดช่วงคลิป (Highlight)</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={audiogramConfig.cropHighlightColor || "#F5D77F"}
                    onChange={(e) => setAudiogramConfig(prev => ({ ...prev, cropHighlightColor: e.target.value }))}
                    className="w-8 h-8 rounded border border-white/20 cursor-pointer bg-transparent"
                  />
                  <input
                    type="text"
                    value={audiogramConfig.cropHighlightColor || "#F5D77F"}
                    onChange={(e) => setAudiogramConfig(prev => ({ ...prev, cropHighlightColor: e.target.value }))}
                    className="w-20 bg-[#18181B] border border-white/10 text-white text-xs px-2 py-1 rounded font-mono uppercase"
                  />
                </div>
              </div>

              {/* 3. Canvas Background Start */}
              <div className="p-2.5 rounded-lg bg-[#09090B] border border-white/10 space-y-1.5">
                <span className="text-[10px] text-[#A1A1AA] block">สีพื้นหลังวิดีโอ (หัวสี)</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={artConfig.bgGradientStart}
                    onChange={(e) => setArtConfig(prev => ({ ...prev, bgGradientStart: e.target.value }))}
                    className="w-8 h-8 rounded border border-white/20 cursor-pointer bg-transparent"
                  />
                  <input
                    type="text"
                    value={artConfig.bgGradientStart}
                    onChange={(e) => setArtConfig(prev => ({ ...prev, bgGradientStart: e.target.value }))}
                    className="w-20 bg-[#18181B] border border-white/10 text-white text-xs px-2 py-1 rounded font-mono uppercase"
                  />
                </div>
              </div>

              {/* 4. Canvas Background End */}
              <div className="p-2.5 rounded-lg bg-[#09090B] border border-white/10 space-y-1.5">
                <span className="text-[10px] text-[#A1A1AA] block">สีพื้นหลังวิดีโอ (ท้ายสี)</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={artConfig.bgGradientEnd}
                    onChange={(e) => setArtConfig(prev => ({ ...prev, bgGradientEnd: e.target.value }))}
                    className="w-8 h-8 rounded border border-white/20 cursor-pointer bg-transparent"
                  />
                  <input
                    type="text"
                    value={artConfig.bgGradientEnd}
                    onChange={(e) => setArtConfig(prev => ({ ...prev, bgGradientEnd: e.target.value }))}
                    className="w-20 bg-[#18181B] border border-white/10 text-white text-xs px-2 py-1 rounded font-mono uppercase"
                  />
                </div>
              </div>

            </div>

            {/* Quick 1-Click Color Preset Palettes */}
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/10">
              <span className="text-[10px] font-mono text-[#A1A1AA]">ธีมสีแนะนำด่วน:</span>
              {colorPalette.map(p => (
                <button
                  key={p.name}
                  onClick={() => {
                    setAudiogramConfig(prev => ({
                      ...prev,
                      barColor: p.hex,
                      timelineColor: p.hex,
                      cropHighlightColor: p.hex
                    }));
                    setArtConfig(prev => ({
                      ...prev,
                      accentColor: p.hex,
                      bgGradientStart: p.dark,
                      bgGradientEnd: "#09090B"
                    }));
                  }}
                  className="px-2 py-1 rounded-md bg-[#18181B] hover:bg-[#27272A] border border-white/10 flex items-center gap-1.5 text-[10px] font-mono text-white cursor-pointer transition-all"
                >
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.hex }} />
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Duration Preset Selector Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
            <span className="text-[#A1A1AA] text-[10px] uppercase font-bold mr-1">ความยาวคลิป:</span>
            
            {/* 15s */}
            <button
              onClick={() => handleSelectCropPreset(15)}
              className={`px-3 py-1.5 rounded-lg border font-bold text-[11px] cursor-pointer transition-all ${
                cropPreset === 15
                  ? "bg-[#F5D77F] text-black border-[#F5D77F] shadow-xs font-black"
                  : "bg-[#18181B] text-[#A1A1AA] border-white/10 hover:text-white"
              }`}
            >
              ⚡ 15s (Shorts/Stories)
            </button>

            {/* 30s */}
            <button
              onClick={() => handleSelectCropPreset(30)}
              className={`px-3 py-1.5 rounded-lg border font-bold text-[11px] cursor-pointer transition-all ${
                cropPreset === 30
                  ? "bg-[#F5D77F] text-black border-[#F5D77F] shadow-xs font-black"
                  : "bg-[#18181B] text-[#A1A1AA] border-white/10 hover:text-white"
              }`}
            >
              ⚡ 30s (TikTok/Reels)
            </button>

            {/* 60s */}
            <button
              onClick={() => handleSelectCropPreset(60)}
              className={`px-3 py-1.5 rounded-lg border font-bold text-[11px] cursor-pointer transition-all ${
                cropPreset === 60
                  ? "bg-[#F5D77F] text-black border-[#F5D77F] shadow-xs font-black"
                  : "bg-[#18181B] text-[#A1A1AA] border-white/10 hover:text-white"
              }`}
            >
              ⚡ 60s (Standard Video)
            </button>

            {/* Full Song */}
            <button
              onClick={() => handleSelectCropPreset("full")}
              className={`px-3 py-1.5 rounded-lg border font-bold text-[11px] cursor-pointer transition-all ${
                cropPreset === "full"
                  ? "bg-[#F5D77F] text-black border-[#F5D77F] shadow-xs font-black"
                  : "bg-[#18181B] text-[#A1A1AA] border-white/10 hover:text-white"
              }`}
            >
              เพลงเต็ม ({formatTime(totalAudioDuration)})
            </button>

            {/* Custom */}
            <button
              onClick={() => setCropPreset("custom")}
              className={`px-3 py-1.5 rounded-lg border font-bold text-[11px] cursor-pointer transition-all ${
                cropPreset === "custom"
                  ? "bg-[#D4AF37] text-black border-[#D4AF37] shadow-xs font-black"
                  : "bg-[#18181B] text-[#A1A1AA] border-white/10 hover:text-white"
              }`}
            >
              กำหนดเอง ({cropDuration}s)
            </button>
          </div>

          {/* Audition / Preview Cropped Audio Button */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleToggleCropPreview}
              className={`px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase flex items-center gap-1.5 border cursor-pointer transition-all ${
                isPreviewingCrop
                  ? "bg-emerald-500 border-emerald-400 text-black shadow-[0_0_12px_rgba(16,185,129,0.3)] animate-pulse"
                  : "bg-[#18181B] border-white/15 text-[#F5D77F] hover:bg-[#27272A]"
              }`}
            >
              {isPreviewingCrop ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPreviewingCrop ? "STOP PREVIEW" : "ทดลองฟังช่วงที่ตัด"}
            </button>
          </div>
        </div>

        {/* Custom Duration Slider (if custom mode is active) */}
        {cropPreset === "custom" && (
          <div className="p-2.5 rounded-xl bg-[#18181B] border border-white/10 flex items-center gap-4">
            <span className="font-mono text-[11px] text-[#A1A1AA] whitespace-nowrap">ความยาวที่ต้องการ (วินาที):</span>
            <input
              type="range"
              min={5}
              max={Math.floor(totalAudioDuration)}
              value={cropDuration}
              onChange={(e) => {
                const val = Number(e.target.value);
                setCropDuration(val);
                if (cropStartTime + val > totalAudioDuration) {
                  setCropStartTime(Math.max(0, totalAudioDuration - val));
                }
              }}
              className="flex-1 accent-[#D4AF37] cursor-pointer"
            />
            <span className="font-mono text-xs font-black text-[#F5D77F] bg-[#09090B] px-2.5 py-1 rounded border border-white/10">
              {cropDuration} วินาที
            </span>
          </div>
        )}

        {/* Interactive Waveform Overview & Crop Range Slider */}
        <div className="space-y-2">
          <div className="flex items-center justify-between font-mono text-[10px] text-[#A1A1AA]">
            <span>จุดเริ่มต้นคลิป: <strong className="text-white">{formatTime(cropStartTime)}</strong></span>
            <span>จุดสิ้นสุดคลิป: <strong className="text-white">{formatTime(cropStartTime + effectiveCropDuration)}</strong></span>
          </div>

          {/* Interactive Mini Waveform Box */}
          <div 
            className="relative h-14 rounded-xl bg-[#121215] border border-white/10 overflow-hidden cursor-pointer group"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const clickX = e.clientX - rect.left;
              const ratio = Math.max(0, Math.min(1, clickX / rect.width));
              const targetStart = ratio * totalAudioDuration;
              const clampStart = Math.min(targetStart, Math.max(0, totalAudioDuration - effectiveCropDuration));
              setCropStartTime(clampStart);
              stopCropPreview();
            }}
          >
            {/* Waveform Bars with dynamic color */}
            <div className="absolute inset-0 flex items-center justify-between px-2 gap-0.5 pointer-events-none">
              {waveformPeaks.map((peak, idx) => (
                <div
                  key={idx}
                  className="flex-1 rounded-full transition-all"
                  style={{ 
                    height: `${Math.max(12, peak * 85)}%`,
                    backgroundColor: `${audiogramConfig.barColor || "#F5D77F"}55`
                  }}
                />
              ))}
            </div>

            {/* Highlighted Crop Region Window */}
            <div
              className="absolute top-0 bottom-0 border-x-2 transition-all pointer-events-none"
              style={{
                left: `${(cropStartTime / totalAudioDuration) * 100}%`,
                width: `${(effectiveCropDuration / totalAudioDuration) * 100}%`,
                backgroundColor: `${audiogramConfig.cropHighlightColor || "#F5D77F"}35`,
                borderColor: audiogramConfig.cropHighlightColor || "#F5D77F",
                boxShadow: `0 0 16px ${audiogramConfig.cropHighlightColor || "#F5D77F"}44`
              }}
            >
              <div 
                className="h-full flex items-center justify-center font-mono text-[9px] font-black text-black px-1.5 py-0.5 rounded shadow-xs max-w-fit mx-auto"
                style={{ backgroundColor: audiogramConfig.cropHighlightColor || "#F5D77F" }}
              >
                {Math.round(effectiveCropDuration)}s CLIP
              </div>
            </div>
          </div>

          {/* Start Time Position Range Slider */}
          <div className="flex items-center gap-3">
            <span className="font-mono text-[10px] text-[#71717A]">00:00</span>
            <input
              type="range"
              min={0}
              max={maxCropStartTime}
              step={1}
              value={cropStartTime}
              onChange={(e) => {
                setCropStartTime(Number(e.target.value));
                stopCropPreview();
              }}
              style={{ accentColor: audiogramConfig.barColor || "#F5D77F" }}
              className="flex-1 cursor-pointer"
            />
            <span className="font-mono text-[10px] text-[#71717A]">{formatTime(totalAudioDuration)}</span>
          </div>

          {/* Quick Jump Markers */}
          <div className="flex items-center justify-between font-mono text-[9px] text-[#A1A1AA] pt-1">
            <button
              onClick={() => { setCropStartTime(0); stopCropPreview(); }}
              className="hover:text-[#F5D77F] cursor-pointer underline"
            >
              Intro (0:00)
            </button>
            <button
              onClick={() => { setCropStartTime(Math.min(maxCropStartTime, totalAudioDuration * 0.25)); stopCropPreview(); }}
              className="hover:text-[#F5D77F] cursor-pointer underline"
            >
              Verse 1 ({formatTime(totalAudioDuration * 0.25)})
            </button>
            <button
              onClick={() => { setCropStartTime(Math.min(maxCropStartTime, totalAudioDuration * 0.5)); stopCropPreview(); }}
              className="hover:text-[#F5D77F] cursor-pointer underline"
            >
              Chorus / Drop ({formatTime(totalAudioDuration * 0.5)})
            </button>
            <button
              onClick={() => { setCropStartTime(Math.min(maxCropStartTime, totalAudioDuration * 0.75)); stopCropPreview(); }}
              className="hover:text-[#F5D77F] cursor-pointer underline"
            >
              Outro ({formatTime(totalAudioDuration * 0.75)})
            </button>
          </div>
        </div>

        {/* Active Video Recording Banner */}
        {isRecordingVideo && (
          <div className="p-3 rounded-xl bg-gradient-to-r from-rose-950/60 via-[#18181B] to-rose-950/60 border border-rose-500/40 space-y-2">
            <div className="flex items-center justify-between font-mono text-xs">
              <span className="flex items-center gap-2 text-rose-400 font-bold">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
                กำลังเรนเดอร์และบันทึก {exportFormat.toUpperCase()} ({recordingElapsedSeconds}s / {Math.round(effectiveCropDuration)}s)...
              </span>
              <span className="text-[#F5D77F] font-black">{recordingProgress}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-black/60 overflow-hidden border border-white/10">
              <div
                className="h-full bg-gradient-to-r from-[#D4AF37] to-[#F5D77F] transition-all duration-300"
                style={{ width: `${recordingProgress}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Main Studio Grid: Left Canvas Viewer, Right Parameter Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Live Reactive Canvas Viewer (5 cols) */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center bg-[#09090B] rounded-2xl p-4 border border-white/10 space-y-4">
          
          <div className="w-full flex items-center justify-between font-mono text-[10px] text-[#A1A1AA] border-b border-white/10 pb-2">
            <span className="flex items-center gap-1.5">
              <span 
                className={`w-2 h-2 rounded-full ${isPlaying || isPreviewingCrop || isRecordingVideo ? "animate-ping" : ""}`}
                style={{ backgroundColor: isPlaying || isPreviewingCrop || isRecordingVideo ? (audiogramConfig.barColor || "#F5D77F") : "#A1A1AA" }}
              />
              LIVE RENDER PREVIEW ({audiogramConfig.aspectRatio})
            </span>
            <span style={{ color: audiogramConfig.barColor || "#F5D77F" }} className="font-bold">100% ACCELERATED</span>
          </div>

          {/* Canvas Wrapper */}
          <div className="relative rounded-xl overflow-hidden shadow-2xl border border-white/10 max-h-[460px] flex items-center justify-center bg-black">
            <canvas
              ref={canvasRef}
              width={cWidth}
              height={cHeight}
              className="max-h-[440px] max-w-full object-contain"
            />
          </div>

          {/* Aspect Ratio Switcher (7 Ratios Supported: 1:1, 4:5, 9:16, 16:9, 2:3, 3:2, 5:4) */}
          <div className="w-full space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#A1A1AA]">
              <span>สัดส่วนภาพ (ASPECT RATIO):</span>
              <span className="text-[#F5D77F] font-bold">{audiogramConfig.aspectRatio}</span>
            </div>
            <div className="w-full grid grid-cols-4 sm:grid-cols-7 gap-1.5">
              {[
                { id: "1:1", label: "1:1", tag: "Square", sub: "Spotify / IG" },
                { id: "4:5", label: "4:5", tag: "Portrait", sub: "IG Feed / FB" },
                { id: "9:16", label: "9:16", tag: "Reels", sub: "TikTok / Shorts" },
                { id: "16:9", label: "16:9", tag: "Banner", sub: "YouTube / TV" },
                { id: "2:3", label: "2:3", tag: "Poster", sub: "Pinterest" },
                { id: "3:2", label: "3:2", tag: "Classic", sub: "DSLR Landscape" },
                { id: "5:4", label: "5:4", tag: "Display", sub: "Desktop / iPad" }
              ].map(ratio => (
                <button
                  key={ratio.id}
                  onClick={() => setAudiogramConfig(prev => ({ ...prev, aspectRatio: ratio.id as AspectRatio }))}
                  className={`py-2 px-1 rounded-xl font-mono text-center border cursor-pointer transition-all flex flex-col items-center justify-center ${
                    audiogramConfig.aspectRatio === ratio.id
                      ? "bg-[#F5D77F] text-black border-[#F5D77F] shadow-xs font-black"
                      : "bg-[#18181B] text-[#A1A1AA] border-white/10 hover:text-white hover:border-white/20"
                  }`}
                >
                  <span className="text-xs font-bold leading-tight">{ratio.label}</span>
                  <span className={`text-[8px] uppercase tracking-wider ${audiogramConfig.aspectRatio === ratio.id ? "text-black/80 font-bold" : "text-[#71717A]"}`}>
                    {ratio.tag}
                  </span>
                </button>
              ))}
            </div>
          </div>

        </div>

        {/* Right Column: Customizer Tabs (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          
          {/* ─────────────────────────────────────────────────────────────
              3. CUSTOM PHOTO & COVER ART STUDIO (อัปโหลดรูปตัวเองใส่ได้)
          ───────────────────────────────────────────────────────────── */}
          <div className="p-4 rounded-xl border border-white/10 bg-[#09090B] space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-sans text-xs font-extrabold text-white uppercase flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#F5D77F]" />
                CUSTOM PHOTO & COVER ART STUDIO (อัปโหลดรูปตัวเอง)
              </h4>
              <span className="font-mono text-[9px] text-[#A1A1AA]">PNG / JPG / WEBP / GIF</span>
            </div>

            {/* Drag & Drop / Click Upload Box */}
            <div
              onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true); }}
              onDragLeave={() => setIsDraggingOver(false)}
              onDrop={handleDrop}
              className={`relative rounded-xl border-2 border-dashed p-4 flex flex-col items-center justify-center text-center transition-all ${
                isDraggingOver
                  ? "border-[#F5D77F] bg-[#F5D77F]/10 scale-[0.99]"
                  : artConfig.imageUrl
                    ? "border-emerald-500/50 bg-[#141417]"
                    : "border-white/20 bg-[#18181B] hover:border-[#D4AF37]/50"
              }`}
            >
              {artConfig.imageUrl ? (
                <div className="w-full flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <img 
                      src={artConfig.imageUrl} 
                      alt="Cover Preview" 
                      className="w-14 h-14 rounded-lg object-cover border border-white/20 shadow-md"
                    />
                    <div className="text-left">
                      <span className="font-sans text-xs font-bold text-white block">รูปปกของคุณถูกโหลดแล้ว</span>
                      <span className="font-mono text-[10px] text-emerald-400">✓ Active Custom Artwork</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="px-3 py-1.5 rounded-lg bg-[#27272A] hover:bg-[#3F3F46] text-white font-mono text-[10px] font-bold uppercase cursor-pointer transition-all border border-white/10">
                      เปลี่ยนรูปใหม่
                      <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                    </label>
                    <button
                      onClick={handleRemoveImage}
                      className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 border border-rose-500/40 text-rose-300 cursor-pointer transition-all"
                      title="ลบรูปออก"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <label className="cursor-pointer w-full py-3 flex flex-col items-center gap-2">
                  <div className="w-12 h-12 rounded-full bg-[#141417] border border-white/10 flex items-center justify-center text-[#F5D77F]">
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="font-sans text-xs font-bold text-white block">
                      คลิกเพื่อเลือกไฟล์รูปภาพ หรือลากรูปมาวางที่นี่
                    </span>
                    <span className="font-mono text-[10px] text-[#A1A1AA] mt-0.5 block">
                      รองรับทุกอัตราส่วนภาพ (ระบบจะจัดสัดส่วนและเบลอพื้นหลังให้อัตโนมัติ)
                    </span>
                  </div>
                  <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                </label>
              )}
            </div>

            {/* Photo Fit Mode & Overlay Controls */}
            {artConfig.imageUrl && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10 font-mono text-xs">
                
                {/* Image Fit Mode */}
                <div>
                  <span className="text-[10px] text-[#A1A1AA] block mb-1.5">รูปแบบการจัดวางรูป (FIT MODE):</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "cover", label: "Cover (เต็มจอ)" },
                      { id: "contain", label: "Contain (พอดี)" },
                      { id: "framed", label: "Framed (กรอบ 3D)" },
                    ].map(mode => (
                      <button
                        key={mode.id}
                        onClick={() => setArtConfig(prev => ({ ...prev, imageFit: mode.id as ImageFitMode }))}
                        className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border text-center cursor-pointer transition-all ${
                          artConfig.imageFit === mode.id
                            ? "bg-[#F5D77F] text-black border-[#F5D77F]"
                            : "bg-[#18181B] text-[#A1A1AA] border-white/10 hover:text-white"
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dark Overlay Slider */}
                <div>
                  <div className="flex items-center justify-between text-[10px] text-[#A1A1AA] mb-1.5">
                    <span>ความมืดพื้นหลัง (ให้อ่านคลื่นเสียงง่ายขึ้น):</span>
                    <span className="text-white font-bold">{Math.round((artConfig.overlayDarkness ?? 0.35) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.9}
                    step={0.05}
                    value={artConfig.overlayDarkness ?? 0.35}
                    onChange={(e) => setArtConfig(prev => ({ ...prev, overlayDarkness: Number(e.target.value) }))}
                    className="w-full accent-[#F5D77F] cursor-pointer"
                  />
                </div>

              </div>
            )}
          </div>

          {/* ─────────────────────────────────────────────────────────────
              2. 4 HARMONIZED AUDIO-REACTIVE BAR VISUALIZER MODES
          ───────────────────────────────────────────────────────────── */}
          <div className="p-4 rounded-xl border border-white/10 bg-[#09090B] space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-sans text-xs font-extrabold text-white uppercase flex items-center gap-2">
                <Radio className="w-4 h-4 text-[#F5D77F]" />
                AUDIO-REACTIVE BAR VISUALIZER (คลื่นเสียงแท่งทั้ง 4 แบบ)
              </h4>
              <span className="font-mono text-[9px] text-[#A1A1AA]">4 DYNAMIC BAR ARCHITECTURES</span>
            </div>

            {/* Waveform Layout Switcher (All 4 are distinct variations of vertical dynamic bars) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: "bars", name: "Dynamic Bars", desc: "แท่งไดนามิกมาตรฐาน" },
                { id: "mirror_bars", name: "Mirror Bars", desc: "แท่งคู่สะท้อนสมมาตร" },
                { id: "dense_bars", name: "Dense + Peak", desc: "แท่งละเอียด+จุดยอดลอย" },
                { id: "segmented_bars", name: "Digital LED", desc: "แท่งไฟแอลอีดีบล็อก" }
              ].map(layout => (
                <button
                  key={layout.id}
                  onClick={() => setAudiogramConfig(prev => ({ ...prev, layout: layout.id as AudiogramLayout }))}
                  className={`p-2.5 rounded-xl font-mono text-left border cursor-pointer transition-all ${
                    audiogramConfig.layout === layout.id
                      ? "bg-[#18181B] border-[#F5D77F] shadow-xs"
                      : "bg-[#09090B] border-white/10 hover:border-white/20"
                  }`}
                >
                  <span className={`text-[11px] font-bold block ${audiogramConfig.layout === layout.id ? "text-[#F5D77F]" : "text-white"}`}>
                    {layout.name}
                  </span>
                  <span className="text-[9px] text-[#A1A1AA] block mt-0.5">
                    {layout.desc}
                  </span>
                </button>
              ))}
            </div>

            {/* WAVEFORM GLOW & INTENSITY CONTROLS (ปรับระดับ จางฟุ้ง - คมเข้ม) */}
            <div className="p-3 rounded-xl bg-[#141417] border border-white/10 space-y-3">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="text-[#F5D77F] font-bold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  ปรับระดับความจางฟุ้ง ↔ คมเข้ม (GLOW BLOOM & OPACITY DENSITY)
                </span>
                <span className="text-[10px] text-[#A1A1AA]">
                  ความทึบ {Math.round((audiogramConfig.waveOpacity ?? 0.95) * 100)}% | ฟุ้ง {audiogramConfig.glowIntensity ?? 14}px
                </span>
              </div>

              {/* Dual Sliders: 1. Glow Diffusion (จางฟุ้ง), 2. Line Opacity (คมเข้ม) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
                
                {/* 1. Glow & Bloom Diffusion Slider */}
                <div className="p-2 rounded-lg bg-[#09090B] border border-white/5 space-y-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-[#A1A1AA]">รัศมีความฟุ้ง (GLOW BLOOM):</span>
                    <span className="text-[#F5D77F] font-bold">
                      {(audiogramConfig.glowIntensity ?? 14) === 0 ? "0px (คมกริบ)" : `${audiogramConfig.glowIntensity ?? 14}px (ฟุ้งละมุน)`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={35}
                    step={1}
                    value={audiogramConfig.glowIntensity ?? 14}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setAudiogramConfig(prev => ({
                        ...prev,
                        glowIntensity: val,
                        glowEffect: val > 0
                      }));
                    }}
                    className="w-full accent-[#F5D77F] cursor-pointer"
                  />
                  <div className="flex justify-between text-[9px] text-[#71717A]">
                    <span>0px คมชัด</span>
                    <span>15px โกลว์</span>
                    <span>35px ฟุ้งจัด</span>
                  </div>
                </div>

                {/* 2. Waveform Opacity / Density Slider */}
                <div className="p-2 rounded-lg bg-[#09090B] border border-white/5 space-y-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-[#A1A1AA]">ความเข้ม/ทึบแสง (OPACITY):</span>
                    <span className="text-[#F5D77F] font-bold">
                      {Math.round((audiogramConfig.waveOpacity ?? 0.95) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.15}
                    max={1.0}
                    step={0.05}
                    value={audiogramConfig.waveOpacity ?? 0.95}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setAudiogramConfig(prev => ({ ...prev, waveOpacity: val }));
                    }}
                    className="w-full accent-[#D4AF37] cursor-pointer"
                  />
                  <div className="flex justify-between text-[9px] text-[#71717A]">
                    <span>15% จางโปร่ง</span>
                    <span>60% ปานกลาง</span>
                    <span>100% เข้มทึบ</span>
                  </div>
                </div>

              </div>

              {/* 4 Quick Intensity Presets */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/5 font-mono text-[10px]">
                <span className="text-[#A1A1AA]">โหมดด่วน:</span>
                
                <button
                  type="button"
                  onClick={() => setAudiogramConfig(prev => ({ ...prev, waveOpacity: 0.55, glowIntensity: 26, glowEffect: true }))}
                  className="px-2 py-0.5 rounded bg-[#09090B] hover:bg-[#27272A] border border-white/10 text-white cursor-pointer transition-all"
                >
                  🌫️ จางฟุ้งละมุน (Soft Haze)
                </button>

                <button
                  type="button"
                  onClick={() => setAudiogramConfig(prev => ({ ...prev, waveOpacity: 0.85, glowIntensity: 16, glowEffect: true }))}
                  className="px-2 py-0.5 rounded bg-[#09090B] hover:bg-[#27272A] border border-white/10 text-white cursor-pointer transition-all"
                >
                  ✨ โกลว์นีออน (Neon Bloom)
                </button>

                <button
                  type="button"
                  onClick={() => setAudiogramConfig(prev => ({ ...prev, waveOpacity: 1.0, glowIntensity: 0, glowEffect: false }))}
                  className="px-2 py-0.5 rounded bg-[#09090B] hover:bg-[#27272A] border border-white/10 text-white cursor-pointer transition-all"
                >
                  🎯 คมชัดเข้ม (Solid Sharp)
                </button>

                <button
                  type="button"
                  onClick={() => setAudiogramConfig(prev => ({ ...prev, waveOpacity: 0.95, glowIntensity: 12, glowEffect: true }))}
                  className="px-2 py-0.5 rounded bg-[#09090B] hover:bg-[#27272A] border border-[#F5D77F]/30 text-[#F5D77F] cursor-pointer transition-all"
                >
                  🌓 สมดุลสตูดิโอ (Default)
                </button>
              </div>
            </div>

            {/* Quick Color Swatches & Display Toggles */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10 font-mono text-xs">
              <div className="flex items-center gap-2">
                <span className="text-[#A1A1AA] text-[10px]">สีคลื่นเสียง:</span>
                {["#F5D77F", "#10B981", "#06B6D4", "#A855F7", "#F59E0B", "#F43F5E", "#FFFFFF"].map(c => (
                  <button
                    key={c}
                    onClick={() => {
                      setAudiogramConfig(prev => ({ ...prev, barColor: c, timelineColor: c }));
                      setArtConfig(prev => ({ ...prev, accentColor: c }));
                    }}
                    className="w-5 h-5 rounded-full border border-white/40 cursor-pointer transition-transform hover:scale-110"
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>

              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer text-[#A1A1AA] text-[10px]">
                  <input
                    type="checkbox"
                    checked={audiogramConfig.glowEffect}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setAudiogramConfig(prev => ({
                        ...prev,
                        glowEffect: checked,
                        glowIntensity: checked ? (prev.glowIntensity && prev.glowIntensity > 0 ? prev.glowIntensity : 14) : 0
                      }));
                    }}
                    className="accent-[#D4AF37]"
                  />
                  <span>NEON GLOW</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer text-[#A1A1AA] text-[10px]">
                  <input
                    type="checkbox"
                    checked={audiogramConfig.showTitle}
                    onChange={(e) => setAudiogramConfig(prev => ({ ...prev, showTitle: e.target.checked }))}
                    className="accent-[#D4AF37]"
                  />
                  <span>SHOW TITLE</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer text-[#A1A1AA] text-[10px]">
                  <input
                    type="checkbox"
                    checked={audiogramConfig.showTimer}
                    onChange={(e) => setAudiogramConfig(prev => ({ ...prev, showTimer: e.target.checked }))}
                    className="accent-[#D4AF37]"
                  />
                  <span>SHOW TIMECODE</span>
                </label>
              </div>
            </div>

            {/* BASS BEAT SYNC & SHAKE ENGINE (ซิงก์จังหวะเบสกระตุกตามเสียง + ปรับความนุ่มนวล) */}
            <div className="p-3 rounded-xl bg-[#141417] border border-[#F5D77F]/30 space-y-3">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="text-[#F5D77F] font-bold flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-[#F5D77F]" />
                    ซิงก์จังหวะเบสกระตุก (BASS BEAT SYNC & SHAKE)
                  </span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 font-bold">
                    SUB-BASS 20-140Hz
                  </span>
                </div>
                <label className="flex items-center gap-1.5 cursor-pointer text-[#F5D77F] text-[10px] font-bold">
                  <input
                    type="checkbox"
                    checked={audiogramConfig.bassShakeEnabled ?? true}
                    onChange={(e) => setAudiogramConfig(prev => ({ ...prev, bassShakeEnabled: e.target.checked }))}
                    className="accent-[#F5D77F]"
                  />
                  <span>เปิดระบบกระตุก</span>
                </label>
              </div>

              {/* Sliders: Punch Intensity + Smoothness Damping */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
                {/* 1. Bass Impact / Shake Intensity */}
                <div className="p-2.5 rounded-lg bg-[#09090B] border border-white/5 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-[#A1A1AA]">แรงกระตุกตามเสียงเบส (IMPACT):</span>
                    <span className="text-[#F5D77F] font-bold">
                      {(audiogramConfig.bassShakeIntensity ?? 45)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    disabled={!(audiogramConfig.bassShakeEnabled ?? true)}
                    value={audiogramConfig.bassShakeIntensity ?? 45}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setAudiogramConfig(prev => ({ ...prev, bassShakeIntensity: val }));
                    }}
                    className="w-full accent-[#F5D77F] cursor-pointer disabled:opacity-40"
                  />
                  <div className="flex justify-between text-[9px] text-[#71717A]">
                    <span>0% ปิดสั่น</span>
                    <span>45% สมดุลพอดี</span>
                    <span>100% กระแทกดุดัน</span>
                  </div>
                </div>

                {/* 2. Bass Smoothness / Damping Envelope */}
                <div className="p-2.5 rounded-lg bg-[#09090B] border border-white/5 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-[#A1A1AA]">ระดับความนุ่มนวล (SMOOTHNESS):</span>
                    <span className="text-[#F5D77F] font-bold">
                      {(audiogramConfig.bassSmoothness ?? 50)}% {((audiogramConfig.bassSmoothness ?? 50) > 70 ? "(นุ่มพริ้ว)" : (audiogramConfig.bassSmoothness ?? 50) < 30 ? "(คมกระชับ)" : "(สมดุล)")}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    disabled={!(audiogramConfig.bassShakeEnabled ?? true)}
                    value={audiogramConfig.bassSmoothness ?? 50}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setAudiogramConfig(prev => ({ ...prev, bassSmoothness: val }));
                    }}
                    className="w-full accent-[#D4AF37] cursor-pointer disabled:opacity-40"
                  />
                  <div className="flex justify-between text-[9px] text-[#71717A]">
                    <span>0% คมชัดกระชับ</span>
                    <span>50% สมดุลธรรมชาติ</span>
                    <span>100% นุ่มละมุนพริ้ว</span>
                  </div>
                </div>
              </div>

              {/* Zero Audio Degradation Assurance Note */}
              <div className="flex items-center gap-2 pt-1 border-t border-white/5 text-[9.5px] font-mono text-[#A1A1AA]">
                <span className="text-emerald-400 font-bold">🛡️ ZERO AUDIO IMPACT:</span>
                <span>การกระตุกทำงานบน Matrix กล้องใน Canvas 2D เท่านั้น คลื่นเสียงและไฟล์มาสเตอร์ 24-bit บริสุทธิ์ 100% ไม่ถูกดัดแปลง</span>
              </div>
            </div>
          </div>

          {/* Section 4: Album Metadata & Audiophile Stamp Badges */}
          <div className="p-4 rounded-xl border border-white/10 bg-[#09090B] space-y-3">
            <h4 className="font-sans text-xs font-extrabold text-white uppercase flex items-center gap-2">
              <Type className="w-4 h-4 text-[#F5D77F]" />
              ALBUM METADATA & AUDIOPHILE BADGES
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
              <div>
                <label className="text-[10px] text-[#A1A1AA] block mb-1">TRACK TITLE</label>
                <input
                  type="text"
                  placeholder="เว้นว่างไว้หากไม่ต้องการแสดงชื่อเพลง"
                  value={artConfig.trackTitle}
                  onChange={(e) => setArtConfig(prev => ({ ...prev, trackTitle: e.target.value }))}
                  className="w-full bg-[#18181B] border border-white/10 focus:border-[#D4AF37] text-white placeholder:text-zinc-600 px-3 py-1.5 rounded-lg outline-none font-sans"
                />
              </div>

              <div>
                <label className="text-[10px] text-[#A1A1AA] block mb-1">ARTIST / PRODUCER</label>
                <input
                  type="text"
                  placeholder="เว้นว่างไว้หากไม่ต้องการแสดงชื่อศิลปิน"
                  value={artConfig.artistName}
                  onChange={(e) => setArtConfig(prev => ({ ...prev, artistName: e.target.value }))}
                  className="w-full bg-[#18181B] border border-white/10 focus:border-[#D4AF37] text-white placeholder:text-zinc-600 px-3 py-1.5 rounded-lg outline-none font-sans"
                />
              </div>

              <div>
                <label className="text-[10px] text-[#A1A1AA] block mb-1">RECORD LABEL</label>
                <input
                  type="text"
                  placeholder="เว้นว่างไว้หากไม่ต้องการแสดงค่ายเพลง"
                  value={artConfig.recordLabel}
                  onChange={(e) => setArtConfig(prev => ({ ...prev, recordLabel: e.target.value }))}
                  className="w-full bg-[#18181B] border border-white/10 focus:border-[#D4AF37] text-white placeholder:text-zinc-600 px-3 py-1.5 rounded-lg outline-none font-sans"
                />
              </div>

              <div>
                <label className="text-[10px] text-[#A1A1AA] block mb-1">AUDIOPHILE STAMP BADGE</label>
                <select
                  value={artConfig.badge}
                  onChange={(e) => setArtConfig(prev => ({ ...prev, badge: e.target.value as BadgeType }))}
                  className="w-full bg-[#18181B] border border-white/10 focus:border-[#D4AF37] text-white px-3 py-1.5 rounded-lg outline-none"
                >
                  <option value="HI_RES_LOSSLESS">HI-RES 24-BIT / 96kHz LOSSLESS</option>
                  <option value="PARENTAL_ADVISORY">PARENTAL ADVISORY EXPLICIT</option>
                  <option value="DOLBY_ATMOS">SPATIAL DOLBY ATMOS MASTER</option>
                  <option value="MASTER_AUDIO">ZERODAY (ZFM) CERTIFIED MASTER</option>
                  <option value="NONE">NO BADGE (CLEAN COVER)</option>
                </select>
              </div>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
