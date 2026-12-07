/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AnalysisResults, AudioStyle } from "../types";
import {
  measureShortTermAndLra,
  measureTruePeakDb,
  measureHybridDetectorP90Db,
  measureStereoMidSideMetrics,
  computePowerDomainMaskingThresholdDb,
  iso226EqualLoudnessWeightDb,
  hzToErbRate,
  linToDb,
} from "./loudness";

/**
 * Helper to compute RMS and Peak of a sub-sampled Float32Array channel
 */
function getChannelMetrics(channelData: Float32Array, sampleStep = 16) {
  let sumOfSquares = 0;
  let peak = 0;
  let count = 0;

  for (let i = 0; i < channelData.length; i += sampleStep) {
    const val = channelData[i];
    if (!Number.isFinite(val)) continue;
    const absVal = Math.abs(val);
    if (absVal > peak) peak = absVal;
    sumOfSquares += val * val;
    count++;
  }

  const rms = count > 0 ? Math.sqrt(sumOfSquares / count) : 0;
  return { peak, rms };
}

interface SpectralSliceMetrics {
  bass: number;
  mids: number;
  highs: number;
  subBassErbRatio: number;
  maskingMarginDb: number;
  elcWeightedDeviationDb: number;
}

/**
 * Extracts spectral energy bands (Bass, Mids, Highs) plus ERB-weighted sub-bass ratio,
 * Power-Domain Bark simultaneous masking margin T_b(t) (Section 2.2–2.3), and
 * ISO 226:2023 Equal-Loudness Contour weighted spectral deviation W_ELC (Section 2.1).
 */
