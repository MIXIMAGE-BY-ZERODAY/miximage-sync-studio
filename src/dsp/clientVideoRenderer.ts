/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Muxer, ArrayBufferTarget } from "mp4-muxer";
import { 
  CoverArtConfig, 
  AudiogramConfig, 
  BadgeType, 
  AspectRatio 
} from "../types";

/**
 * Checks if the browser natively supports WebCodecs (VideoEncoder and VideoFrame)
 */
export function isWebCodecsSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof (window as any).VideoEncoder !== "undefined" &&
    typeof (window as any).VideoFrame !== "undefined"
  );
}

/**
 * Calculates Full HD export dimensions (standard even dimensions for H.264 WebCodecs)
 */
export function getVideoDimensions(aspectRatio: AspectRatio): { width: number; height: number } {
  switch (aspectRatio) {
    case "9:16":
      return { width: 1080, height: 1920 };
    case "16:9":
      return { width: 1920, height: 1080 };
    case "4:5":
      return { width: 1080, height: 1350 };
    case "5:4":
      return { width: 1350, height: 1080 };
    case "2:3":
      return { width: 1080, height: 1620 };
    case "3:2":
      return { width: 1620, height: 1080 };
    case "1:1":
    default:
      return { width: 1080, height: 1080 };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// FAST REAL FFT ENGINE FOR OFFLINE SPECTRUM ANALYSIS (512-point Radix-2)
// ─────────────────────────────────────────────────────────────────────────────
const FFT_SIZE = 512;
const HALF_FFT = FFT_SIZE / 2; // 256 frequency bins
const HANN_WINDOW = new Float32Array(FFT_SIZE);
for (let i = 0; i < FFT_SIZE; i++) {
  HANN_WINDOW[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1)));
}

/**
 * Computes frequency magnitudes for audio samples around centerIdx,
 * normalized to 0-255 matching Web Audio API AnalyserNode standards.
 */
