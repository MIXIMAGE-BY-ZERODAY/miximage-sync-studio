/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type SampleRate = 44100 | 48000;

export enum AudioStyle {
  ThaiFestive = "Thai Festive / Mor Lam (120-145 BPM)",
  CyberpunkTrap = "Cyberpunk / Dark Trap (108-110 BPM)",
  AfrobeatTPop = "Afrobeat / Tropical T-Pop (120 BPM)",
  NeoSoul = "Modern R&B / Neo-Soul (72-85 BPM)",
  Cinematic = "Cinematic / Piphat (Dynamic)",
  HealingAcoustic = "Acoustic & Vocal Healing",
  Acoustic = "Warm Acoustic / Folk",
  Electronic = "Electronic / EDM / Club",
  PopRock = "Pop / Rock / Radio Band",
  Voice = "Voice / Podcast / Speech"
}

export interface AnalysisResults {
  style: AudioStyle;
  confidence: number;
  rms: number; // Root Mean Square (loudness measure)
  peak: number; // Peak amplitude
  crestFactor: number; // Ratio of Peak to RMS (dynamics measure)
  spectralEnergy: {
    bass: number; // Energy in 20Hz-250Hz range
    mids: number; // Energy in 250Hz-4kHz range
    highs: number; // Energy in 4kHz-20kHz range
  };
  duration: number; // in seconds
  sampleRate: number;
  channels: number;
  /** ITU-R BS.1770-5 gated integrated loudness (LKFS/LUFS) */
  lufsIntegrated?: number;
  /** EBU Tech 3342 Loudness Range (Q95 - Q10 of gated 3s short-term loudness, in LU) */
  lra?: number;
  /** Standard deviation of gated 3s Short-Term Loudness distribution sigma(L_ST) in LU */
  shortTermSdLu?: number;
  /** Maximum 3-second Short-Term Loudness (LUFS) */
  maxShortTermLufs?: number;
  /** 8x oversampled polyphase FIR True Peak (dBTP) */
  truePeakDb?: number;
  /** Peak-to-Loudness Ratio: TP - Integrated LUFS (dB) */
  plrDb?: number;
  /** Stereo phase correlation in [-1, 1] */
  stereoCorrelation?: number;
  /** Mid-to-Side energy ratio in dB (10*log10(E_mid / E_side)) */
  midSideRatioDb?: number;
  /** Hybrid Peak/RMS detector 90th-percentile envelope level (dBFS) per Section 3.1 */
  hybridDetectorP90Db?: number;
  /** ERB-scale low-frequency sub/kick energy ratio (below 500 Hz) */
  subBassErbRatio?: number;
  /** Psychoacoustic Bark-scale spreading & ISO 226:2023 ATH masking margin (dB) */
  maskingMarginDb?: number;
  /** ISO 226:2023 Equal-Loudness Contour weighted spectral deviation (dB) */
  elcWeightedDeviationDb?: number;
}

export interface FilterParams {
  type: BiquadFilterType;
  frequency: number;
  Q: number;
  gain: number;
}

export interface CompressorParams {
  threshold: number; // in dB
  knee: number; // in dB
  ratio: number; // e.g., 2.0
  attack: number; // in seconds
  release: number; // in seconds
}

export interface LimiterParams {
  threshold: number; // in dB (acting as the ceiling threshold)
  ceiling: number; // in dB (final output limit, e.g. -1.0 dB)
  release: number; // in seconds
}

export type BitDepth = 16 | 24 | 32;

export interface GeminiMasteringDiagnosis {
  mixDeficiencies: string[];
  spectralHighlights: string[];
  dynamicStrategy: string;
  correctiveEqRationale: string;
  lufsTargetExplanation: string;
  masteringGrade: string;
  recommendedBitDepth: BitDepth;
  explanation: string;
  aiEngine?: string;
}

/** Delivery platform the master is optimised for */
export type PlatformId =
  | "spotify"
  | "youtube"
  | "facebook"
  | "tiktok"
  | "apple"
  | "soundcloud"
  | "club";

/** Measured result of a finished master (ITU-R BS.1770-5 & EBU Tech 3342) */
export interface MasterRenderReport {
  platform?: PlatformId;
  targetLufs: number;
  targetTruePeak: number;
  inputLufs: number;
  inputTruePeak: number;
  outputLufs: number;
  outputTruePeak: number;
  limiterMaxGrDb: number;
  limiterP99GrDb?: number;
  limiterMedianGrDb?: number;
  outputLra?: number;
  outputShortTermSdLu?: number;
  outputMaxShortTermLufs?: number;
  outputPlrDb?: number;
  sideEnergyDeltaDb?: number;
  multiObjectiveScore?: number;
  targetRelaxedDb?: number;
  normalizationGainDb: number;
}

export interface MasteringPreset {
  name: string;
  style: AudioStyle;
  description: string;
  inputGain: number; // in dB, for normalization
  sampleRate?: SampleRate; // 44100 or 48000
  targetLufs?: number; // Target integrated LUFS (e.g. -14.0, -12.0, -9.0)
  platform?: PlatformId; // Delivery platform target
  targetTruePeak?: number; // dBTP ceiling (e.g. -1.0)
  eq: {
    lowCut: FilterParams;   // High-pass filter for rumble
    lowShelf: FilterParams; // Bass EQ
    midPeak: FilterParams;  // Vocal/Body EQ
    highShelf: FilterParams;// Air/Treble EQ
  };
  compressor: CompressorParams;
  limiter: LimiterParams;
  makeupGain: number; // in dB, post-compressor / pre-limiter drive
  diagnosis?: GeminiMasteringDiagnosis;
}

