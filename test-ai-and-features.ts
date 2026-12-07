/**
 * Automated Verification Suite for:
 * 1. AI Mastering Tests (3 Tests)
 * 2. Subtitle & Lyrics Tests (5 Tests)
 */

import { computeProducerMasteringPreset, getPresetForStyle } from "./src/dsp/presets";
import { getPlatformTarget } from "./src/dsp/platforms";
import {
  cleanCueText,
  stripBracketTagsFromLyrics,
  extractCleanLyricLines,
  distributeLinesByLength,
  normalizeSubtitleCues,
  validateSubtitleCues,
  generateSrt,
  generateSbv,
  generateVtt,
  generateLrc,
  alignLyricsToAudioBuffer,
  formatSrtTimestamp,
  formatSbvTimestamp
} from "./src/lib/subtitleUtils";
import { sanitizeSubtitleFilenameStem } from "./src/lib/subtitleService";
import { AnalysisResults, AudioStyle } from "./src/types";

let passedCount = 0;
let totalCount = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  totalCount++;
  if (condition) {
    passedCount++;
    console.log(`  ✅ [PASS] ${testName}${detail ? ` (${detail})` : ""}`);
  } else {
    console.error(`  ❌ [FAIL] ${testName}${detail ? ` (${detail})` : ""}`);
    throw new Error(`Assertion failed for: ${testName}`);
  }
}

console.log("================================================================================");
console.log("🚀 ZERO DAY — MASTERING & SUBTITLE TEST SUITE");
console.log("================================================================================\n");

// ============================================================================
// PART 1: MASTERING TESTS (3 TESTS)
// ============================================================================
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.log("🎧 PART 1: MASTERING TESTS (3 TESTS)");
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

// --- TEST 1: Pop / Modern Vocal Master ---
console.log("\n▶ [Mastering Test 1/3]: Pop / Vocal Master (Target -14 LUFS, -1.0 dBTP)");
{
  const popAnalysis: AnalysisResults = {
    duration: 215,
    sampleRate: 44100,
    channels: 2,
    peak: Math.pow(10, -0.8 / 20),
    rms: Math.pow(10, -16.5 / 20),
    confidence: 0.95,
    crestFactor: 15.7,
    style: AudioStyle.PopRock,
    spectralEnergy: { bass: 32, mids: 48, highs: 20 }
  };

  const platform = "spotify";
  const platSpec = getPlatformTarget(platform);
  const result = computeProducerMasteringPreset(popAnalysis, popAnalysis.style, platform);
  const preset = result.preset;

  assert(Boolean(preset), "Pop preset successfully calculated");
  assert(preset.platform === "spotify", "Platform target matches Spotify");
  assert(preset.targetLufs === -14.0, "LUFS target conforms to -14.0 LUFS");
  assert(preset.targetTruePeak === -1.0, "True peak ceiling enforced at -1.0 dBTP");
  assert(preset.eq.lowCut.frequency >= 20 && preset.eq.lowCut.frequency <= 80, "Negative logic HPF cleans sub-rumble (20-80Hz)", `${preset.eq.lowCut.frequency}Hz`);
  assert(preset.compressor.ratio >= 1.6 && preset.compressor.ratio <= 2.8, "Glue compressor ratio within musical pop range", `${preset.compressor.ratio}:1`);
  assert(Boolean(result.diagnosis?.explanation), "Acoustic diagnosis explanation generated", result.diagnosis?.explanation.slice(0, 50) + "...");
}

// --- TEST 2: EDM / Dance Club High-Energy Master ---
console.log("\n▶ [Mastering Test 2/3]: EDM / Dance Club Master (Heavy Sub-Bass Control)");
{
  const edmAnalysis: AnalysisResults = {
    duration: 180,
    sampleRate: 48000,
    channels: 2,
    peak: Math.pow(10, -0.1 / 20),
    rms: Math.pow(10, -10.2 / 20),
    confidence: 0.98,
    crestFactor: 10.1,
    style: AudioStyle.Electronic,
    spectralEnergy: { bass: 55, mids: 30, highs: 15 }
  };

  const platform = "club";
  const platSpec = getPlatformTarget(platform);
  const result = computeProducerMasteringPreset(edmAnalysis, edmAnalysis.style, platform);
  const preset = result.preset;

  assert(Boolean(preset), "EDM Club preset successfully calculated");
  assert(preset.eq.lowCut.frequency >= 28, "Strict sub-rumble cleanup for punchy low-end", `${preset.eq.lowCut.frequency}Hz`);
  assert(preset.compressor.threshold <= -8, "Threshold properly catches dance transients", `${preset.compressor.threshold}dB`);
  assert(preset.compressor.ratio >= 2.0, "Punchy dance compression ratio", `${preset.compressor.ratio}:1`);
  assert(preset.makeupGain > 0, "Makeup gain provided for punchy master bus", `+${preset.makeupGain}dB`);
}