async function analyzeSpectralBands(
  audioBuffer: AudioBuffer,
  sliceStartSec: number,
  sliceDurationSec: number
): Promise<SpectralSliceMetrics> {
  const sampleRate = audioBuffer.sampleRate;
  const numChannels = audioBuffer.numberOfChannels;
  const numSamplesToRender = Math.floor(sliceDurationSec * sampleRate);

  const startSample = Math.floor(sliceStartSec * sampleRate);
  const endSample = Math.min(startSample + numSamplesToRender, audioBuffer.length);
  const actualRenderLength = endSample - startSample;

  if (actualRenderLength <= 0) {
    return {
      bass: 0.33,
      mids: 0.33,
      highs: 0.33,
      subBassErbRatio: 0.48,
      maskingMarginDb: 6.0,
      elcWeightedDeviationDb: 0.0,
    };
  }

  const sliceBuffer = new OfflineAudioContext(
    numChannels,
    actualRenderLength,
    sampleRate
  ).createBuffer(numChannels, actualRenderLength, sampleRate);

  for (let c = 0; c < numChannels; c++) {
    const channelData = audioBuffer.getChannelData(c);
    const subArray = channelData.subarray(startSample, endSample);
    sliceBuffer.copyToChannel(subArray, c);
  }

  const measureBandEnergy = async (
    filterSetup: (ctx: OfflineAudioContext, source: AudioBufferSourceNode) => AudioNode
  ): Promise<number> => {
    const ctx = new OfflineAudioContext(numChannels, actualRenderLength, sampleRate);
    const source = ctx.createBufferSource();
    source.buffer = sliceBuffer;

    const lastNode = filterSetup(ctx, source);
    lastNode.connect(ctx.destination);
    source.start(0);

    const rendered = await ctx.startRendering();

    let totalRms = 0;
    for (let c = 0; c < rendered.numberOfChannels; c++) {
      const data = rendered.getChannelData(c);
      const metrics = getChannelMetrics(data, 8);
      totalRms += metrics.rms;
    }
    return totalRms / rendered.numberOfChannels;
  };

  // Sub-bass (< 90 Hz, fundamental 808 & kick sub-weight) vs full Bass (< 250 Hz), Mids, Highs
  const [subBassRms, bassRms, midsRms, highsRms] = await Promise.all([
    measureBandEnergy((ctx, source) => {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(90, ctx.currentTime);
      filter.Q.setValueAtTime(0.707, ctx.currentTime);
      source.connect(filter);
      return filter;
    }),
    measureBandEnergy((ctx, source) => {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(250, ctx.currentTime);
      source.connect(filter);
      return filter;
    }),
    measureBandEnergy((ctx, source) => {
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1500, ctx.currentTime);
      filter.Q.setValueAtTime(0.5, ctx.currentTime);
      source.connect(filter);
      return filter;
    }),
    measureBandEnergy((ctx, source) => {
      const filter = ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.setValueAtTime(5000, ctx.currentTime);
      source.connect(filter);
      return filter;
    }),
  ]);

  const sum = bassRms + midsRms + highsRms;
  if (sum === 0) {
    return {
      bass: 0.33,
      mids: 0.33,
      highs: 0.33,
      subBassErbRatio: 0.48,
      maskingMarginDb: 6.0,
      elcWeightedDeviationDb: 0.0,
    };
  }

  // Section 2.1: ERB-rate normalized low-frequency density below 250 Hz
  // E(f) = 21.4 * log10(1 + 0.00437 * f)
  const erbSpanSub = Math.max(0.5, hzToErbRate(90) - hzToErbRate(20));
  const erbSpanTotalBass = Math.max(1.0, hzToErbRate(250) - hzToErbRate(20));
  const rawSubRatio = bassRms > 1e-6 ? Math.min(1, subBassRms / bassRms) : 0.48;
  const subBassErbRatio = Math.max(
    0.15,
    Math.min(0.85, rawSubRatio * (erbSpanTotalBass / (erbSpanSub * 2.1)))
  );

  // Section 2.2 & 2.3: Power-Domain Simultaneous Masking Threshold T_b(t)
  // T_b = 10*log10( 10^(ATH_b/10) + sum_j 10^([L_j + S(z_b - z_j) - O_j]/10) )
  // Evaluates upward masking from low-mid (350 Hz) and mid-body (900 Hz, 1500 Hz) onto vocal presence (2500 Hz)
  const lowMidMaskerDb = linToDb(bassRms * 0.65 + midsRms * 0.35);
  const midBodyMaskerDb = linToDb(midsRms);
  const upperMidMaskerDb = linToDb(midsRms * 0.8 + highsRms * 0.2);
  const presenceProbeDb = linToDb(midsRms * 0.55 + highsRms * 0.45);
  const effectiveMaskThresholdDb = computePowerDomainMaskingThresholdDb(2500, [
    { freqHz: 350, levelDb: lowMidMaskerDb, tonalityOffsetDb: 4.0 },
    { freqHz: 900, levelDb: midBodyMaskerDb, tonalityOffsetDb: 5.0 },
    { freqHz: 1500, levelDb: upperMidMaskerDb, tonalityOffsetDb: 6.0 },
  ]);
  const maskingMarginDb = Math.max(-12, Math.min(24, presenceProbeDb - effectiveMaskThresholdDb));

  // Section 2.1: ISO 226:2023 Equal-Loudness Contour Weighting W_ELC(f, 78 phon)
  const wBass = iso226EqualLoudnessWeightDb(85, 78);
  const wMid = iso226EqualLoudnessWeightDb(2500, 78);
  const wHigh = iso226EqualLoudnessWeightDb(10000, 78);
  const bassRatio = bassRms / sum;
  const midsRatio = midsRms / sum;
  const highsRatio = highsRms / sum;
  const elcWeightedDeviationDb =
    Math.abs((bassRatio - 0.38) * 20 + wBass * 0.08) * 0.35 +
    Math.abs((midsRatio - 0.38) * 20 + wMid * 0.08) * 0.4 +
    Math.abs((highsRatio - 0.24) * 20 + wHigh * 0.08) * 0.25;

  return {
    bass: bassRatio,
    mids: midsRatio,
    highs: highsRatio,
    subBassErbRatio,
    maskingMarginDb,
    elcWeightedDeviationDb,
  };
}

/**
 * Performs multi-band psychoacoustic (ERB/Bark/ATH/W_ELC), ITU-R BS.1770-5 Loudness,
 * EBU Tech 3342 LRA & sigma(L_ST), Hybrid Peak/RMS Detector Q_0.90, 8x True-Peak,
 * and Stereo Mid/Side Correlation analysis on an AudioBuffer.
 */
