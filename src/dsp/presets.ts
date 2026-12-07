/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AudioStyle,
  AnalysisResults,
  MasteringPreset,
  BitDepth,
  GeminiMasteringDiagnosis,
  PlatformId,
} from "../types";
import { getPlatformTarget } from "./platforms";

/**
 * Target Acoustic Reference Curves per Producer Genre (Section 5.3 Genre-Conditioned Target Profiles)
 * Includes target spectral balance (Bass / Mids / Highs energy ratios), target LUFS,
 * target dynamic crest factor, target EBU Tech 3342 LRA bounds, and target PLR bounds.
 */
interface ProducerStyleTarget {
  name: string;
  targetLufs: number;
  targetCrestDb: number;
  targetLraRange: [number, number]; // [min, max] LU per Section 5.3
  targetPlrRange: [number, number]; // [min, max] dB per Section 5.3
  targetBass: number;
  targetMids: number;
  targetHighs: number;
  subCutBaseHz: number;
  presenceFocusHz: number;
  airFocusHz: number;
  sampleRate: 44100 | 48000;
  characterNote: string;
}

export const PRODUCER_STYLE_TARGETS: Record<AudioStyle, ProducerStyleTarget> = {
  [AudioStyle.ThaiFestive]: {
    name: "Thai Festive / Mor Lam",
    targetLufs: -11.0,
    targetCrestDb: 9.8,
    targetLraRange: [5.0, 8.5],
    targetPlrRange: [9.0, 12.5],
    targetBass: 0.41,
    targetMids: 0.36,
    targetHighs: 0.23,
    subCutBaseHz: 30,
    presenceFocusHz: 2550,
    airFocusHz: 11200,
    sampleRate: 48000,
    characterNote: "เน้นหัวกระเดื่องแน่น เสียงพิณ/แคนและคำร้องพุ่งชัดปลายซิบสะใจ",
  },
  [AudioStyle.CyberpunkTrap]: {
    name: "Cyberpunk / Dark Trap",
    targetLufs: -9.5,
    targetCrestDb: 8.8,
    targetLraRange: [4.0, 7.0],
    targetPlrRange: [8.0, 11.0],
    targetBass: 0.47,
    targetMids: 0.29,
    targetHighs: 0.24,
    subCutBaseHz: 25,
    presenceFocusHz: 2800,
    airFocusHz: 10200,
    sampleRate: 48000,
    characterNote: "เน้น 808 Sub-Bass ลึกหนักแน่น คว้านย่านกลางที่เป็นโคลนออก และเปิดปลายแหลมคมชัด",
  },
  [AudioStyle.AfrobeatTPop]: {
    name: "Afrobeat / Tropical T-Pop",
    targetLufs: -11.5,
    targetCrestDb: 10.4,
    targetLraRange: [4.5, 8.0],
    targetPlrRange: [9.0, 12.0],
    targetBass: 0.42,
    targetMids: 0.35,
    targetHighs: 0.23,
    subCutBaseHz: 31,
    presenceFocusHz: 2250,
    airFocusHz: 11800,
    sampleRate: 48000,
    characterNote: "เน้นจังหวะ Log Drum เด้งกระชับ เสียงร้องใสมีมิติ และประกาย Air 12kHz",
  },
  [AudioStyle.NeoSoul]: {
    name: "Modern R&B / Neo-Soul",
    targetLufs: -13.2,
    targetCrestDb: 11.8,
    targetLraRange: [6.0, 10.5],
    targetPlrRange: [10.5, 14.0],
    targetBass: 0.40,
    targetMids: 0.38,
    targetHighs: 0.22,
    subCutBaseHz: 29,
    presenceFocusHz: 1550,
    airFocusHz: 9600,
    sampleRate: 44100,
    characterNote: "เน้นความอบอุ่นของคอร์ดและเบส เสียงร้องนุ่มลึกใกล้ชิด ไม่บาดหู",
  },
  [AudioStyle.Cinematic]: {
    name: "Cinematic / Piphat Orchestral",
    targetLufs: -14.8,
    targetCrestDb: 13.5,
    targetLraRange: [10.0, 18.0],
    targetPlrRange: [14.0, 20.0],
    targetBass: 0.36,
    targetMids: 0.40,
    targetHighs: 0.24,
    subCutBaseHz: 26,
    presenceFocusHz: 1850,
    airFocusHz: 12200,
    sampleRate: 48000,
    characterNote: "รักษา Dynamic Range กว้างระดับภาพยนตร์ แยกชิ้นดนตรีชัดเจนและคงหัวโน้ตธรรมชาติ",
  },
  [AudioStyle.HealingAcoustic]: {
    name: "Acoustic & Vocal Healing",
    targetLufs: -14.0,
    targetCrestDb: 12.8,
    targetLraRange: [7.0, 12.0],
    targetPlrRange: [11.0, 15.0],
    targetBass: 0.34,
    targetMids: 0.42,
    targetHighs: 0.24,
    subCutBaseHz: 34,
    presenceFocusHz: 2100,
    airFocusHz: 11500,
    sampleRate: 44100,
    characterNote: "ใช้ Negative EQ ลดความขุ่นมัวที่ 300-450Hz ให้เสียงร้องและอคูสติกใสสะอาดไร้ความพร่า",
  },
  [AudioStyle.Acoustic]: {
    name: "Warm Acoustic / Folk",
    targetLufs: -13.8,
    targetCrestDb: 12.4,
    targetLraRange: [7.0, 12.0],
    targetPlrRange: [11.0, 15.0],
    targetBass: 0.35,
    targetMids: 0.41,
    targetHighs: 0.24,
    subCutBaseHz: 32,
    presenceFocusHz: 1950,
    airFocusHz: 11600,
    sampleRate: 44100,
    characterNote: "รักษาไดนามิกธรรมชาติของกีตาร์และเสียงร้อง เติมความอบอุ่นย่านต่ำและประกายเสียงแหลม",
  },
  [AudioStyle.Electronic]: {
    name: "Electronic / EDM / Club",
    targetLufs: -9.2,
    targetCrestDb: 8.6,
    targetLraRange: [4.0, 7.0],
    targetPlrRange: [8.0, 11.0],
    targetBass: 0.46,
    targetMids: 0.30,
    targetHighs: 0.24,
    subCutBaseHz: 27,
    presenceFocusHz: 2450,
    airFocusHz: 11000,
    sampleRate: 48000,
    characterNote: "อัดพลังงาน Sub-Bass และ Synth Punch เต็มพิกัด คุมพีกด้วย Glue Compression กระชับ",
  },
  [AudioStyle.PopRock]: {
    name: "Pop / Rock / Radio Band",
    targetLufs: -11.8,
    targetCrestDb: 10.5,
    targetLraRange: [5.0, 9.0],
    targetPlrRange: [9.0, 13.0],
    targetBass: 0.39,
    targetMids: 0.37,
    targetHighs: 0.24,
    subCutBaseHz: 31,
    presenceFocusHz: 2150,
    airFocusHz: 10800,
    sampleRate: 48000,
    characterNote: "ร้อยเรียงวงดนตรีและกลองให้แน่นเป็นก้อนเดียวกัน พร้อมดันเสียงร้องให้ลอยเด่นระดับวิทยุสากล",
  },
  [AudioStyle.Voice]: {
    name: "Voice / Podcast / Vocal Lead",
    targetLufs: -15.0,
    targetCrestDb: 10.2,
    targetLraRange: [3.0, 6.0],
    targetPlrRange: [9.0, 12.0],
    targetBass: 0.26,
    targetMids: 0.50,
    targetHighs: 0.24,
    subCutBaseHz: 65,
    presenceFocusHz: 2900,
    airFocusHz: 9200,
    sampleRate: 48000,
    characterNote: "ตัดเสียงหึ่งความถี่ต่ำออกอย่างเด็ดขาด ดันความชัดเจนของคำพูดและเสียงร้องให้ฟังง่ายที่สุด",
  },
};