// --- TEST 3: Acoustic / Classical / Jazz Audiophile Transparent Master ---
console.log("\n▶ [Mastering Test 3/3]: Audiophile Master (High Dynamic Range & Lossless Preservation)");
{
  const acousticAnalysis: AnalysisResults = {
    duration: 310,
    sampleRate: 96000,
    channels: 2,
    peak: Math.pow(10, -4.5 / 20),
    rms: Math.pow(10, -24.0 / 20),
    confidence: 0.92,
    crestFactor: 19.5,
    style: AudioStyle.Acoustic,
    spectralEnergy: { bass: 20, mids: 55, highs: 25 }
  };

  const platform = "apple";
  const result = computeProducerMasteringPreset(acousticAnalysis, acousticAnalysis.style, platform);
  const preset = result.preset;

  assert(Boolean(preset), "Acoustic audiophile preset successfully calculated");
  assert(preset.compressor.ratio >= 1.2 && preset.compressor.ratio <= 2.8, "Studio mastering compressor ratio bounded musically", `${preset.compressor.ratio}:1`);
  assert(preset.compressor.knee >= 3 && preset.compressor.knee <= 12, "Soft knee curve configured", `${preset.compressor.knee}dB`);
  assert(result.diagnosis?.recommendedBitDepth === 24, "Audiophile recommendation set to 24-bit lossless", "24-bit");
  assert(result.diagnosis?.masteringGrade.includes("24-bit Lossless"), "Mastering grade flagged as 24-bit Lossless", result.diagnosis?.masteringGrade);
}

// ============================================================================
// PART 2: SUBTITLE TESTS (5 TESTS)
// ============================================================================
console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.log("📝 PART 2: SUBTITLE TESTS (5 TESTS)");
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

// --- TEST 1: Full Thai Song Subtitles Transcribe & Sync Alignment ---
console.log("\n▶ [Subtitle Test 1/5]: Full Thai Song Subtitles Transcribe & Sync");
{
  const thaiLyrics = [
    "เมืองใหญ่เริ่มหายใจ ค่ำคืนเปลี่ยนเป็นวันใหม่",
    "เราก้าวเดินต่อไปข้างหน้า ไม่เคยหยุดยั้ง",
    "ฉันไม่ได้โดดเดี่ยว ฉันสัมผัสได้ถึงเส้นทาง",
    "เสียงดนตรีทำให้โลกสว่างไสวขึ้น",
    "โบยบินให้สูงขึ้นไปในคืนนี้",
    "พวกเรากำลังเปล่งประกายบนท้องฟ้า"
  ];

  const cues = distributeLinesByLength(thaiLyrics, 180);
  assert(cues.length === 6, "6 Thai lyric cues generated correctly");
  assert(cues[0].startTime >= 0, "First cue start time non-negative", `${cues[0].startTime}s`);
  assert(cues[5].endTime <= 180, "Last cue within song duration", `${cues[5].endTime}s`);

  // Verify chronological ordering and durations
  for (let i = 0; i < cues.length; i++) {
    assert(cues[i].endTime > cues[i].startTime, `Cue #${i + 1} has valid duration (${(cues[i].endTime - cues[i].startTime).toFixed(2)}s)`);
    if (i > 0) {
      assert(cues[i].startTime >= cues[i - 1].endTime - 0.05, `Cue #${i + 1} starts after Cue #${i}`);
    }
  }

  const srtOut = generateSrt(cues);
  assert(srtOut.includes("เมืองใหญ่เริ่มหายใจ"), "Thai text rendered without unicode corruption in SRT");
  assert(srtOut.includes("-->"), "SRT arrow syntax present");
}