export function computeByteFrequencies(
  samples: Float32Array,
  centerIdx: number,
  outputBins: Uint8Array,
  smoothingBins?: Float32Array
) {
  const re = new Float32Array(FFT_SIZE);
  const im = new Float32Array(FFT_SIZE);
  const start = centerIdx - HALF_FFT;

  for (let i = 0; i < FFT_SIZE; i++) {
    const idx = start + i;
    const s = (idx >= 0 && idx < samples.length) ? samples[idx] : 0;
    re[i] = s * HANN_WINDOW[i];
    im[i] = 0;
  }

  // Bit reversal permutation
  let j = 0;
  for (let i = 0; i < FFT_SIZE - 1; i++) {
    if (i < j) {
      const tr = re[i]; re[i] = re[j]; re[j] = tr;
      const ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
    let k = FFT_SIZE >> 1;
    while (k <= j) {
      j -= k;
      k >>= 1;
    }
    j += k;
  }

  // Cooley-Tukey butterfly passes
  for (let len = 2; len <= FFT_SIZE; len <<= 1) {
    const halfLen = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wStepR = Math.cos(angle);
    const wStepI = Math.sin(angle);

    for (let i = 0; i < FFT_SIZE; i += len) {
      let wR = 1;
      let wI = 0;
      for (let k = 0; k < halfLen; k++) {
        const uR = re[i + k];
        const uI = im[i + k];
        const vR = re[i + k + halfLen] * wR - im[i + k + halfLen] * wI;
        const vI = re[i + k + halfLen] * wI + im[i + k + halfLen] * wR;

        re[i + k] = uR + vR;
        im[i + k] = uI + vI;
        re[i + k + halfLen] = uR - vR;
        im[i + k + halfLen] = uI - vI;

        const nextWR = wR * wStepR - wI * wStepI;
        wI = wR * wStepI + wI * wStepR;
        wR = nextWR;
      }
    }
  }

  // Convert magnitudes to decibels (-100 dB to -30 dB mapped to 0-255)
  const minDb = -100;
  const maxDb = -30;
  const range = maxDb - minDb;
  const scale = 255 / range;
  const count = Math.min(outputBins.length, HALF_FFT);

  for (let k = 0; k < count; k++) {
    const mag = Math.sqrt(re[k] * re[k] + im[k] * im[k]) / FFT_SIZE;
    const db = mag > 1e-6 ? 20 * Math.log10(mag) : -120;
    let val = Math.max(0, Math.min(255, Math.round((db - minDb) * scale)));

    if (smoothingBins) {
      smoothingBins[k] = smoothingBins[k] * 0.75 + val * 0.25;
      val = Math.round(smoothingBins[k]);
    }
    outputBins[k] = val;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// UNIVERSAL FRAME DRAWING ENGINE (Exact 1080p Visualizer Rendering)
// ─────────────────────────────────────────────────────────────────────────────
export interface DrawFrameOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  dataArray: Uint8Array;
  peakHold: number[];
  artConfig: CoverArtConfig;
  audiogramConfig: AudiogramConfig;
  angle: number;
  currentTime: number;
  duration: number;
  bgCanvasOrImage: HTMLCanvasElement | HTMLImageElement | null;
  timeText?: string;
}

export function renderVisualizerFrame(opts: DrawFrameOptions) {
  const {
    ctx,
    width: w,
    height: h,
    dataArray,
    peakHold,
    artConfig,
    audiogramConfig,
    angle,
    bgCanvasOrImage,
    timeText
  } = opts;

  // 1. Clear Frame
  ctx.clearRect(0, 0, w, h);

  // 1.5 Calculate Sub-Bass Energy (20 Hz - 140 Hz) for Beat-Reactive Visual Shake & Pulse
  // Note: Audio waveform and output stream are 100% UNTOUCHED (Zero Distortion).
  // Only the canvas camera/zoom matrix is dynamically driven by the bass transients.
  const isBassShake = audiogramConfig.bassShakeEnabled ?? true;
  const shakeIntensity = (audiogramConfig.bassShakeIntensity ?? 45) / 100;
  const smoothness = (audiogramConfig.bassSmoothness ?? 50) / 100;

  const b0 = dataArray[0] || 0;
  const b1 = dataArray[1] || 0;
  const b2 = dataArray[2] || 0;
  const b3 = dataArray[3] || 0;
  const rawBass = (b0 * 1.5 + b1 * 1.2 + b2 * 1.0 + b3 * 0.7) / (4.4 * 255);

  ctx.save();
  if (isBassShake && shakeIntensity > 0) {
    const effectivePulse = Math.min(1.0, rawBass * (1.1 - smoothness * 0.25));
    const zoomScale = 1.0 + (effectivePulse * shakeIntensity * 0.045);
    const shakeX = Math.sin(angle * 42) * (effectivePulse * shakeIntensity * 5.0);
    const shakeY = Math.cos(angle * 32) * (effectivePulse * shakeIntensity * 5.0);

    ctx.translate(w * 0.5 + shakeX, h * 0.5 + shakeY);
    ctx.scale(zoomScale, zoomScale);
    ctx.translate(-w * 0.5, -h * 0.5);
  }

  // 2. Draw Background
  if (bgCanvasOrImage) {
    ctx.drawImage(bgCanvasOrImage, 0, 0, w, h);
  } else {
    // Procedural luxury mesh
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, artConfig.bgGradientStart || "#18181B");
    grad.addColorStop(0.6, artConfig.bgGradientEnd || "#09090B");
    grad.addColorStop(1, "#030406");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(245, 215, 127, 0.05)";
    ctx.lineWidth = 1;
    const gridSize = 40;
    for (let x = 0; x < w; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }

  // 3. Procedural animated aura if no custom photo
  if (!artConfig.imageUrl) {
    const cx = w * 0.5 + Math.sin(angle) * (w * 0.15);
    const cy = h * 0.45 + Math.cos(angle * 0.8) * (h * 0.15);
    const radialGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, w * 0.55);
    radialGrad.addColorStop(0, `${artConfig.accentColor}44`);
    radialGrad.addColorStop(0.6, `${artConfig.accentColor}11`);
    radialGrad.addColorStop(1, "transparent");
    ctx.fillStyle = radialGrad;
    ctx.fillRect(0, 0, w, h);
  }

  // 4. Render Audiogram Waveform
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

  // STYLE 1: Dynamic Equalizer Bars
  if (normLayout === "bars" || normLayout === "wave") {
    const barCount = audiogramConfig.barCount || 64;
    const totalW = w * 0.84;
    const barWidth = totalW / barCount;
    const startX = w * 0.08;
    const baseY = h * 0.68;
    const maxBarHeight = h * 0.24;

    const barGrad = ctx.createLinearGradient(0, baseY - maxBarHeight, 0, baseY);
    barGrad.addColorStop(0, "#FFFFFF");
    barGrad.addColorStop(0.25, waveColor);
    barGrad.addColorStop(1, `${waveColor}33`);
    ctx.fillStyle = barGrad;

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

    // Subtle reflection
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
  // STYLE 2: Mirror Symmetrical Double Bars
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
  // STYLE 3: Dense Harmonic Spectrum Bars + Floating Peak Dots
  else if (normLayout === "dense_bars" || normLayout === "spectrum") {
    const barCount = 84;
    const totalW = w * 0.86;
    const barWidth = totalW / barCount;
    const startX = w * 0.07;
    const baseY = h * 0.70;
    const maxBarHeight = h * 0.26;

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

      if (barHeight >= (peakHold[i] || 0)) {
        peakHold[i] = barHeight;
      } else {
        peakHold[i] = Math.max(3, (peakHold[i] || 0) - 1.2);
      }

      const x = startX + i * barWidth;
      ctx.rect(x, baseY - barHeight, bw, barHeight);
    }
    ctx.fill();

    // Floating peak dots
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    for (let i = 0; i < barCount; i++) {
      const x = startX + i * barWidth;
      const peakY = baseY - (peakHold[i] || 3) - 3;
      ctx.rect(x, peakY, bw, 2);
    }
    ctx.fill();
    ctx.restore();
  }
  // STYLE 4: Digital Segmented LED Block Bars
  else if (normLayout === "segmented_bars") {
    const barCount = 48;
    const totalW = w * 0.84;
    const barWidth = totalW / barCount;
    const startX = w * 0.08;
    const baseY = h * 0.69;
    const numSegments = 16;
    const segHeight = Math.max(4, Math.round(h * 0.007));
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

  // 5. Render Bottom Scrim Gradient (Only when details or badge are provided)
  const trimmedTitle = artConfig.trackTitle.trim();
  const trimmedArtist = artConfig.artistName.trim();
  const trimmedLabel = artConfig.recordLabel.trim();
  const hasAnyText = Boolean(
    audiogramConfig.showTitle && (trimmedTitle || trimmedArtist || trimmedLabel)
  );

  if (hasAnyText || artConfig.badge !== "NONE") {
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

  const fitText = (text: string, maxWidth: number) => {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let truncated = text;
    while (truncated.length > 3 && ctx.measureText(truncated + "...").width > maxWidth) {
      truncated = truncated.slice(0, -1);
    }
    return truncated + "...";
  };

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

  // 6. Typography (Only render non-empty fields; no releaseYear / 2026)
  if (audiogramConfig.showTitle) {
    if (trimmedTitle) {
      const titleFontSize = Math.round(Math.min(28, Math.max(18, w * 0.038)));
      ctx.font = `bold ${titleFontSize}px sans-serif`;
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "left";
      ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
      ctx.shadowBlur = 10;
      const displayTitle = fitText(trimmedTitle.toUpperCase(), contentWidth);
      ctx.fillText(displayTitle, padX, titleY);
    }

    if (trimmedArtist) {
      const artistFontSize = Math.round(Math.min(16, Math.max(12, w * 0.022)));
      ctx.font = `600 ${artistFontSize}px monospace`;
      ctx.fillStyle = artConfig.accentColor || "#F5D77F";
      ctx.textAlign = "left";
      ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
      ctx.shadowBlur = 6;
      const displayArtist = fitText(trimmedArtist.toUpperCase(), contentWidth);
      ctx.fillText(displayArtist, padX, artistY);
    }

    if (trimmedLabel) {
      const labelFontSize = Math.round(Math.min(12, Math.max(9, w * 0.016)));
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

  // 7. Audiophile Audio Badge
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

  // 8. Dynamic Timecode Badge
  if (audiogramConfig.showTimer && timeText) {
    ctx.fillStyle = "rgba(9, 9, 11, 0.85)";
    ctx.strokeStyle = `${artConfig.accentColor || "#F5D77F"}66`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(w * 0.08, h * 0.08, 185, 28, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = artConfig.accentColor || "#F5D77F";
    ctx.beginPath();
    ctx.arc(w * 0.08 + 14, h * 0.08 + 14, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "left";
    ctx.fillText(timeText, w * 0.08 + 26, h * 0.08 + 17.5);
  }

  // Restore the bass shake / camera zoom matrix context
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
// HIGH-SPEED CLIENT-SIDE HARDWARE 60 FPS MP4 EXPORT ENGINE
// ─────────────────────────────────────────────────────────────────────────────
export interface ExportVideoWebCodecsOptions {
  audioBuffer: AudioBuffer;
  artConfig: CoverArtConfig;
  audiogramConfig: AudiogramConfig;
  bgCanvasOrImage: HTMLCanvasElement | HTMLImageElement | null;
  mode: "teaser" | "full";
  startTime: number;
  duration: number;
  fps?: number;
  onProgress: (percent: number, status: string) => void;
}

/**
 * Resamples an AudioBuffer to targetSampleRate if needed via OfflineAudioContext
 */
async function ensureStandardSampleRate(
  buffer: AudioBuffer,
  targetRate: number = 48000
): Promise<AudioBuffer> {
  if (buffer.sampleRate === targetRate) return buffer;
  const offlineCtx = new OfflineAudioContext(
    buffer.numberOfChannels,
    Math.ceil(buffer.duration * targetRate),
    targetRate
  );
  const source = offlineCtx.createBufferSource();
  source.buffer = buffer;
  source.connect(offlineCtx.destination);
  source.start(0);
  return await offlineCtx.startRendering();
}

/**
 * Renders a full 1080p 60.00 FPS MP4 video offline using GPU WebCodecs + mp4-muxer.
 * Completely immune to 413 network limits and produces 0 dropped frames.
 */
export async function renderVideoWebCodecs(
  opts: ExportVideoWebCodecsOptions
): Promise<{ blob: Blob; filename: string; duration: number }> {
  const {
    audioBuffer,
    artConfig,
    audiogramConfig,
    bgCanvasOrImage,
    mode,
    startTime,
    duration,
    fps = 60,
    onProgress
  } = opts;

  if (!isWebCodecsSupported()) {
    throw new Error("เบราว์เซอร์ของคุณไม่รองรับ WebCodecs กรุณาใช้ Google Chrome, Microsoft Edge หรือ Safari เวอร์ชันล่าสุด");
  }

  const { width: renderWidth, height: renderHeight } = getVideoDimensions(audiogramConfig.aspectRatio);

  onProgress(2, "กำลังเตรียมพร้อมชิปเข้ารหัสฮาร์ดแวร์ GPU (WebCodecs)...");

  // 1. Prepare Audio at 48 kHz standard for AAC
  let preparedAudio = audioBuffer;
  const targetSampleRate = 48000;
  if (audioBuffer.sampleRate !== targetSampleRate) {
    onProgress(5, "กำลังปรับอัตราสุ่มสัญญาณเสียงเป็น 48 kHz...");
    preparedAudio = await ensureStandardSampleRate(audioBuffer, targetSampleRate);
  }

  // 2. Check AudioEncoder support
  let hasAudioEncoder = false;
  let audioEncoder: any = null;
  if (typeof (window as any).AudioEncoder !== "undefined") {
    try {
      const audioCheck = await (window as any).AudioEncoder.isConfigSupported({
        codec: "mp4a.40.2",
        numberOfChannels: 2,
        sampleRate: targetSampleRate,
        bitrate: 256_000
      });
      hasAudioEncoder = !!audioCheck.supported;
    } catch (_) {
      hasAudioEncoder = false;
    }
  }

  // 3. Configure Muxer
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: {
      codec: "avc",
      width: renderWidth,
      height: renderHeight,
      frameRate: fps
    },
    audio: hasAudioEncoder ? {
      codec: "aac",
      numberOfChannels: 2,
      sampleRate: targetSampleRate
    } : undefined,
    fastStart: "in-memory",
    firstTimestampBehavior: "offset"
  });

  // 4. Configure VideoEncoder (H.264 Level 4.2 / 5.1 for 1080p 60fps support + software fallback)
  const candidateCodecs = [
    "avc1.64002a", // High Profile Level 4.2 (1080p @ 60 FPS standard)
    "avc1.4d002a", // Main Profile Level 4.2 (1080p @ 60 FPS wide compatibility)
    "avc1.42002a", // Baseline Profile Level 4.2
    "avc1.640033", // High Profile Level 5.1
    "avc1.640028", // High Profile Level 4.0 (1080p @ 30 FPS)
    "avc1.42001f"  // Baseline Profile Level 3.1
  ];
  let selectedVideoConfig: any = {
    codec: "avc1.4d002a",
    width: renderWidth,
    height: renderHeight,
    bitrate: fps >= 60 ? 8_000_000 : 6_000_000,
    framerate: fps
  };

  let foundSupportedConfig = false;
  for (const accel of ["prefer-hardware", "no-preference", "prefer-software"]) {
    if (foundSupportedConfig) break;
    for (const c of candidateCodecs) {
      try {
        const cfg: any = {
          codec: c,
          width: renderWidth,
          height: renderHeight,
          bitrate: fps >= 60 ? 8_000_000 : 6_000_000,
          framerate: fps,
          hardwareAcceleration: accel
        };
        const check = await (window as any).VideoEncoder.isConfigSupported(cfg);
        if (check && check.supported) {
          selectedVideoConfig = check.config || cfg;
          foundSupportedConfig = true;
          break;
        }
      } catch (_) {}
    }
  }

  let encoderError: any = null;
  const videoEncoder = new (window as any).VideoEncoder({
    output: (chunk: any, meta: any) => muxer.addVideoChunk(chunk, meta),
    error: (e: any) => {
      console.error("WebCodecs VideoEncoder error:", e);
      encoderError = e;
    }
  });

  videoEncoder.configure(selectedVideoConfig);

  // 5. Encode Audio Track if supported (with bounded queue backpressure so long tracks never overflow)
  if (hasAudioEncoder) {
    try {
      onProgress(8, "กำลังประมวลผลเสียงระดับสตูดิโอ 256 kbps AAC...");
      audioEncoder = new (window as any).AudioEncoder({
        output: (chunk: any, meta: any) => muxer.addAudioChunk(chunk, meta),
        error: (e: any) => console.warn("WebCodecs AudioEncoder warning:", e)
      });

      audioEncoder.configure({
        codec: "mp4a.40.2",
        numberOfChannels: 2,
        sampleRate: targetSampleRate,
        bitrate: 256_000
      });

      const CHUNK_SIZE = 4096;
      const c0 = preparedAudio.getChannelData(0);
      const c1 = preparedAudio.numberOfChannels > 1 ? preparedAudio.getChannelData(1) : c0;
      const startSample = Math.floor(startTime * targetSampleRate);
      const totalAudioSamples = Math.floor(duration * targetSampleRate);

      for (let offset = 0; offset < totalAudioSamples; offset += CHUNK_SIZE) {
        if (audioEncoder.state === "closed") break;
        const chunkFrames = Math.min(CHUNK_SIZE, totalAudioSamples - offset);
        const planarData = new Float32Array(chunkFrames * 2);

        for (let i = 0; i < chunkFrames; i++) {
          const sIdx = startSample + offset + i;
          planarData[i] = sIdx < c0.length ? c0[sIdx] : 0;
        }
        for (let i = 0; i < chunkFrames; i++) {
          const sIdx = startSample + offset + i;
          planarData[chunkFrames + i] = sIdx < c1.length ? c1[sIdx] : 0;
        }

        const timestampUs = Math.round((offset / targetSampleRate) * 1_000_000);
        const audioData = new (window as any).AudioData({
          format: "f32-planar",
          sampleRate: targetSampleRate,
          numberOfChannels: 2,
          numberOfFrames: chunkFrames,
          timestamp: timestampUs,
          data: planarData
        });

        audioEncoder.encode(audioData);
        audioData.close();

        // Prevent queue overflow on full-length songs
        while (audioEncoder.encodeQueueSize > 12) {
          await new Promise((r) => setTimeout(r, 3));
        }
      }
      if (audioEncoder.state !== "closed") {
        await audioEncoder.flush();
      }
    } catch (audioEncErr) {
      console.warn("AudioEncoder non-fatal error, continuing video render:", audioEncErr);
    }
  }

  // 6. Offline Frame-by-Frame 60 FPS Render Loop
  const offscreenCanvas = document.createElement("canvas");
  offscreenCanvas.width = renderWidth;
  offscreenCanvas.height = renderHeight;
  const ctx = offscreenCanvas.getContext("2d", { alpha: false, desynchronized: true })!;

  const totalFrames = Math.round(duration * fps);
  const frameMicroseconds = Math.round(1_000_000 / fps);
  const pcmSamples = audioBuffer.getChannelData(0);
  const outputBins = new Uint8Array(128);
  const smoothingBins = new Float32Array(128);
  const peakHold = new Array(84).fill(0);

  const formatTime = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = Math.floor(s % 60);
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const timeBadge = mode === "teaser"
    ? `CLIP ${formatTime(startTime)} - ${formatTime(startTime + duration)} (${Math.round(duration)}s)`
    : `MASTER ${fps} FPS (${formatTime(duration)})`;

  onProgress(10, `เริ่มเรนเดอร์ ${fps} FPS (${totalFrames} เฟรม)...`);

  for (let f = 0; f < totalFrames; f++) {
    // Check if hardware encoder encountered a background fatal error
    if (encoderError) {
      throw new Error(`GPU VideoEncoder error at frame ${f}/${totalFrames}: ${encoderError?.message || encoderError}`);
    }

    const currentSec = (f / fps);
    const audioTimestamp = startTime + currentSec;
    const centerSample = Math.floor(audioTimestamp * audioBuffer.sampleRate);

    // Compute FFT frequency data for this exact millisecond
    computeByteFrequencies(pcmSamples, centerSample, outputBins, smoothingBins);

    // Render visualizer frame at 1080p
    renderVisualizerFrame({
      ctx,
      width: renderWidth,
      height: renderHeight,
      dataArray: outputBins,
      peakHold,
      artConfig,
      audiogramConfig,
      angle: f * 0.015,
      currentTime: currentSec,
      duration,
      bgCanvasOrImage,
      timeText: timeBadge
    });

    // Create VideoFrame
    const timestampUs = f * frameMicroseconds;
    const isKeyFrame = f % (fps * 2) === 0;

    const videoFrame = new (window as any).VideoFrame(offscreenCanvas, {
      timestamp: timestampUs,
      duration: frameMicroseconds
    });

    videoEncoder.encode(videoFrame, { keyFrame: isKeyFrame });
    videoFrame.close();

    // Bounded queue: Keep max 2 frames in queue to prevent GPU memory spikes (solves 70% crash)
    while (videoEncoder.encodeQueueSize > 2) {
      await new Promise(r => setTimeout(r, 6));
    }

    // GC Breathing: Yield to browser micro-task & event loop every 20 frames so Chrome Garbage Collector flushes Skia textures
    if (f % 20 === 0) {
      await new Promise(r => setTimeout(r, 12));
    }

    // Update UI progress every 15 frames
    if (f % 15 === 0 || f === totalFrames - 1) {
      const pct = 10 + Math.round((f / totalFrames) * 84);
      onProgress(pct, `กำลังเรนเดอร์ ${fps} FPS (${pct}%) • เฟรม ${f + 1}/${totalFrames}`);
      await new Promise(r => setTimeout(r, 0));
    }
  }

  onProgress(96, "กำลังรวมไฟล์ MP4 และฝัง Fast-Start Metadata...");
  await videoEncoder.flush();
  muxer.finalize();

  const { buffer } = muxer.target;
  const mp4Blob = new Blob([buffer], { type: "video/mp4" });
  const sanitizedTitle = `${artConfig.artistName}_${artConfig.trackTitle}_${mode === "teaser" ? "Teaser" : "Full"}_${fps}FPS.mp4`
    .replace(/[^\w\s.-]/g, "")
    .replace(/\s+/g, "_");

  return {
    blob: mp4Blob,
    filename: sanitizedTitle,
    duration
  };
}