export async function analyzeAudioBuffer(
  audioBuffer: AudioBuffer,
  onProgress?: (progress: number) => void
): Promise<AnalysisResults> {
  const duration = audioBuffer.duration;
  const sampleRate = audioBuffer.sampleRate;
  const channels = audioBuffer.numberOfChannels;

  // Step 1: Sub-sample analysis for overall RMS, Peak, and Stereo Mid/Side Phase Correlation (25% progress)
  onProgress?.(10);
  let maxPeak = 0;
  let squareSum = 0;
  let sampleCount = 0;
  const step = 32;

  const channelArrays: Float32Array[] = [];
  for (let c = 0; c < channels; c++) {
    const data = audioBuffer.getChannelData(c);
    channelArrays.push(data);
    for (let i = 0; i < data.length; i += step) {
      const val = data[i];
      if (!Number.isFinite(val)) continue;
      const absVal = Math.abs(val);
      if (absVal > maxPeak) maxPeak = absVal;
      squareSum += val * val;
      sampleCount++;
    }
  }

  // Section 5.2 & 7.1: Stereo Mid/Side energy & phase correlation r in [-1, 1]
  const { stereoCorrelation, midSideRatioDb } = measureStereoMidSideMetrics(channelArrays, step);

  const overallRms = sampleCount > 0 ? Math.sqrt(squareSum / sampleCount) : 0;
  const crestFactorRatio = overallRms > 0 ? maxPeak / overallRms : 1;
  const crestFactorDb = 20 * Math.log10(crestFactorRatio);

  onProgress?.(30);

  // Step 1b: Exact ITU-R BS.1770-5 Integrated Loudness, 3s Short-Term, EBU Tech 3342 LRA,
  // Short-Term SD sigma(L_ST), Hybrid Peak/RMS Detector P90, & 8x True Peak
  const { integratedLufs, maxShortTermLufs, lra, shortTermSdLu } = measureShortTermAndLra(
    channelArrays,
    sampleRate
  );
  const truePeakDb = measureTruePeakDb(channelArrays);
  const hybridDetectorP90Db = measureHybridDetectorP90Db(channelArrays, sampleRate, 0.35, 20);

  const safeLufs = Number.isFinite(integratedLufs)
    ? integratedLufs
    : overallRms > 0
      ? 20 * Math.log10(overallRms) - 0.691
      : -24.0;
  const safeTpDb = Number.isFinite(truePeakDb)
    ? truePeakDb
    : maxPeak > 0
      ? 20 * Math.log10(maxPeak)
      : -12.0;
  const plrDb = safeTpDb - safeLufs;

  onProgress?.(50);

  // Step 2: Multi-point psychoacoustic spectral energy analysis across 3 sections (25%, 50%, 75%)
  const sliceDuration = Math.min(5, Math.max(1, duration / 3));
  const sliceOffsets =
    duration > 15
      ? [
          Math.max(0, duration * 0.25 - sliceDuration / 2),
          Math.max(0, duration * 0.5 - sliceDuration / 2),
          Math.max(0, duration * 0.75 - sliceDuration / 2),
        ]
      : [Math.max(0, duration / 2 - sliceDuration / 2)];

  const bandSlices = await Promise.all(
    sliceOffsets.map((startSec) => analyzeSpectralBands(audioBuffer, startSec, sliceDuration))
  );

  const avgBass = bandSlices.reduce((acc, s) => acc + s.bass, 0) / bandSlices.length;
  const avgMids = bandSlices.reduce((acc, s) => acc + s.mids, 0) / bandSlices.length;
  const avgHighs = bandSlices.reduce((acc, s) => acc + s.highs, 0) / bandSlices.length;
  const avgSubErb =
    bandSlices.reduce((acc, s) => acc + s.subBassErbRatio, 0) / bandSlices.length;
  const avgMaskingMargin =
    bandSlices.reduce((acc, s) => acc + s.maskingMarginDb, 0) / bandSlices.length;
  const avgElcDev =
    bandSlices.reduce((acc, s) => acc + s.elcWeightedDeviationDb, 0) / bandSlices.length;

  const normSum = avgBass + avgMids + avgHighs || 1;
  const spectralEnergy = {
    bass: avgBass / normSum,
    mids: avgMids / normSum,
    highs: avgHighs / normSum,
  };

  onProgress?.(85);

  // Step 3: Producer Acoustic Fingerprint & Genre Classification (augmented with LRA & ERB Sub-Bass)
  let style: AudioStyle = AudioStyle.PopRock;
  let confidence = 0.75;

  const { bass, mids, highs } = spectralEnergy;

  // 1. Vocal / Podcast / Speech: Strong mid dominance (>46%) with low sub-bass (<32%)
  if (mids > 0.46 && bass < 0.32) {
    style = AudioStyle.Voice;
    confidence = Math.min(0.96, 0.72 + (mids - 0.46) * 1.5);
  }
  // 2. Cyberpunk Trap / 808 Bass-Heavy: Extreme sub-bass (>47% or high ERB sub ratio) with crisp hi-hats (>21%)
  else if ((bass > 0.47 || (bass > 0.43 && avgSubErb > 0.62)) && highs >= 0.21) {
    style = AudioStyle.CyberpunkTrap;
    confidence = Math.min(0.95, 0.74 + Math.max(0, bass - 0.45) * 1.4);
  }
  // 3. Electronic / EDM / Club: Heavy bass (>45%) and dense/compressed crest factor (<10.8 dB) or low LRA (<5.5 LU)
  else if (bass > 0.45 && (crestFactorDb < 10.8 || (lra > 0 && lra < 5.5))) {
    style = AudioStyle.Electronic;
    confidence = Math.min(0.95, 0.72 + (bass - 0.45) * 1.3);
  }
  // 4. Cinematic / Orchestral: Wide dynamic range (crest factor >= 13.5 dB or LRA >= 10 LU)
  else if (crestFactorDb >= 13.5 || lra >= 10.5) {
    style = AudioStyle.Cinematic;
    confidence = Math.min(0.94, 0.70 + Math.max(0, crestFactorDb - 13.5) * 0.05);
  }
  // 5. Acoustic / Vocal-Driven: High dynamic range (crest factor >= 11.2 dB) with natural mid-high warmth
  else if (crestFactorDb >= 11.2 && bass < 0.40) {
    style = AudioStyle.Acoustic;
    confidence = Math.min(0.94, 0.70 + (crestFactorDb - 11.2) * 0.06);
  }
  // 6. Neo-Soul / Warm R&B: Warm bass-mid balance (bass 38-45%, mids 34-42%, smooth highs <22%)
  else if (bass >= 0.38 && bass <= 0.45 && highs < 0.22 && crestFactorDb >= 10.2) {
    style = AudioStyle.NeoSoul;
    confidence = 0.84;
  }
  // 7. Afrobeat / Modern T-Pop: Punchy bass (39-46%) + bright highs (>=23%)
  else if (bass >= 0.39 && highs >= 0.23) {
    style = AudioStyle.AfrobeatTPop;
    confidence = 0.86;
  }
  // 8. Balanced Pop / Rock / Band Mix
  else {
    style = AudioStyle.PopRock;
    const balanceDiff =
      Math.abs(bass - 0.36) + Math.abs(mids - 0.38) + Math.abs(highs - 0.26);
    confidence = Math.max(0.72, Math.min(0.94, 0.92 - balanceDiff));
  }

  onProgress?.(100);

  return {
    style,
    confidence: parseFloat(confidence.toFixed(2)),
    rms: parseFloat(overallRms.toFixed(4)),
    peak: parseFloat(maxPeak.toFixed(4)),
    crestFactor: parseFloat(crestFactorDb.toFixed(2)),
    spectralEnergy: {
      bass: parseFloat(bass.toFixed(3)),
      mids: parseFloat(mids.toFixed(3)),
      highs: parseFloat(highs.toFixed(3)),
    },
    duration: parseFloat(duration.toFixed(2)),
    sampleRate,
    channels,
    lufsIntegrated: parseFloat(safeLufs.toFixed(2)),
    lra: parseFloat(lra.toFixed(2)),
    shortTermSdLu: parseFloat(shortTermSdLu.toFixed(2)),
    maxShortTermLufs: parseFloat(
      (Number.isFinite(maxShortTermLufs) ? maxShortTermLufs : safeLufs + 2.5).toFixed(2)
    ),
    truePeakDb: parseFloat(safeTpDb.toFixed(2)),
    plrDb: parseFloat(plrDb.toFixed(2)),
    stereoCorrelation: parseFloat(stereoCorrelation.toFixed(3)),
    midSideRatioDb: parseFloat(midSideRatioDb.toFixed(2)),
    hybridDetectorP90Db: parseFloat(hybridDetectorP90Db.toFixed(2)),
    subBassErbRatio: parseFloat(avgSubErb.toFixed(3)),
    maskingMarginDb: parseFloat(avgMaskingMargin.toFixed(2)),
    elcWeightedDeviationDb: parseFloat(avgElcDev.toFixed(2)),
  };
}