// --- TEST 2: Auto-Stripping [...] Bracket Tags ---
console.log("\n▶ [Subtitle Test 2/5]: Auto-Stripping [...] Bracket Tags (Only Sung Lyrics Captured)");
{
  const rawUserLyrics = `
    [Intro]
    [Verse 1] แสงดวงดาวส่องประกายข้ามขอบฟ้า
    ใจดวงนี้ยังมีแต่เธอเสมอ [Ad-lib: yeah yeah]
    [Instrumental Solo: Guitar]
    [Chorus] โบยบินไปให้สุดขอบฟ้า [Echo]
    [Outro]
  `;

  // Test 1: stripBracketTagsFromLyrics
  const strippedText = stripBracketTagsFromLyrics(rawUserLyrics);
  assert(!strippedText.includes("["), "No opening bracket '[' remaining");
  assert(!strippedText.includes("]"), "No closing bracket ']' remaining");
  assert(!strippedText.includes("Intro"), "Intro section header removed");
  assert(!strippedText.includes("Verse 1"), "Verse 1 header removed");
  assert(!strippedText.includes("Instrumental Solo"), "Instrumental segment removed");
  assert(!strippedText.includes("Outro"), "Outro header removed");

  // Test 2: extractCleanLyricLines
  const cleanLines = extractCleanLyricLines(rawUserLyrics);
  assert(cleanLines.length === 3, "Exactly 3 sung lines extracted (all empty/bracket lines discarded)", `Found: ${cleanLines.length}`);
  assert(cleanLines[0] === "แสงดวงดาวส่องประกายข้ามขอบฟ้า", "Line 1 clean lyric match");
  assert(cleanLines[1] === "ใจดวงนี้ยังมีแต่เธอเสมอ", "Line 2 stripped ad-lib bracket match");
  assert(cleanLines[2] === "โบยบินไปให้สุดขอบฟ้า", "Line 3 stripped chorus & echo match");

  // Test 3: Cues creation from raw lyrics
  const cues = distributeLinesByLength(cleanLines, 120);
  assert(cues.length === 3, "Generated exactly 3 cues for the 3 sung lines");
  for (const c of cues) {
    assert(!/\[.*?\]/.test(c.text), `Cue "${c.text}" has zero bracket tags`);
  }
}

// --- TEST 3: Multilingual Subtitle Generation ---
console.log("\n▶ [Subtitle Test 3/5]: Multilingual Subtitle Generation (Thai, English, Japanese, Korean)");
{
  const multilingualData = [
    { en: "The city breathes, the night turns to day", th: "เมืองใหญ่เริ่มหายใจ ค่ำคืนเปลี่ยนเป็นวันใหม่", ja: "街が息づき、夜が明けていく", ko: "도시가 숨을 쉬고 밤이 낮으로 변해가" },
    { en: "Fly high, fly high tonight", th: "โบยบินให้สูงขึ้นไปในคืนนี้", ja: "高く飛べ、今夜高く飛べ", ko: "높이 날아올라, 오늘 밤 높이" }
  ];

  const langs = ["th", "en", "ja", "ko"] as const;
  for (const lang of langs) {
    const lines = multilingualData.map(d => d[lang]);
    const cues = distributeLinesByLength(lines, 60);
    assert(cues.length === 2, `Language [${lang.toUpperCase()}] produced 2 cues`);
    assert(cues[0].text === multilingualData[0][lang], `Language [${lang.toUpperCase()}] text matches source`);
    const srt = generateSrt(cues);
    assert(srt.includes(multilingualData[1][lang]), `Language [${lang.toUpperCase()}] correctly encoded in SRT export`);
  }
}