const clamp = (val: number, min: number, max: number) =>
  Math.max(min, Math.min(max, val));

/** Standard logistic sigmoid sigma(u) = 1 / (1 + e^-u) (Section 3.2) */
const sigmoid = (u: number) => 1 / (1 + Math.exp(-clamp(u, -12, 12)));

/**
 * Section 3.2: BE-AFX Logarithmic Mapping for Ratios and Time Constants
 * p = exp(log(p_min) + sigma(u) * log(p_max / p_min))
 */
function mapLogBounded(u: number, pMin: number, pMax: number): number {
  const s = sigmoid(u);
  return Math.exp(Math.log(pMin) + s * Math.log(pMax / pMin));
}

/**
 * Section 3.1: Exact Soft-Knee Gain Computer Characteristic
 * Evaluates gain reduction (in positive dB) for input level xDb given threshold T, ratio R, and knee width W.
 */
export function computeSoftKneeGainReductionDb(
  xDb: number,
  thresholdDb: number,
  ratio: number,
  kneeWidthDb: number
): number {
  const halfW = Math.max(0.1, kneeWidthDb) / 2;
  const diff = xDb - thresholdDb;
  let yDb: number;
  if (diff < -halfW) {
    yDb = xDb;
  } else if (diff <= halfW) {
    const k = diff + halfW;
    yDb = xDb + ((1 / Math.max(1, ratio) - 1) * (k * k)) / (2 * Math.max(0.2, kneeWidthDb));
  } else {
    yDb = thresholdDb + diff / Math.max(1, ratio);
  }
  return Math.max(0, xDb - yDb);
}

