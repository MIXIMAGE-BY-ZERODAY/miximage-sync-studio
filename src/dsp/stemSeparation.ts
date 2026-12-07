/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { StemId, StemSeparationResult, StemTrack, StemMetrics } from "../types";
import { encodeWAV, dbToGain } from "./rendering";
import JSZip from "jszip";

/**
 * Computes acoustic metrics for an individual AudioBuffer
 */
export function computeStemMetrics(buffer: AudioBuffer): StemMetrics {
  const numChannels = buffer.numberOfChannels;
  const length = buffer.length;
  let sumSquares = 0;
  let peak = 0;
  let midEnergy = 0;
  let sideEnergy = 0;

  const left = buffer.getChannelData(0);
  const right = numChannels > 1 ? buffer.getChannelData(1) : left;

  const step = Math.max(1, Math.floor(length / 24000));
  let count = 0;

  for (let i = 0; i < length; i += step) {
    const l = left[i];
    const r = right[i];
    const sample = (l + r) * 0.5;
    const absVal = Math.max(Math.abs(l), Math.abs(r));

    if (absVal > peak) peak = absVal;
    sumSquares += sample * sample;

    const mid = (l + r) * 0.5;
    const side = (l - r) * 0.5;
    midEnergy += mid * mid;
    sideEnergy += side * side;
    count++;
  }

  const rms = count > 0 ? Math.sqrt(sumSquares / count) : 0;
  const crestFactor = rms > 0 ? peak / rms : 1;
  const stereoWidth =
    midEnergy + sideEnergy > 0
      ? Math.min(2.0, (sideEnergy / (midEnergy + sideEnergy + 1e-6)) * 2.5)
      : 0;

  return {
    rms: parseFloat(rms.toFixed(4)),
    peak: parseFloat(peak.toFixed(4)),
    crestFactor: parseFloat(crestFactor.toFixed(2)),
    stereoWidth: parseFloat(stereoWidth.toFixed(3)),
  };
}

/**
 * Performs True Phase-Coherent 4-Stem Spectral, Mid/Side & Transient Separation
 * Isolates:
 * - Bass: Sub & Fundamental Low-End (< 200 Hz, sustained groove, mono-centered)
 * - Drums: Fast-Envelope Percussive Transients (Kick attack, Snare snap, Hats)
 * - Vocals: Center-Channel Formant Focus (220 Hz - 6.8 kHz, transient-ducked, stereo-side rejected)
 * - Instruments: Stereo Side Harmonics, Synths, Guitars, Pads & Residual Accompaniment
 */