export interface MasteringState {
  file: File | null;
  audioBuffer: AudioBuffer | null;
  analysis: AnalysisResults | null;
  selectedPreset: MasteringPreset | null;
  sampleRate: SampleRate; // 44100 | 48000
  isAnalyzing: boolean;
  isMastering: boolean;
  masteringProgress: number; // 0 to 100
  masteredBuffer: AudioBuffer | null;
  masteredWavUrl: string | null;
  masteredWavBlob: Blob | null;
  isPlaying: boolean;
  isPlayingMastered: boolean; // false for original, true for mastered
}

export type StemId = "vocals" | "drums" | "bass" | "instruments";

export interface StemMetrics {
  rms: number;
  peak: number;
  crestFactor: number;
  stereoWidth: number; // 0.0 (pure mono) to 1.0+ (wide stereo)
}

export interface StemEqParams {
  lowGain: number;  // Low band gain in dB (-12 to +12)
  midGain: number;  // Mid band gain in dB (-12 to +12)
  highGain: number; // High band gain in dB (-12 to +12)
}

export interface StemTrack {
  id: StemId;
  name: string;
  category: string;
  color: string;
  buffer: AudioBuffer | null;
  wavBlob: Blob | null;
  wavUrl: string | null;
  volume: number; // 0 to 1.5 linear
  gainDb: number; // -24 dB to +12 dB
  pan: number; // -1.0 (Left) to 1.0 (Right), 0 = Center
  stereoWidth: number; // 0.0 (Mono) to 2.0 (Ultra-Wide)
  mute: boolean;
  solo: boolean;
  eq: StemEqParams;
  metrics?: StemMetrics;
}

export interface StemSeparationResult {
  vocals: AudioBuffer;
  drums: AudioBuffer;
  bass: AudioBuffer;
  instruments: AudioBuffer;
  duration: number;
  sampleRate: number;
}

export interface StemBalanceAdvice {
  stemId: StemId;
  pan: number; // -1.0 to 1.0
  gainDb: number; // -12 to +12 dB
  stereoWidth: number; // 0 to 2.0
  eq: StemEqParams;
  reason: string;
}

export interface StemBalanceResponse {
  stems: Record<StemId, {
    pan: number;
    gainDb: number;
    stereoWidth: number;
    eq: StemEqParams;
    reason?: string;
  }>;
  explanation: string;
  mixTips: string[];
}

export type ArtStyle = 
  | "cyberpunk" 
  | "retro_vinyl" 
  | "cinematic_minimal" 
  | "neon_synthwave" 
  | "anime_lofi" 
  | "abstract_soundwave" 
  | "dark_trap" 
  | "organic_folk"
  | "custom";

export type BadgeType = "HI_RES_LOSSLESS" | "PARENTAL_ADVISORY" | "DOLBY_ATMOS" | "MASTER_AUDIO" | "NONE";

export type ImageFitMode = "cover" | "contain" | "framed";

export interface CoverArtConfig {
  trackTitle: string;
  artistName: string;
  recordLabel: string;
  releaseYear: string;
  artStyle: ArtStyle;
  badge: BadgeType;
  customPrompt: string;
  imageUrl: string | null;
  imageFit: ImageFitMode;
  overlayDarkness: number; // 0.0 to 0.95
  bgGradientStart: string;
  bgGradientEnd: string;
  accentColor: string;
}

export type AudiogramLayout = 
  | "bars" 
  | "mirror_bars" 
  | "dense_bars" 
  | "segmented_bars" 
  | "circular" 
  | "wave" 
  | "radial" 
  | "spectrum";
export type AspectRatio = "1:1" | "2:3" | "3:2" | "4:5" | "5:4" | "9:16" | "16:9";

export interface AudiogramConfig {
  layout: AudiogramLayout;
  aspectRatio: AspectRatio;
  barColor: string;
  timelineColor?: string;
  cropHighlightColor?: string;
  barCount: number;
  glowEffect: boolean;
  glowIntensity?: number; // 0 (คมกริบ) to 35 (ฟุ้งกระจายเนียนตา)
  waveOpacity?: number;   // 0.15 (จางโปร่งแสง) to 1.0 (เข้มทึบแสง)
  showTimer: boolean;
  showCoverArt: boolean;
  showTitle: boolean;
  bassShakeEnabled?: boolean;     // เปิด/ปิด การกระตุกตามจังหวะเบส
  bassShakeIntensity?: number;   // 0 - 100% แรงกระตุก
  bassSmoothness?: number;       // 0 - 100% ระดับความนุ่มนวล
}

export interface SubtitleCue {
  id: number;
  startTime: number; // In seconds (e.g. 12.45)
  endTime: number;   // In seconds (e.g. 15.80)
  text: string;      // Lyric line / transcript
  vocalEnergy?: number; // 0-100% confidence/energy
  vocalType?: "singing" | "adlib"; // "เสียงร้อง" | "เอื้อนเอ่ย"
  isFirstMainVocal?: boolean; // ท่อนที่หนึ่ง (first primary singing line)
  sectionTag?: string; // e.g. "Intro: Female Whisper", "Chorus: Female"
}

export interface SubtitleProject {
  trackTitle: string;
  artistName: string;
  language: string;
  duration: number;
  cues: SubtitleCue[];
  srtContent: string;
  sbvContent: string;
  vttContent: string;
  lrcContent: string;
  youtubeDescription: string;
  tempoBpm?: number;
  summary?: string;
  engine?: string;
}