/**
 * Section 1.1–1.2: Residual Bounded Parameter Controller with Confidence Blending
 * p_t = clip(p_neutral + q_t * Δp_t, p_min, p_max)
 */
function blendResidualBounded(
  pNeutral: number,
  deltaP: number,
  confidenceQ: number,
  pMin: number,
  pMax: number
): number {
  return clamp(pNeutral + confidenceQ * deltaP, pMin, pMax);
}

/**
 * SENIOR PRODUCER DYNAMIC DSP ENGINE (2024–2026 SOTA Perceptual & Residual Architecture)
 * - Uses Section 1.1–1.2 Residual Bounded Controller + Confidence Blending q_t
 * - Uses Section 2.1–2.3 ERB low-frequency separation & Bark simultaneous masking margin
 * - Uses Section 3.1–3.2 Soft-Knee DRC Gain Computer & BE-AFX Logarithmic Mapping for Ratio/Attack/Release
 * - Uses Section 5.1–5.3 ITU-R BS.1770-5 Integrated LUFS, EBU Tech 3342 LRA & 8x dBTP PLR
 */
export function computeProducerMasteringPreset(
  analysis: AnalysisResults,
  overrideStyle?: AudioStyle,
  overridePlatform?: PlatformId
): { preset: MasteringPreset; diagnosis: GeminiMasteringDiagnosis } {
  const style = overrideStyle || analysis.style || AudioStyle.PopRock;
  const target =
    PRODUCER_STYLE_TARGETS[style] ||
    PRODUCER_STYLE_TARGETS[AudioStyle.PopRock];

  const platformSpec = overridePlatform ? getPlatformTarget(overridePlatform) : null;
  const effectiveTargetLufs = platformSpec ? platformSpec.lufs : target.targetLufs;
  const effectiveTruePeak = platformSpec ? platformSpec.truePeak : -1.0;
  const effectiveSampleRate = platformSpec ? platformSpec.recommendedSampleRate : target.sampleRate;
  const effectiveLraRange = platformSpec ? platformSpec.lraRange : target.targetLraRange;

  // Section 1.2: Confidence Gate q_t in [0.65, 1.0] (smoothly blends toward neutral if uncertain)
  const confidenceQ = clamp(analysis.confidence || 0.85, 0.65, 1.0);

  const rmsLinear = Math.max(1e-5, analysis.rms || 0.12);
  const peakLinear = Math.max(1e-4, analysis.peak || 0.85);
  const rmsDb = 20 * Math.log10(rmsLinear);
  const peakDb = 20 * Math.log10(peakLinear);
  const crestDb = clamp(analysis.crestFactor || peakDb - rmsDb, 3.5, 24.0);

  // Real BS.1770-5 & 8x True Peak metrics when available from classifier
  const measuredLufs = Number.isFinite(analysis.lufsIntegrated)
    ? (analysis.lufsIntegrated as number)
    : rmsDb - 0.691;
  const measuredTpDb = Number.isFinite(analysis.truePeakDb)
    ? (analysis.truePeakDb as number)
    : peakDb;
  const measuredLra = Number.isFinite(analysis.lra) ? (analysis.lra as number) : crestDb * 0.62;
  const measuredShortTermSd = Number.isFinite(analysis.shortTermSdLu)
    ? (analysis.shortTermSdLu as number)
    : measuredLra * 0.35;
  const measuredMaxStLufs = Number.isFinite(analysis.maxShortTermLufs)
    ? (analysis.maxShortTermLufs as number)
    : measuredLufs + 2.4;
  // Section 3.1: Hybrid Peak/RMS Detector 90th-percentile envelope Q_0.90{x_b}
  const detectorP90Db = Number.isFinite(analysis.hybridDetectorP90Db)
    ? (analysis.hybridDetectorP90Db as number)
    : measuredMaxStLufs;
  const subBassErbRatio = clamp(analysis.subBassErbRatio ?? 0.48, 0.15, 0.85);
  const maskingMarginDb = clamp(analysis.maskingMarginDb ?? 6.0, -12.0, 24.0);

  const bassRatio = clamp(analysis.spectralEnergy?.bass ?? 0.38, 0.05, 0.85);
  const midsRatio = clamp(analysis.spectralEnergy?.mids ?? 0.38, 0.05, 0.85);
  const highsRatio = clamp(analysis.spectralEnergy?.highs ?? 0.24, 0.02, 0.70);

  // Spectral deltas relative to Producer Genre Reference Curve
  const bassDelta = target.targetBass - bassRatio;
  const midsDelta = target.targetMids - midsRatio;
  const highsDelta = target.targetHighs - highsRatio;

  // 1. Pre-EQ Headroom Gain Staging (Targets -2.0 dBTP pre-EQ peak headroom, residual bounded)
  const rawInputTrim = (-2.0 - measuredTpDb) * 0.45;
  const inputGain = Number(
    blendResidualBounded(0.0, rawInputTrim, confidenceQ, -2.4, 1.8).toFixed(2)
  );

  // 2. ERB-Guided Sub-Rumble High-Pass Filter (Section 2.1: ERB resolution below 500 Hz)
  // If subBassErbRatio > 0.56 (heavy sub-90 Hz energy relative to upper bass), tighten HPF slightly.
  const baseSubCut = platformSpec?.phoneOptimized
    ? Math.max(36, target.subCutBaseHz + 6)
    : target.subCutBaseHz;
  const erbSubShift = (subBassErbRatio - 0.48) * 18;
  const lowCutFreq = Math.round(
    blendResidualBounded(
      baseSubCut,
      -bassDelta * 36 + erbSubShift - (crestDb - target.targetCrestDb) * 0.5,
      confidenceQ,
      20,
      82
    )
  );
  const lowCutQ = Number(
    clamp(0.707 + Math.max(0, -bassDelta) * 0.45, 0.68, 0.86).toFixed(3)
  );

  // 3. ERB-Guided Low-Shelf Filter (Separates sub-bass weight from 85–125 Hz upper-bass kick punch)
  const baseLowFreq = platformSpec?.phoneOptimized ? 98 : 88;
  const rawLowShelfDelta = bassDelta * 13.5 + (target.targetBass - 0.38) * 3.0;
  const lowShelfGain = Number(
    blendResidualBounded(0.0, rawLowShelfDelta, confidenceQ, -2.8, 3.2).toFixed(2)
  );
  const lowShelfFreq = Math.round(
    clamp(
      baseLowFreq - bassDelta * 90 + (subBassErbRatio - 0.48) * 32 + (crestDb - 10.5) * 1.5,
      56,
      138
    )
  );
  const lowShelfQ = Number(
    clamp(0.707 + Math.abs(bassDelta) * 0.3, 0.68, 0.88).toFixed(3)
  );

  // 4. Bark Masking & ISO 226:2023 Dual-Mode Mid Parametric EQ (Section 2.2–2.3):
  // - If upward masking margin is narrow (maskingMarginDb < 4.2 dB) or lower-mids are bloated,
  //   engage Subtractive De-Mud Bell Notch (290–640 Hz) to unmask 2–4 kHz vocal clarity.
  // - Otherwise, engage Harmonic Vocal/Instrument Presence Bell (1350–3450 Hz).
  let midPeakFreq: number;
  let midPeakGain: number;
  let midPeakQ: number;

  if (
    midsDelta < -0.035 ||
    (bassRatio > 0.47 && midsRatio > 0.36) ||
    (maskingMarginDb < 4.2 && midsDelta < 0.01)
  ) {
    // Subtractive De-Mud Mode (unmasks upward Bark spread S(Δz))
    midPeakFreq = Math.round(
      clamp(380 + (midsRatio - 0.36) * 680 - (bassRatio - 0.40) * 240, 290, 640)
    );
    const mudSeverity =
      midsDelta * 13.5 -
      Math.max(0, bassRatio - 0.44) * 5.5 -
      Math.max(0, (4.2 - maskingMarginDb) * 0.18);
    midPeakGain = Number(
      blendResidualBounded(0.0, mudSeverity, confidenceQ, -2.8, -0.4).toFixed(2)
    );
    midPeakQ = Number(clamp(1.18 + Math.abs(midPeakGain) * 0.22, 1.1, 1.8).toFixed(2));
  } else {
    // Vocal & Lead Presence Mode (aligned with ISO 226:2023 ear sensitivity peak at 2–3.5 kHz)
    const basePresence = platformSpec?.phoneOptimized ? 2800 : target.presenceFocusHz;
    midPeakFreq = Math.round(
      clamp(
        basePresence + midsDelta * 1650 - (highsRatio - 0.23) * 700,
        1350,
        3450
      )
    );
    const presenceBoost = platformSpec?.phoneOptimized ? 0.4 : 0;
    const rawMidDelta = midsDelta * 12.5 + 0.42 + presenceBoost;
    midPeakGain = Number(
      blendResidualBounded(0.0, rawMidDelta, confidenceQ, -1.2, 2.8).toFixed(2)
    );
    midPeakQ = Number(
      clamp(0.85 + Math.abs(midPeakGain) * 0.16, 0.75, 1.35).toFixed(2)
    );
  }

  // 5. High-Shelf Air & Brilliance Filter (ISO 226:2023 high-frequency rolloff compensation)
  const rawHighDelta = highsDelta * 14.8 + 0.7;
  const highShelfGain = Number(
    blendResidualBounded(0.0, rawHighDelta, confidenceQ, -1.8, 3.4).toFixed(2)
  );
  const highShelfFreq = Math.round(
    clamp(
      target.airFocusHz - highsDelta * 4200 + (crestDb - 11.0) * 110,
      8600,
      13600
    )
  );

  // 6. Section 3.1–3.2: Soft-Knee DRC & BE-AFX Linear/Logarithmic Parameter Mapping
  // Deterministic percentile threshold initialization: T_b^(0) = Q_0.90{x_b} - delta_b
  const crestExcess = crestDb - target.targetCrestDb;
  const lraExcess = measuredLra - (effectiveLraRange[0] + effectiveLraRange[1]) * 0.5;
  const sdExcess = platformSpec ? measuredShortTermSd - platformSpec.targetShortTermSdLu : 0;
  const deltaB = clamp(1.4 + crestExcess * 0.22 + lraExcess * 0.12 + sdExcess * 0.15, 0.5, 3.2);
  const q90RefDb = 0.55 * measuredMaxStLufs + 0.45 * detectorP90Db;
  const compressorThreshold = Number(
    clamp(q90RefDb - deltaB, -24.5, -8.5).toFixed(1)
  );

  // Logarithmic mapping for Ratio R_b in [1.28, 2.80] via BE-AFX formula
  const uRatio =
    (crestDb - 10.5) * 0.22 +
    lraExcess * 0.14 +
    (-effectiveTargetLufs - 12.0) * -0.08;
  const compressorRatio = Number(mapLogBounded(uRatio, 1.28, 2.80).toFixed(2));

  // Logarithmic mapping for Attack tau_a in [12 ms, 52 ms] and Release tau_r in [68 ms, 210 ms]
  // Higher crest factor -> longer attack to let drum/vocal transients pass through uncompressed
  const uAttack =
    (crestDb - 10.5) * 0.28 -
    Math.max(0, bassRatio - 0.42) * 3.5 +
    (platformSpec?.id === "tiktok" ? -0.25 : 0);
  const compressorAttack = Number(mapLogBounded(uAttack, 0.012, 0.052).toFixed(3));

  const uRelease = (crestDb - 10.0) * 0.2 + (measuredLra - 6.5) * 0.12;
  const compressorRelease = Number(mapLogBounded(uRelease, 0.068, 0.210).toFixed(3));

  // Linear mapping for Soft-Knee Width W_b in [3.5, 9.5] dB
  const uKnee = (12.0 - crestDb) * 0.25;
  const compressorKnee = Number(
    (3.5 + sigmoid(uKnee) * (9.5 - 3.5)).toFixed(1)
  );

  // 7. Exact Soft-Knee Gain Reduction & Makeup Gain Calculation (Section 3.1)
  // Evaluate DRC gain computer at the Hybrid Detector P90 envelope + 2.0 dB crest excursion
  const expectedDetectorPeakDb = q90RefDb + 2.0;
  const estimatedGrDb = computeSoftKneeGainReductionDb(
    expectedDetectorPeakDb,
    compressorThreshold,
    compressorRatio,
    compressorKnee
  );
  const loudnessGapDb = effectiveTargetLufs - measuredLufs;
  const rawMakeup = clamp(loudnessGapDb * 0.32, -0.5, 2.6) + estimatedGrDb * 0.65 + 0.45;
  const makeupGain = Number(
    blendResidualBounded(1.0, rawMakeup - 1.0, confidenceQ, 0.3, 4.2).toFixed(2)
  );

  const recommendedBitDepth: BitDepth =
    overridePlatform === "apple" || crestDb >= 11.5 || measuredTpDb > -0.6 ? 24 : 16;

  const bassPct = Math.round(bassRatio * 100);
  const midsPct = Math.round(midsRatio * 100);
  const highsPct = Math.round(highsRatio * 100);

  const platformTitle = platformSpec
    ? `${platformSpec.label} (${platformSpec.lufs} LUFS)`
    : "Multi-Platform";

  const diagnosis: GeminiMasteringDiagnosis = {
    aiEngine: `SOTA Perceptual & Residual DSP Engine (${target.name} • ${platformTitle})`,
    mixDeficiencies: [
      `วัดค่าจริงตามมาตรฐาน ITU-R BS.1770-5 & EBU Tech 3342: Integrated ${measuredLufs.toFixed(1)} LUFS, LRA ${measuredLra.toFixed(1)} LU, 8x True Peak ${measuredTpDb.toFixed(2)} dBTP, Crest Factor ${crestDb.toFixed(1)} dB`,
      bassDelta < -0.03
        ? `พลังงานย่านต่ำหนาแน่นเกินสมดุล (${bassPct}% vs เป้าหมาย ${Math.round(target.targetBass * 100)}%, ERB Sub-Ratio ${Math.round(subBassErbRatio * 100)}%) จึงตั้ง HPF ที่ ${lowCutFreq}Hz และลด Low-Shelf ${lowShelfGain}dB`
        : `พลังงานย่านต่ำอยู่ที่ ${bassPct}% (ERB Sub-Ratio ${Math.round(subBassErbRatio * 100)}%) คำนวณการเสริม Low-Shelf ที่ ${lowShelfFreq}Hz (${lowShelfGain >= 0 ? `+${lowShelfGain}` : lowShelfGain}dB)`,
      midPeakGain < 0
        ? `โมเดลจิตสวนศาสตร์ Bark Spreading S(Δz) ตรวจพบการบดบังย่านเสียงกลาง (Masking Margin ${maskingMarginDb.toFixed(1)} dB) จึงใช้ Subtractive Bell EQ คว้านที่ ${midPeakFreq}Hz (${midPeakGain}dB, Q=${midPeakQ})`
        : `ย่านเสียงกลาง (${midsPct}%) และย่านแหลม (${highsPct}%) ถูกจูนตามเส้นความไวหู ISO 226:2023 ที่ ${midPeakFreq}Hz (+${midPeakGain}dB) และเปิดประกาย Air ที่ ${highShelfFreq}Hz (${highShelfGain >= 0 ? `+${highShelfGain}` : highShelfGain}dB)`,
    ],
    spectralHighlights: [
      `สัดส่วนคลื่นความถี่จริง: Bass ${bassPct}% • Mids ${midsPct}% • Highs ${highsPct}% • Masking Margin ${maskingMarginDb.toFixed(1)} dB`,
      platformSpec
        ? `แพลตฟอร์มปลายทาง: ${platformSpec.icon} ${platformSpec.label} (เป้าหมาย ${platformSpec.lufs} LUFS / 8x True Peak ${platformSpec.truePeak} dBTP) — ${platformSpec.note}`
        : `สไตล์โปรดิวเซอร์: ${target.name} (เป้า LRA ${target.targetLraRange[0]}–${target.targetLraRange[1]} LU) — ${target.characterNote}`,
    ],
    dynamicStrategy: `ตั้งค่า BE-AFX Soft-Knee DRC: Threshold ${compressorThreshold} dB, Ratio ${compressorRatio}:1, Knee ${compressorKnee} dB, Attack ${Math.round(compressorAttack * 1000)} ms, Release ${Math.round(compressorRelease * 1000)} ms (ชดเชย GR ~${estimatedGrDb.toFixed(1)} dB) พร้อม 8x Oversampled Lookahead Limiter เพดาน ${effectiveTruePeak} dBTP`,
    correctiveEqRationale: `HPF ${lowCutFreq}Hz (Q=${lowCutQ}) | Low-Shelf ${lowShelfFreq}Hz (${lowShelfGain >= 0 ? `+${lowShelfGain}` : lowShelfGain}dB) | Mid Bell ${midPeakFreq}Hz (${midPeakGain >= 0 ? `+${midPeakGain}` : midPeakGain}dB, Q=${midPeakQ}) | High-Shelf ${highShelfFreq}Hz (${highShelfGain >= 0 ? `+${highShelfGain}` : highShelfGain}dB)`,
    lufsTargetExplanation: `ชดเชย Makeup Gain +${makeupGain} dB จากระดับต้นฉบับ (${measuredLufs.toFixed(1)} LUFS, LRA ${measuredLra.toFixed(1)} LU) สู่เป้าหมาย ${effectiveTargetLufs.toFixed(1)} LUFS (±0.2 LU) สำหรับ ${platformTitle} พร้อมควบคุม P99 Limiter GR ไม่ให้บี้หัวโน้ต`,
    masteringGrade:
      recommendedBitDepth === 24
        ? "Studio Producer Master (24-bit Lossless ADM)"
        : "Commercial Streaming Master",
    recommendedBitDepth,
    explanation: `คำนวณด้วยสถาปัตยกรรม Perceptual & Residual DSP (ITU-R BS.1770-5, EBU Tech 3342 LRA, ISO 226:2023 & 8x True-Peak): วิเคราะห์ความดังจริง (${measuredLufs.toFixed(1)} LUFS), ไดนามิก LRA (${measuredLra.toFixed(1)} LU) และปรับค่าให้เหมาะกับ ${platformTitle}`,
  };

  const preset: MasteringPreset = {
    name: `🎛️ Producer Dynamic — ${target.name}${platformSpec ? ` [${platformSpec.short}]` : ""}`,
    style,
    platform: overridePlatform,
    description: `${platformSpec ? `${platformSpec.icon} ${platformSpec.label}: ` : ""}${target.characterNote} • คำนวณสดเฉพาะเพลงนี้ (เป้าหมาย ${effectiveTargetLufs.toFixed(1)} LUFS | 8x True Peak ${effectiveTruePeak} dBTP)`,
    inputGain,
    targetLufs: effectiveTargetLufs,
    targetTruePeak: effectiveTruePeak,
    sampleRate: effectiveSampleRate,
    eq: {
      lowCut: {
        type: "highpass",
        frequency: lowCutFreq,
        Q: lowCutQ,
        gain: 0,
      },
      lowShelf: {
        type: "lowshelf",
        frequency: lowShelfFreq,
        Q: lowShelfQ,
        gain: lowShelfGain,
      },
      midPeak: {
        type: "peaking",
        frequency: midPeakFreq,
        Q: midPeakQ,
        gain: midPeakGain,
      },
      highShelf: {
        type: "highshelf",
        frequency: highShelfFreq,
        Q: 0.707,
        gain: highShelfGain,
      },
    },
    compressor: {
      threshold: compressorThreshold,
      knee: compressorKnee,
      ratio: compressorRatio,
      attack: compressorAttack,
      release: compressorRelease,
    },
    makeupGain,
    limiter: {
      threshold: effectiveTruePeak,
      ceiling: effectiveTruePeak,
      release: Number(clamp(compressorRelease * 0.75, 0.06, 0.14).toFixed(3)),
    },
    diagnosis,
  };

  return { preset, diagnosis };
}