export async function separateStems(
  audioBuffer: AudioBuffer,
  onProgress?: (progress: number, stage: string) => void
): Promise<StemSeparationResult> {
  const sampleRate = audioBuffer.sampleRate;
  const numChannels = Math.max(2, audioBuffer.numberOfChannels);
  const length = audioBuffer.length;
  const duration = audioBuffer.duration;

  onProgress?.(10, "กำลังเริ่มต้นระบบแยกสเตม Mid/Side & Transient DSP...");

  // 1. Extract Low-Frequency Foundation (< 200 Hz) via cascaded Butterworth LPF
  onProgress?.(25, "กำลังสกัดย่านความถี่ต่ำ Bass & Sub-Bass (20Hz - 200Hz)...");
  const bassContext = new OfflineAudioContext(
    audioBuffer.numberOfChannels,
    length,
    sampleRate
  );
  const bassSource = bassContext.createBufferSource();
  bassSource.buffer = audioBuffer;

  const bassHpf = bassContext.createBiquadFilter();
  bassHpf.type = "highpass";
  bassHpf.frequency.setValueAtTime(22, 0);
  bassHpf.Q.setValueAtTime(0.707, 0);

  const bassLpf1 = bassContext.createBiquadFilter();
  bassLpf1.type = "lowpass";
  bassLpf1.frequency.setValueAtTime(195, 0);
  bassLpf1.Q.setValueAtTime(0.707, 0);

  const bassLpf2 = bassContext.createBiquadFilter();
  bassLpf2.type = "lowpass";
  bassLpf2.frequency.setValueAtTime(195, 0);
  bassLpf2.Q.setValueAtTime(0.707, 0);

  bassSource.connect(bassHpf);
  bassHpf.connect(bassLpf1);
  bassLpf1.connect(bassLpf2);
  bassLpf2.connect(bassContext.destination);
  bassSource.start(0);

  const lowBandBuffer = await bassContext.startRendering();

  // 2. Extract Vocal Formant Band (220 Hz - 6800 Hz) for accurate Center-Channel Vocal Masking
  onProgress?.(50, "กำลังวิเคราะห์ Vocal Formants (220Hz - 6.8kHz) และ Center Image...");
  const vocalContext = new OfflineAudioContext(
    audioBuffer.numberOfChannels,
    length,
    sampleRate
  );
  const vocalSource = vocalContext.createBufferSource();
  vocalSource.buffer = audioBuffer;

  const vocHpf = vocalContext.createBiquadFilter();
  vocHpf.type = "highpass";
  vocHpf.frequency.setValueAtTime(220, 0);
  vocHpf.Q.setValueAtTime(0.707, 0);

  const vocLpf = vocalContext.createBiquadFilter();
  vocLpf.type = "lowpass";
  vocLpf.frequency.setValueAtTime(6800, 0);
  vocLpf.Q.setValueAtTime(0.707, 0);

  const vocPresence = vocalContext.createBiquadFilter();
  vocPresence.type = "peaking";
  vocPresence.frequency.setValueAtTime(2600, 0);
  vocPresence.Q.setValueAtTime(0.9, 0);
  vocPresence.gain.setValueAtTime(1.8, 0);

  vocalSource.connect(vocHpf);
  vocHpf.connect(vocLpf);
  vocLpf.connect(vocPresence);
  vocPresence.connect(vocalContext.destination);
  vocalSource.start(0);

  const vocalBandBuffer = await vocalContext.startRendering();

  // 3. Perform Fast/Slow Differential Envelope Transient Detection + Mid/Side Decomposition
  onProgress?.(75, "กำลังแยก Transient กลอง, เสียงร้อง Center และดนตรี Stereo Side...");
  await new Promise((r) => setTimeout(r, 0));

  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  const tempCtx = new AudioCtx();

  const finalVocals = tempCtx.createBuffer(numChannels, length, sampleRate);
  const finalDrums = tempCtx.createBuffer(numChannels, length, sampleRate);
  const finalBass = tempCtx.createBuffer(numChannels, length, sampleRate);
  const finalInstruments = tempCtx.createBuffer(numChannels, length, sampleRate);

  const origL = audioBuffer.getChannelData(0);
  const origR = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : origL;

  const lowL = lowBandBuffer.getChannelData(0);
  const lowR = lowBandBuffer.numberOfChannels > 1 ? lowBandBuffer.getChannelData(1) : lowL;

  const vocBandL = vocalBandBuffer.getChannelData(0);
  const vocBandR =
    vocalBandBuffer.numberOfChannels > 1 ? vocalBandBuffer.getChannelData(1) : vocBandL;

  const outVocL = finalVocals.getChannelData(0);
  const outVocR = finalVocals.getChannelData(1);
  const outDrumL = finalDrums.getChannelData(0);
  const outDrumR = finalDrums.getChannelData(1);
  const outBassL = finalBass.getChannelData(0);
  const outBassR = finalBass.getChannelData(1);
  const outInstL = finalInstruments.getChannelData(0);
  const outInstR = finalInstruments.getChannelData(1);

  // Envelope time constants for transient detection (drums vs sustained notes)
  const fastAttack = Math.exp(-1 / (sampleRate * 0.0012)); // 1.2 ms
  const fastRelease = Math.exp(-1 / (sampleRate * 0.018)); // 18 ms
  const slowAttack = Math.exp(-1 / (sampleRate * 0.035)); // 35 ms
  const slowRelease = Math.exp(-1 / (sampleRate * 0.14)); // 140 ms

  // Mid/Side energy smoothing for smooth vocal center isolation
  const msSmooth = Math.exp(-1 / (sampleRate * 0.012)); // 12 ms window

  let fastEnvHigh = 0;
  let slowEnvHigh = 0;
  let fastEnvLow = 0;
  let slowEnvLow = 0;
  let smoothMidSq = 0;
  let smoothSideSq = 0;

  for (let i = 0; i < length; i++) {
    const l = origL[i];
    const r = origR[i];
    const bL = lowL[i];
    const bR = lowR[i];

    // Exact complement high/mid band (> 200 Hz)
    const highL = l - bL;
    const highR = r - bR;

    // Mid/Side decomposition of high/mid band
    const highMid = (highL + highR) * 0.5;
    const highSide = (highL - highR) * 0.5;

    // Mid/Side decomposition of vocal formant band
    const vMid = (vocBandL[i] + vocBandR[i]) * 0.5;

    // Low band Mid/Side
    const lowMid = (bL + bR) * 0.5;
    const lowSide = (bL - bR) * 0.5;

    // 1. High/Mid Transient Detector (Snare, Hi-Hat, Clap, Percussive Plucks)
    const absHigh = Math.max(Math.abs(highL), Math.abs(highR));
    fastEnvHigh =
      absHigh > fastEnvHigh
        ? fastAttack * fastEnvHigh + (1 - fastAttack) * absHigh
        : fastRelease * fastEnvHigh + (1 - fastRelease) * absHigh;
    slowEnvHigh =
      absHigh > slowEnvHigh
        ? slowAttack * slowEnvHigh + (1 - slowAttack) * absHigh
        : slowRelease * slowEnvHigh + (1 - slowRelease) * absHigh;

    const diffHigh = Math.max(0, fastEnvHigh - slowEnvHigh * 1.12);
    const drumMaskHigh = Math.min(
      0.92,
      Math.pow(diffHigh / (fastEnvHigh + 1e-5), 0.7) * 2.3
    );

    // 2. Low-Band Kick Transient Detector (Separates Kick punch from sustained Bassline)
    const absLow = Math.abs(lowMid);
    fastEnvLow =
      absLow > fastEnvLow
        ? fastAttack * fastEnvLow + (1 - fastAttack) * absLow
        : fastRelease * fastEnvLow + (1 - fastRelease) * absLow;
    slowEnvLow =
      absLow > slowEnvLow
        ? slowAttack * slowEnvLow + (1 - slowAttack) * absLow
        : slowRelease * slowEnvLow + (1 - slowRelease) * absLow;

    const diffLow = Math.max(0, fastEnvLow - slowEnvLow * 1.18);
    const kickMask = Math.min(
      0.7,
      Math.pow(diffLow / (fastEnvLow + 1e-5), 0.75) * 2.0
    );

    // 3. Center vs Stereo Side dominance ratio for Vocal Isolation
    smoothMidSq = msSmooth * smoothMidSq + (1 - msSmooth) * (highMid * highMid);
    smoothSideSq = msSmooth * smoothSideSq + (1 - msSmooth) * (highSide * highSide);
    const centerRatio =
      smoothMidSq / (smoothMidSq + smoothSideSq * 1.15 + 1e-8);

    // Vocal Mask: High when signal is centered and non-transient
    const vocalMask = Math.min(
      0.9,
      Math.max(0, centerRatio * (1 - drumMaskHigh * 0.85))
    );

    // --- STEM 1: BASS (Sustained Sub & Low-End, Tight Mono Focus) ---
    const bassMidOut = lowMid * (1 - kickMask * 0.55);
    const bassSideOut = lowSide * 0.2;
    outBassL[i] = Math.max(-1, Math.min(1, bassMidOut + bassSideOut));
    outBassR[i] = Math.max(-1, Math.min(1, bassMidOut - bassSideOut));

    // --- STEM 2: DRUMS (Kick Punch + Snare/Hi-Hat Transients) ---
    const kickOut = lowMid * kickMask * 0.55;
    const drumHighL = highL * drumMaskHigh;
    const drumHighR = highR * drumMaskHigh;
    outDrumL[i] = Math.max(-1, Math.min(1, kickOut + drumHighL));
    outDrumR[i] = Math.max(-1, Math.min(1, kickOut + drumHighR));

    // --- STEM 3: VOCALS (Center Formant Lead, Ducked on Drum Hits) ---
    const vocOut = (vMid * 0.7 + highMid * 0.3) * vocalMask;
    outVocL[i] = Math.max(-1, Math.min(1, vocOut));
    outVocR[i] = Math.max(-1, Math.min(1, vocOut));

    // --- STEM 4: INSTRUMENTS & STEREO HARMONY (Exact Phase-Coherent Residual + Stereo Side) ---
    const instL = l - (outBassL[i] + outDrumL[i] + outVocL[i]);
    const instR = r - (outBassR[i] + outDrumR[i] + outVocR[i]);
    outInstL[i] = Math.max(-1, Math.min(1, instL));
    outInstR[i] = Math.max(-1, Math.min(1, instR));
  }

  try {
    await tempCtx.close();
  } catch {}

  onProgress?.(92, "กำลังเข้ารหัสไฟล์ WAV คุณภาพสูงสำหรับทั้ง 4 สเตม...");
  await new Promise((r) => setTimeout(r, 0));

  onProgress?.(100, "แยก 4 สเตมสำเร็จสมบูรณ์!");

  return {
    vocals: finalVocals,
    drums: finalDrums,
    bass: finalBass,
    instruments: finalInstruments,
    duration,
    sampleRate,
  };
}