// --- TEST 4: Export Format Naming & Platform Compliance (.TH.SRT & .sbv) ---
console.log("\n▶ [Subtitle Test 4/5]: Export Naming & Compliance (.TH.SRT for FB / .sbv for YouTube)");
{
  const testTrackTitle1 = "15.เสียงจากสายไฟ";
  const cleanTitle1 = sanitizeSubtitleFilenameStem(testTrackTitle1, "ZeroDay_Lyrics");
  const srtFileName = `${cleanTitle1}.TH.SRT`;
  assert(srtFileName === "15.เสียงจากสายไฟ.TH.SRT", "Filename matches exact user spec: 15.เสียงจากสายไฟ.TH.SRT");

  const testTrackTitle2 = "พิงหลังฉันตรงนี้";
  const cleanTitle2 = sanitizeSubtitleFilenameStem(testTrackTitle2, "ZeroDay_Lyrics");
  const sbvFileName = `${cleanTitle2}.sbv`;
  assert(sbvFileName === "พิงหลังฉันตรงนี้.sbv", "Filename matches exact user spec: พิงหลังฉันตรงนี้.sbv");

  // Verify SBV timestamp syntax
  const mockCues = [
    { id: 1, startTime: 12.345, endTime: 16.789, text: "เนื้อร้องท่อนที่หนึ่ง" },
    { id: 2, startTime: 17.000, endTime: 21.500, text: "เนื้อร้องท่อนที่สอง" }
  ];

  const sbvOutput = generateSbv(mockCues);
  assert(sbvOutput.includes("0:00:12.345,0:00:16.789"), "SBV timestamp format H:MM:SS.mmm,H:MM:SS.mmm verified");
  assert(sbvOutput.includes("เนื้อร้องท่อนที่หนึ่ง"), "SBV contains text");

  const srtOutput = generateSrt(mockCues);
  assert(srtOutput.includes("00:00:12,345 --> 00:00:16,789"), "SRT timestamp format HH:MM:SS,mmm --> HH:MM:SS,mmm verified");

  const validation = validateSubtitleCues(mockCues);
  assert(validation.valid === true, "Validation passes with 0 issues", `Issues: ${validation.issues.length}`);
}

// --- TEST 5: Synthetic AudioBuffer Acoustic Energy Alignment (Offline Engine) ---
console.log("\n▶ [Subtitle Test 5/5]: Synthetic AudioBuffer Acoustic Energy Alignment (Client Aligner)");
{
  // Create a synthetic Web Audio Buffer simulation
  const sampleRate = 44100;
  const totalSeconds = 30;
  const numSamples = sampleRate * totalSeconds;

  const channelL = new Float32Array(numSamples);
  const channelR = new Float32Array(numSamples);

  // Intro: 0 to 4s silence (instrumental intro)
  // Vocals phrase 1: 4s to 12s (sine wave burst simulating vocal energy in 400Hz - 2kHz band)
  for (let i = Math.floor(4.0 * sampleRate); i < Math.floor(12.0 * sampleRate); i++) {
    const t = i / sampleRate;
    const wave = Math.sin(2 * Math.PI * 650 * t) * 0.45;
    channelL[i] = wave;
    channelR[i] = wave;
  }
  // Pause / breath: 12s to 14s (silence)
  // Vocals phrase 2: 14s to 24s (sine wave burst)
  for (let i = Math.floor(14.0 * sampleRate); i < Math.floor(24.0 * sampleRate); i++) {
    const t = i / sampleRate;
    const wave = Math.sin(2 * Math.PI * 850 * t) * 0.5;
    channelL[i] = wave;
    channelR[i] = wave;
  }
  // Outro: 24s to 30s (silence)

  const mockAudioBuffer = {
    sampleRate,
    length: numSamples,
    duration: totalSeconds,
    numberOfChannels: 2,
    getChannelData: (ch: number) => (ch === 0 ? channelL : channelR)
  } as unknown as AudioBuffer;

  const lyricLines = [
    "ท่อนร้องที่หนึ่งหลังจากอินโทรจบลง",
    "ท่อนร้องที่สองก้องกังวานไปทั่วฮอลล์"
  ];

  const alignedCues = alignLyricsToAudioBuffer(mockAudioBuffer, lyricLines);
  assert(alignedCues.length === 2, "Acoustic aligner produced 2 cues aligned to audio");
  assert(alignedCues[0].startTime >= 3.0, "First cue detected after the 4-second intro silence", `${alignedCues[0].startTime}s`);
  assert(alignedCues[1].endTime <= 26.0, "Last cue ends before the outro silence", `${alignedCues[1].endTime}s`);
  assert(alignedCues[1].startTime > alignedCues[0].endTime, "Cues do not overlap across acoustic pause", `${alignedCues[0].endTime}s -> ${alignedCues[1].startTime}s`);

  const validation = validateSubtitleCues(alignedCues);
  assert(validation.valid, "Acoustic-aligned cues are 100% valid for YouTube and Facebook export");
}

console.log("\n================================================================================");
console.log(`🎉 ALL TESTS COMPLETED SUCCESSFULLY: ${passedCount} / ${totalCount} PASSED (100%)`);
console.log("================================================================================");