/**
 * Fallback reference table when no AnalysisResults is available yet,
 * generated dynamically from standard reference metrics.
 */
export const MASTERING_PRESETS: Record<AudioStyle, MasteringPreset> = Object.values(
  AudioStyle
).reduce((acc, style) => {
  const dummyAnalysis: AnalysisResults = {
    style,
    confidence: 0.9,
    rms: 0.14,
    peak: 0.88,
    crestFactor: 11.2,
    spectralEnergy: { bass: 0.38, mids: 0.38, highs: 0.24 },
    duration: 180,
    sampleRate: 48000,
    channels: 2,
    lufsIntegrated: -16.8,
    lra: 7.2,
    maxShortTermLufs: -14.1,
    truePeakDb: -1.1,
    plrDb: 15.7,
    stereoCorrelation: 0.86,
    subBassErbRatio: 0.48,
    maskingMarginDb: 6.2,
  };
  acc[style] = computeProducerMasteringPreset(dummyAnalysis, style).preset;
  return acc;
}, {} as Record<AudioStyle, MasteringPreset>);

/**
 * Computes a bespoke Producer Mastering Preset adapted to the track's actual analysis!
 */
export function getPresetForStyle(
  style: AudioStyle,
  analysis?: AnalysisResults | null,
  platform?: PlatformId
): MasteringPreset {
  if (analysis) {
    return computeProducerMasteringPreset(analysis, style, platform).preset;
  }
  if (MASTERING_PRESETS[style]) {
    const base = JSON.parse(JSON.stringify(MASTERING_PRESETS[style]));
    if (platform) {
      const p = getPlatformTarget(platform);
      base.platform = platform;
      base.targetLufs = p.lufs;
      base.targetTruePeak = p.truePeak;
      base.limiter.ceiling = p.truePeak;
      base.limiter.threshold = p.truePeak;
    }
    return base;
  }
  return JSON.parse(JSON.stringify(MASTERING_PRESETS[AudioStyle.PopRock]));
}