/**
 * Creates default 4-track stem configurations with audio buffers and 16-bit fast blobs
 */
export function createStemTracks(
  separation: StemSeparationResult
): Record<StemId, StemTrack> {
  const vocalsBlob = encodeWAV(separation.vocals, 16);
  const drumsBlob = encodeWAV(separation.drums, 16);
  const bassBlob = encodeWAV(separation.bass, 16);
  const instBlob = encodeWAV(separation.instruments, 16);

  return {
    vocals: {
      id: "vocals",
      name: "Vocals & Lead",
      category: "Voice",
      color: "#F5D77F",
      buffer: separation.vocals,
      wavBlob: vocalsBlob,
      wavUrl: URL.createObjectURL(vocalsBlob),
      volume: 1.0,
      gainDb: 0.0,
      pan: 0.0, // Center
      stereoWidth: 1.0,
      mute: false,
      solo: false,
      eq: { lowGain: 0, midGain: 0, highGain: 0 },
      metrics: computeStemMetrics(separation.vocals),
    },
    drums: {
      id: "drums",
      name: "Drums & Beats",
      category: "Rhythm",
      color: "#FF9100",
      buffer: separation.drums,
      wavBlob: drumsBlob,
      wavUrl: URL.createObjectURL(drumsBlob),
      volume: 1.0,
      gainDb: 0.0,
      pan: 0.0,
      stereoWidth: 1.0,
      mute: false,
      solo: false,
      eq: { lowGain: 0, midGain: 0, highGain: 0 },
      metrics: computeStemMetrics(separation.drums),
    },
    bass: {
      id: "bass",
      name: "Bass & Low-End",
      category: "Bass",
      color: "#00B0FF",
      buffer: separation.bass,
      wavBlob: bassBlob,
      wavUrl: URL.createObjectURL(bassBlob),
      volume: 1.0,
      gainDb: 0.0,
      pan: 0.0,
      stereoWidth: 0.2, // Mono-focused for solid low-end
      mute: false,
      solo: false,
      eq: { lowGain: 0, midGain: 0, highGain: 0 },
      metrics: computeStemMetrics(separation.bass),
    },
    instruments: {
      id: "instruments",
      name: "Instruments & FX",
      category: "Harmony",
      color: "#E040FB",
      buffer: separation.instruments,
      wavBlob: instBlob,
      wavUrl: URL.createObjectURL(instBlob),
      volume: 1.0,
      gainDb: 0.0,
      pan: 0.0,
      stereoWidth: 1.35, // Widened for lush stereo stage
      mute: false,
      solo: false,
      eq: { lowGain: 0, midGain: 0, highGain: 0 },
      metrics: computeStemMetrics(separation.instruments),
    },
  };
}

/**
 * Applies Mid/Side Stereo Width adjustment to a stereo AudioBuffer
 */
function applyStereoWidthToBuffer(
  sourceBuffer: AudioBuffer,
  stereoWidth: number
): AudioBuffer {
  if (Math.abs(stereoWidth - 1.0) < 0.02 || sourceBuffer.numberOfChannels < 2) {
    return sourceBuffer;
  }
  const OfflineCtx =
    window.OfflineAudioContext || (window as any).webkitOfflineAudioContext;
  const ctx = new OfflineCtx(
    2,
    sourceBuffer.length,
    sourceBuffer.sampleRate
  );
  const out = ctx.createBuffer(
    2,
    sourceBuffer.length,
    sourceBuffer.sampleRate
  );
  const inL = sourceBuffer.getChannelData(0);
  const inR = sourceBuffer.getChannelData(1);
  const outL = out.getChannelData(0);
  const outR = out.getChannelData(1);

  for (let i = 0; i < sourceBuffer.length; i++) {
    const mid = (inL[i] + inR[i]) * 0.5;
    const side = (inL[i] - inR[i]) * 0.5 * stereoWidth;
    outL[i] = Math.max(-1, Math.min(1, mid + side));
    outR[i] = Math.max(-1, Math.min(1, mid - side));
  }
  return out;
}

/**
 * Recombines and renders all 4 stems according to custom Pan, Gain, Stereo Width, and 3-Band EQ parameters
 */
export async function renderBalancedStemMaster(
  stems: Record<StemId, StemTrack>,
  sampleRate: number = 44100,
  onProgress?: (progress: number) => void
): Promise<AudioBuffer> {
  const stemList = Object.values(stems);
  const firstBuffer = stemList.find((s) => s.buffer)?.buffer;
  if (!firstBuffer) throw new Error("No stem buffers available to mix.");

  const targetRate = sampleRate || firstBuffer.sampleRate;
  const targetLength = Math.ceil(firstBuffer.duration * targetRate);
  const numChannels = 2;

  const offlineContext = new OfflineAudioContext(
    numChannels,
    targetLength,
    targetRate
  );
  const hasSolo = stemList.some((s) => s.solo);

  stemList.forEach((stem) => {
    if (!stem.buffer) return;
    if (stem.mute) return;
    if (hasSolo && !stem.solo) return;

    const widthAdjustedBuffer = applyStereoWidthToBuffer(
      stem.buffer,
      stem.stereoWidth
    );

    const source = offlineContext.createBufferSource();
    source.buffer = widthAdjustedBuffer;

    // Gain node
    const gainNode = offlineContext.createGain();
    const linearGain = dbToGain(stem.gainDb) * stem.volume;
    gainNode.gain.setValueAtTime(linearGain, 0);

    // 3-Band EQ Nodes
    const lowEq = offlineContext.createBiquadFilter();
    lowEq.type = "lowshelf";
    lowEq.frequency.setValueAtTime(220, 0);
    lowEq.gain.setValueAtTime(stem.eq.lowGain, 0);

    const midEq = offlineContext.createBiquadFilter();
    midEq.type = "peaking";
    midEq.frequency.setValueAtTime(2200, 0);
    midEq.Q.setValueAtTime(1.0, 0);
    midEq.gain.setValueAtTime(stem.eq.midGain, 0);

    const highEq = offlineContext.createBiquadFilter();
    highEq.type = "highshelf";
    highEq.frequency.setValueAtTime(8000, 0);
    highEq.gain.setValueAtTime(stem.eq.highGain, 0);

    // Stereo Panner Node
    const panner = offlineContext.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-1, Math.min(1, stem.pan)), 0);

    // Chain: Source -> LowEq -> MidEq -> HighEq -> Gain -> Panner -> Destination
    source.connect(lowEq);
    lowEq.connect(midEq);
    midEq.connect(highEq);
    highEq.connect(gainNode);
    gainNode.connect(panner);
    panner.connect(offlineContext.destination);

    source.start(0);
  });

  onProgress?.(35);
  const masteredBuffer = await offlineContext.startRendering();

  // Prevent any summing clipping with smooth soft-knee ceiling protection
  let maxPeak = 0;
  for (let c = 0; c < masteredBuffer.numberOfChannels; c++) {
    const ch = masteredBuffer.getChannelData(c);
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i]);
      if (a > maxPeak) maxPeak = a;
    }
  }
  if (maxPeak > 0.95) {
    const scale = 0.92 / maxPeak;
    for (let c = 0; c < masteredBuffer.numberOfChannels; c++) {
      const ch = masteredBuffer.getChannelData(c);
      for (let i = 0; i < ch.length; i++) {
        ch[i] *= scale;
      }
    }
  }

  onProgress?.(100);
  return masteredBuffer;
}

/**
 * Creates a downloadable ZIP containing all separated stems + README metadata
 */
export async function createStemsZip(
  stems: Record<StemId, StemTrack>,
  originalFilename: string = "Track"
): Promise<Blob> {
  const zip = new JSZip();
  const baseName = originalFilename.replace(/\.[^/.]+$/, "");
  const folder = zip.folder(`${baseName}_Stems_HD`);

  for (const stem of Object.values(stems)) {
    if (stem.wavBlob) {
      folder?.file(
        `${baseName}_[${stem.name.toUpperCase().replace(/\s+/g, "_")}].wav`,
        stem.wavBlob
      );
    }
  }

  const manifest = {
    title: originalFilename,
    exportedAt: new Date().toISOString(),
    stems: Object.values(stems).map((s) => ({
      name: s.name,
      pan: s.pan,
      gainDb: s.gainDb,
      stereoWidth: s.stereoWidth,
      eq: s.eq,
      metrics: s.metrics,
    })),
  };

  folder?.file("stem_manifest.json", JSON.stringify(manifest, null, 2));

  return await zip.generateAsync({ type: "blob" });
}
