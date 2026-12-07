/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SubtitleCue } from "../types";

export interface SubtitleValidationIssue {
  index: number;
  cueId: number;
  type: "empty" | "invalid-range" | "overlap" | "too-short";
  message: string;
}

export interface SubtitleValidationResult {
  valid: boolean;
  issues: SubtitleValidationIssue[];
}

/**
 * Split seconds into integer h/m/s/fraction parts using integer math on the
 * rounded total, avoiding float errors like 73.45 % 1 * 1000 = 449.999 -> "449"
 * and carry bugs like 59.9996 -> "00:00:59,1000".
 */
function splitTime(seconds: number, fractionUnits: number) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const total = Math.round(seconds * fractionUnits);
  const frac = total % fractionUnits;
  const totalSecs = Math.floor(total / fractionUnits);
  return {
    hours: Math.floor(totalSecs / 3600),
    minutes: Math.floor((totalSecs % 3600) / 60),
    totalMinutes: Math.floor(totalSecs / 60),
    secs: totalSecs % 60,
    frac,
  };
}

/**
 * Strip all bracketed tags/sections [...] (e.g. [Verse 1], [Chorus], [Intro], [Solo], [Instrumental], [])
 * from raw lyric text or user-entered lines, returning only actual sung lyrics.
 */
export function stripBracketTagsFromLyrics(rawText: string): string {
  return String(rawText ?? "")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    // Remove any [...] block (including multiline or inline bracket tags)
    .replace(/\[[^\]]*\]/g, "")
    .split("\n")
    .map((line) => line.replace(/\s{2,}/g, " ").trim())
    .filter((line) => line.length > 0)
    .join("\n")
    .trim();
}

/**
 * Structured Lyric Line with vocal type classification:
 * - "singing": เสียงร้องหลัก (Main vocal / Singing)
 * - "adlib": เอื้อนเอ่ย / เสียงกระซิบ / แอดลิบ / เสียงคลอ (Whisper / Ad-lib / Vocalise)
 */
export interface StructuredLyricLine {
  id: number;
  text: string;
  section?: string;
  vocalType: "singing" | "adlib"; // "เสียงร้อง" | "เอื้อนเอ่ย"
  isFirstMainVocal?: boolean;     // ท่อนที่หนึ่ง (first primary singing line)
}

/**
 * Parse raw lyrics text containing bracket section headers like:
 * [Intro: Female Whisper]
 * ลบไม่ได้…
 * [Chorus: Female]
 * ลบแชท ลบรูป ลบเบอร์
 * 
 * Rules:
 * 1. STRICTLY IGNORES any [...] bracket line - brackets are NEVER counted as lyrics or cue lines!
 * 2. Distinguishes between "เสียงร้อง" (Main Singing) and "เอื้อนเอ่ย" (Whisper / Ad-lib / Murmur / Parentheses).
 * 3. Identifies the exact "ท่อนที่หนึ่ง" (first sung line) for precise audio onset synchronization.
 */
export function parseStructuredLyrics(rawText: string): StructuredLyricLine[] {
  const lines = String(rawText ?? "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  const result: StructuredLyricLine[] = [];
  
  let currentSection = "";
  let isAdlibSection = false;
  let foundFirstSinging = false;
  let nextId = 1;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Check if entire line is a bracket tag like [Intro: Female Whisper], [Chorus: Female], [Verse 1]
    const sectionMatch = trimmed.match(/^\[(.*?)\]$/);
    if (sectionMatch) {
      currentSection = sectionMatch[1].trim();
      const lowerSec = currentSection.toLowerCase();
      // Detect if this section is whisper / intro / outro / spoken / ad-lib ("เอื้อนเอ่ย")
      isAdlibSection = /whisper|กระซิบ|เอื้อน|adlib|ad-lib|spoken|humming|intro|outro|bgv|backing/.test(lowerSec);
      // NOTE: We do NOT increment nextId, nor do we add brackets to lyrics.
      continue;
    }

    // Strip any inline bracket tags like "คำร้อง [Chorus]" -> "คำร้อง"
    const cleanedText = trimmed.replace(/\[[^\]]*\]/g, "").replace(/\s{2,}/g, " ").trim();
    if (!cleanedText) continue;

    // Determine if this line is "เอื้อนเอ่ย" (ad-lib / whisper / murmur)
    // Criteria:
    // 1. Located in an adlib/whisper section
    // 2. Wrapped in parentheses like (ลบไม่ได้…) or (ไม่ได้…)
    // 3. Short murmur ending with ellipsis "…" like "ลบไม่ได้…" or starting with "..."
    const isParenthetical = /^\(.*\)$/.test(cleanedText);
    const isEllipsisAdlib = /(?:…|\.\.\.)$/.test(cleanedText) && cleanedText.length <= 18;
    const isAdlib = isAdlibSection || isParenthetical || isEllipsisAdlib;

    const vocalType: "singing" | "adlib" = isAdlib ? "adlib" : "singing";
    let isFirstMainVocal = false;

    if (vocalType === "singing" && !foundFirstSinging) {
      isFirstMainVocal = true;
      foundFirstSinging = true;
    }

    result.push({
      id: nextId++,
      text: cleanedText,
      section: currentSection || undefined,
      vocalType,
      isFirstMainVocal,
    });
  }

  return result;
}

/**
 * Extract an array of clean sung lyric lines with all [...] tags and empty lines removed.
 */
export function extractCleanLyricLines(rawText: string): string[] {
  const cleaned = stripBracketTagsFromLyrics(rawText);
  if (!cleaned) return [];
  return cleaned
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

/** Prepare cue text for block formats (SRT/VTT/SBV): strip [...] tags and remove blank lines. */
export function cleanCueText(text: string): string {
  return String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/\[[^\]]*\]/g, "")
    .split("\n")
    .map((line) => line.replace(/\s{2,}/g, " ").trim())
    .filter((line) => line.length > 0)
    .join("\n")
    .trim();
}

/** Guarantee start >= 0 and finite. */
export function safeStart(cue: Pick<SubtitleCue, "startTime">): number {
  return Number.isFinite(cue.startTime) && cue.startTime >= 0 ? cue.startTime : 0;
}

/** Guarantee end > start so players (YouTube/Facebook/Premiere/CapCut) don't drop or reject cues. */
export function safeEnd(cue: Pick<SubtitleCue, "startTime" | "endTime">, minDuration: number = 0.5): number {
  const start = safeStart(cue);
  if (Number.isFinite(cue.endTime) && cue.endTime > start + 0.001) {
    return cue.endTime;
  }
  return Number((start + minDuration).toFixed(3));
}

function prepareSortedCues(cues: SubtitleCue[]): SubtitleCue[] {
  return [...cues]
    .map((cue, idx) => {
      const text = cleanCueText(cue.text);
      const startTime = Number(safeStart(cue).toFixed(3));
      const endTime = Number(safeEnd({ startTime, endTime: cue.endTime }).toFixed(3));
      return {
        ...cue,
        id: Number.isFinite(cue.id) ? cue.id : idx + 1,
        startTime,
        endTime,
        text,
      };
    })
    .filter((c) => c.text.length > 0)
    .sort((a, b) => (a.startTime - b.startTime) || (a.endTime - b.endTime));
}

/**
 * Normalize cues: clean text, clamp invalid times, sort chronologically, optionally fix overlaps, and re-index.
 */
export function normalizeSubtitleCues(
  cues: SubtitleCue[],
  options: { fixOverlaps?: boolean; minDuration?: number; maxDuration?: number } = {}
): SubtitleCue[] {
  const { fixOverlaps = false, minDuration = 0.4, maxDuration } = options;
  const prepared = prepareSortedCues(cues).map((c) => {
    let start = c.startTime;
    let end = Math.max(start + minDuration, c.endTime);
    if (typeof maxDuration === "number" && Number.isFinite(maxDuration) && maxDuration > minDuration) {
      start = Math.min(start, Math.max(0, maxDuration - minDuration));
      end = Math.min(maxDuration, Math.max(start + minDuration, end));
    }
    return {
      ...c,
      startTime: Number(start.toFixed(3)),
      endTime: Number(end.toFixed(3)),
    };
  });

  if (fixOverlaps && prepared.length > 1) {
    for (let i = 1; i < prepared.length; i++) {
      const prev = prepared[i - 1];
      const curr = prepared[i];
      if (curr.startTime < prev.endTime) {
        const trimmedPrevEnd = Number(Math.max(prev.startTime + minDuration, curr.startTime - 0.02).toFixed(3));
        if (trimmedPrevEnd <= curr.startTime) {
          prev.endTime = trimmedPrevEnd;
        } else {
          prev.endTime = Number((prev.startTime + minDuration).toFixed(3));
          curr.startTime = prev.endTime;
          curr.endTime = Number(Math.max(curr.startTime + minDuration, curr.endTime).toFixed(3));
        }
      }
    }
  }

  return prepared.map((cue, index) => ({
    ...cue,
    id: index + 1,
  }));
}

/**
 * Validate cues against .SRT (Facebook/Premiere/CapCut) and .SBV (YouTube Studio) rules.
 */
export function validateSubtitleCues(cues: SubtitleCue[]): SubtitleValidationResult {
  const issues: SubtitleValidationIssue[] = [];
  const validCues = [...cues]
    .map((c, idx) => ({ cue: c, idx }))
    .sort((a, b) => safeStart(a.cue) - safeStart(b.cue));

  for (let i = 0; i < validCues.length; i++) {
    const { cue, idx } = validCues[i];
    const labelIdx = idx + 1;
    const text = cleanCueText(cue.text);

    if (!text) {
      issues.push({
        index: idx,
        cueId: cue.id,
        type: "empty",
        message: `ท่อนที่ ${labelIdx}: ไม่มีข้อความซับไตเติล`,
      });
      continue;
    }

    if (!Number.isFinite(cue.startTime) || !Number.isFinite(cue.endTime) || cue.startTime < 0 || cue.endTime <= cue.startTime) {
      issues.push({
        index: idx,
        cueId: cue.id,
        type: "invalid-range",
        message: `ท่อนที่ ${labelIdx}: เวลาไม่ถูกต้อง (OUT ต้องมากกว่า IN)`,
      });
      continue;
    }

    if (cue.endTime - cue.startTime < 0.2) {
      issues.push({
        index: idx,
        cueId: cue.id,
        type: "too-short",
        message: `ท่อนที่ ${labelIdx}: แสดงสั้นเกินไป (< 0.2 วิ)`,
      });
    }

    if (i > 0) {
      const prev = validCues[i - 1].cue;
      if (Number.isFinite(prev.endTime) && cue.startTime < prev.endTime - 0.005) {
        issues.push({
          index: idx,
          cueId: cue.id,
          type: "overlap",
          message: `ท่อนที่ ${labelIdx}: เวลาเริ่มทับซ้อนกับท่อนก่อนหน้า`,
        });
      }
    }
  }

  return { valid: issues.length === 0, issues };
}

/**
 * Format seconds into SRT timestamp format: HH:MM:SS,mmm
 * Example: 73.45 -> "00:01:13,450"
 */
export function formatSrtTimestamp(seconds: number): string {
  const { hours, minutes, secs, frac: millis } = splitTime(seconds, 1000);

  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  const mmm = String(millis).padStart(3, "0");

  return `${hh}:${mm}:${ss},${mmm}`;
}

/**
 * Format seconds into YouTube SubViewer (.sbv) timestamp format: H:MM:SS.mmm
 * Example: 73.45 -> "0:01:13.450"
 */
export function formatSbvTimestamp(seconds: number): string {
  const { hours, minutes, secs, frac: millis } = splitTime(seconds, 1000);

  const mm = String(minutes).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  const mmm = String(millis).padStart(3, "0");

  return `${hours}:${mm}:${ss}.${mmm}`;
}

/**
 * Format seconds into WebVTT (.vtt) timestamp format: HH:MM:SS.mmm
 * Example: 73.45 -> "00:01:13.450"
 */
export function formatVttTimestamp(seconds: number): string {
  const { hours, minutes, secs, frac: millis } = splitTime(seconds, 1000);

  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  const mmm = String(millis).padStart(3, "0");

  return `${hh}:${mm}:${ss}.${mmm}`;
}

/**
 * Format seconds into LRC Karaoke format: [MM:SS.xx]
 * Example: 73.45 -> "[01:13.45]"
 */
export function formatLrcTimestamp(seconds: number): string {
  const { totalMinutes: minutes, secs, frac: hundredths } = splitTime(seconds, 100);

  const mm = String(minutes).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  const xx = String(hundredths).padStart(2, "0");

  return `[${mm}:${ss}.${xx}]`;
}

/**
 * Format seconds into Advanced SubStation Alpha (.ass) timestamp format: H:MM:SS.cc
 * Example: 73.45 -> "0:01:13.45"
 */
export function formatAssTimestamp(seconds: number): string {
  const { hours, minutes, secs, frac: centis } = splitTime(seconds, 100);
  const mm = String(minutes).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  const cc = String(centis).padStart(2, "0");
  return `${hours}:${mm}:${ss}.${cc}`;
}

/**
 * Format seconds into standard display format: M:SS.d
 */
export function formatDisplayTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00.0";
  const { totalMinutes: mins, secs, frac: decimals } = splitTime(seconds, 10);
  return `${mins}:${String(secs).padStart(2, "0")}.${decimals}`;
}

/**
 * Generate standard .SRT (SubRip) subtitle string
 * Compatible with Facebook Videos, YouTube, Premiere Pro, CapCut, DaVinci Resolve, Final Cut Pro.
 */
export function generateSrt(cues: SubtitleCue[]): string {
  const prepared = prepareSortedCues(cues);
  if (prepared.length === 0) return "";
  return prepared
    .map((cue, index) => {
      const num = index + 1;
      const start = formatSrtTimestamp(cue.startTime);
      const end = formatSrtTimestamp(cue.endTime);
      return `${num}\n${start} --> ${end}\n${cue.text}\n`;
    })
    .join("\n");
}

/**
 * Generate standard .SBV (YouTube SubViewer) subtitle string
 * Natively supported in YouTube Creator Studio Subtitle upload.
 */
export function generateSbv(cues: SubtitleCue[]): string {
  const prepared = prepareSortedCues(cues);
  if (prepared.length === 0) return "";
  return prepared
    .map((cue) => {
      const start = formatSbvTimestamp(cue.startTime);
      const end = formatSbvTimestamp(cue.endTime);
      return `${start},${end}\n${cue.text}\n`;
    })
    .join("\n");
}

/**
 * Generate plain text (.txt) file content containing only clean sung lyric lines
 * (all [...] tags stripped, ready for lyric sheets / copy-paste).
 */
export function generateTxt(cues: SubtitleCue[]): string {
  return cues
    .map((c) => cleanCueText(c.text))
    .filter(Boolean)
    .join("\n");
}

/**
 * Generate standard WebVTT (.vtt) file content
 */
export function generateVtt(cues: SubtitleCue[], language: string = "th"): string {
  const cleanLang = (language || "th").replace(/[^a-zA-Z0-9-]/g, "") || "th";
  const header = `WEBVTT\nKind: captions\nLanguage: ${cleanLang}\n\n`;
  const prepared = prepareSortedCues(cues);
  if (prepared.length === 0) return header;
  const body = prepared
    .map((cue, index) => {
      const num = index + 1;
      const start = formatVttTimestamp(cue.startTime);
      const end = formatVttTimestamp(cue.endTime);
      const safeText = cue.text.replace(/-->/g, "->");
      return `${num}\n${start} --> ${end}\n${safeText}\n`;
    })
    .join("\n");
  return header + body;
}

/**
 * Generate .LRC (Synced Karaoke Lyrics) file content
 */
export function generateLrc(cues: SubtitleCue[], title?: string, artist?: string): string {
  const meta = [
    title ? `[ti:${title}]` : null,
    artist ? `[ar:${artist}]` : null,
    `[by:AURA Master Subtitle Studio]`,
    ""
  ].filter((x) => x !== null).join("\n");

  const lines = prepareSortedCues(cues)
    .map((cue) => `${formatLrcTimestamp(cue.startTime)}${cue.text.replace(/\n+/g, " ")}`)
    .join("\n");

  return (meta ? meta + "\n" : "") + lines;
}

/**
 * Generate .ASS (Advanced SubStation Alpha) file content
 */
export function generateAss(cues: SubtitleCue[], title: string = "Subtitles"): string {
  const safeTitle = String(title || "Subtitles").replace(/[\r\n]+/g, " ");
  const header = `[Script Info]\nTitle: ${safeTitle}\nScriptType: v4.00+\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,20,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,1,2,10,10,18,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;
  const events = prepareSortedCues(cues)
    .map((cue) => {
      const start = formatAssTimestamp(cue.startTime);
      const end = formatAssTimestamp(cue.endTime);
      const text = cue.text.replace(/\n+/g, "\\N");
      return `Dialogue: 0,${start},${end},Default,,0,0,0,,${text}`;
    })
    .join("\n");
  return header + events + (events ? "\n" : "");
}

/**
 * Generate YouTube Description text with clickable chapter/lyric timestamps
 */
export function generateYoutubeDescription(
  cues: SubtitleCue[], 
  title: string = "Track", 
  artist: string = "Artist"
): string {
  const header = `🎵 "${title}" by ${artist}\n(Official Master Audio with Synced Lyrics)\n\n⏱️ TIMESTAMPS / LYRICS:\n`;
  const timestampList = prepareSortedCues(cues)
    .map((cue) => {
      const mins = Math.floor(cue.startTime / 60);
      const secs = Math.floor(cue.startTime % 60);
      const timeStr = `${mins}:${String(secs).padStart(2, "0")}`;
      return `${timeStr} ${cue.text.replace(/\n+/g, " ")}`;
    })
    .join("\n");

  const footer = `\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n✨ Mastered & Synced with AURA Subtitle Studio\n© 2026 ${artist}. All rights reserved.`;
  return header + timestampList + footer;
}

/**
 * Parse timestamp strings like "00:01:13,450", "0:01:13.450", "01:13.45", or "73.45" into seconds.
 */
export function parseSubtitleTimestamp(raw: string): number | null {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(",", ".");
  if (/^\d+(?:\.\d+)?$/.test(cleaned)) {
    const val = Number(cleaned);
    return Number.isFinite(val) ? val : null;
  }

  const parts = cleaned.split(":");
  if (parts.length === 3) {
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    const s = Number(parts[2]);
    if ([h, m, s].every(Number.isFinite) && h >= 0 && m >= 0 && s >= 0) {
      return Number((h * 3600 + m * 60 + s).toFixed(3));
    }
  } else if (parts.length === 2) {
    const m = Number(parts[0]);
    const s = Number(parts[1]);
    if ([m, s].every(Number.isFinite) && m >= 0 && s >= 0) {
      return Number((m * 60 + s).toFixed(3));
    }
  }
  return null;
}

/**
 * Parse .SRT (SubRip) text into SubtitleCue[].
 */
export function parseSrt(content: string): SubtitleCue[] {
  const normalized = content.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!normalized) return [];

  const blocks = normalized.split(/\n\s*\n+/);
  const cues: SubtitleCue[] = [];

  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trimEnd());
    const timingIdx = lines.findIndex((l) => l.includes("-->"));
    if (timingIdx === -1) continue;

    const timingLine = lines[timingIdx];
    const [startRaw, endRawWithSettings] = timingLine.split("-->").map((s) => s.trim());
    const endRaw = (endRawWithSettings || "").split(/\s+/)[0];
    const startTime = parseSubtitleTimestamp(startRaw);
    const endTime = parseSubtitleTimestamp(endRaw);
    if (startTime === null || endTime === null) continue;

    const text = cleanCueText(lines.slice(timingIdx + 1).join("\n"));
    if (!text) continue;

    cues.push({
      id: cues.length + 1,
      startTime,
      endTime: endTime > startTime ? endTime : startTime + 0.5,
      text,
      vocalEnergy: 85,
    });
  }

  return normalizeSubtitleCues(cues);
}

/**
 * Parse .SBV (YouTube SubViewer) text into SubtitleCue[].
 */
export function parseSbv(content: string): SubtitleCue[] {
  const normalized = content.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!normalized) return [];

  const lines = normalized.split("\n");
  const cues: SubtitleCue[] = [];
  const headerRe = /^(\d+:\d{1,2}:\d{1,2}(?:[.,]\d{1,3})?)\s*,\s*(\d+:\d{1,2}:\d{1,2}(?:[.,]\d{1,3})?)\s*$/;

  let currentStart: number | null = null;
  let currentEnd: number | null = null;
  let textLines: string[] = [];

  const flushCue = () => {
    if (currentStart !== null && currentEnd !== null) {
      const text = cleanCueText(textLines.join("\n"));
      if (text) {
        cues.push({
          id: cues.length + 1,
          startTime: currentStart,
          endTime: currentEnd > currentStart ? currentEnd : currentStart + 0.5,
          text,
          vocalEnergy: 85,
        });
      }
    }
    currentStart = null;
    currentEnd = null;
    textLines = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const match = line.match(headerRe);
    if (match) {
      flushCue();
      currentStart = parseSubtitleTimestamp(match[1]);
      currentEnd = parseSubtitleTimestamp(match[2]);
    } else if (line === "" && currentStart !== null && textLines.length > 0) {
      flushCue();
    } else if (currentStart !== null && line !== "") {
      textLines.push(rawLine.trimEnd());
    }
  }
  flushCue();

  return normalizeSubtitleCues(cues);
}

/**
 * Parse .VTT (WebVTT) text into SubtitleCue[].
 */
export function parseVtt(content: string): SubtitleCue[] {
  const stripped = content
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/^WEBVTT[^\n]*\n(?:[^\n]*\n)*?\n/i, "");
  return parseSrt(stripped);
}

/**
 * Parse .LRC (Synced Karaoke Lyrics) text into SubtitleCue[].
 */
export function parseLrc(content: string, fallbackDuration: number = 180): SubtitleCue[] {
  const lines = content.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  const rawCues: Array<{ startTime: number; text: string }> = [];
  const tagRe = /\[(\d{1,3}:\d{2}(?:[.:]\d{1,3})?)\]/g;

  for (const line of lines) {
    const matches = [...line.matchAll(tagRe)];
    if (matches.length === 0) continue;
    const text = cleanCueText(line.replace(tagRe, ""));
    if (!text) continue;
    for (const m of matches) {
      const t = parseSubtitleTimestamp(m[1]);
      if (t !== null) rawCues.push({ startTime: t, text });
    }
  }

  rawCues.sort((a, b) => a.startTime - b.startTime);
  const cues: SubtitleCue[] = rawCues.map((item, idx) => {
    const nextStart = rawCues[idx + 1]?.startTime;
    const endTime = nextStart !== undefined
      ? Math.max(item.startTime + 0.5, Number((nextStart - 0.1).toFixed(3)))
      : Math.min(Math.max(item.startTime + 4, fallbackDuration), item.startTime + 5);
    return {
      id: idx + 1,
      startTime: item.startTime,
      endTime,
      text: item.text,
      vocalEnergy: 85,
    };
  });

  return normalizeSubtitleCues(cues);
}

/**
 * Auto-detect and parse an imported subtitle or lyric file (.sbv, .srt, .vtt, .lrc, .txt).
 */
export function parseSubtitleFile(
  filename: string,
  content: string,
  fallbackDuration: number = 180
): { cues: SubtitleCue[]; detectedFormat: "sbv" | "srt" | "vtt" | "lrc" | "txt" } {
  const ext = (filename.split(".").pop() || "").toLowerCase();
  const sample = content.trim();

  if (ext === "sbv" || /^\d+:\d{2}:\d{2}\.\d{3},\d+:\d{2}:\d{2}\.\d{3}/m.test(sample)) {
    const cues = parseSbv(content);
    if (cues.length > 0) return { cues, detectedFormat: "sbv" };
  }
  if (ext === "vtt" || /^WEBVTT/i.test(sample)) {
    const cues = parseVtt(content);
    if (cues.length > 0) return { cues, detectedFormat: "vtt" };
  }
  if (ext === "srt" || sample.includes("-->")) {
    const cues = parseSrt(content);
    if (cues.length > 0) return { cues, detectedFormat: "srt" };
  }
  if (ext === "lrc" || /\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/.test(sample)) {
    const cues = parseLrc(content, fallbackDuration);
    if (cues.length > 0) return { cues, detectedFormat: "lrc" };
  }

  // Fallback: plain lyric lines distributed by syllable/character weight (all [...] tags removed)
  const lines = extractCleanLyricLines(content);
  return { cues: distributeLinesByLength(lines, fallbackDuration), detectedFormat: "txt" };
}

/**
 * Distribute plain or structured lyric lines proportionally by readable character length when no audio is present.
 */
export function distributeLinesByLength(
  input: Array<string | StructuredLyricLine> | string,
  totalDuration: number = 180
): SubtitleCue[] {
  let structured: StructuredLyricLine[] = [];
  if (typeof input === "string") {
    structured = parseStructuredLyrics(input);
  } else if (Array.isArray(input)) {
    if (input.length > 0 && typeof input[0] === "object" && "vocalType" in input[0]) {
      structured = input as StructuredLyricLine[];
    } else {
      structured = parseStructuredLyrics((input as string[]).join("\n"));
    }
  }

  if (structured.length === 0) return [];

  const dur = Math.max(structured.length * 1.5, Number.isFinite(totalDuration) ? totalDuration : 180);
  const intro = dur > 40 ? Math.min(8, dur * 0.06) : dur > 15 ? 1.5 : 0.2;
  const outro = dur > 40 ? Math.min(5, dur * 0.04) : 0.5;
  const usable = Math.max(structured.length * 1.2, dur - intro - outro);

  const weights = structured.map((l) =>
    l.vocalType === "adlib"
      ? Math.max(3, Math.min(12, l.text.length * 0.7))
      : Math.max(5, l.text.replace(/[\s.,!?'"()\-—]/g, "").length)
  );
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  let cursor = intro;
  const cues: SubtitleCue[] = structured.map((line, idx) => {
    const slot = (weights[idx] / totalWeight) * usable;
    const startTime = Number(cursor.toFixed(2));
    const endTime = Number(Math.min(dur - 0.1, startTime + Math.max(0.9, slot - 0.12)).toFixed(2));
    cursor += slot;
    return {
      id: idx + 1,
      startTime,
      endTime: endTime > startTime ? endTime : Number((startTime + 1.0).toFixed(2)),
      text: line.text,
      vocalEnergy: line.vocalType === "singing" ? 85 : 65,
      vocalType: line.vocalType,
      isFirstMainVocal: line.isFirstMainVocal,
      sectionTag: line.section,
    };
  });

  return normalizeSubtitleCues(cues, { fixOverlaps: true });
}

/**
 * Align provided lyric lines to actual vocal-band (250Hz - 3800Hz) acoustic activity in an AudioBuffer.
 * - STRICTLY ignores any [...] bracket lines.
 * - Distinguishes between "เสียงร้อง" (Main Vocal) and "เอื้อนเอ่ย" (Ad-lib / Whisper / Vocalise).
 * - Accurately locks the first sung line ("ท่อนที่หนึ่ง", e.g. Chorus / Verse 1) to the actual singing vocal onset!
 */
export function alignLyricsToAudioBuffer(
  audioBuffer: AudioBuffer,
  rawInput: Array<string | StructuredLyricLine> | string
): SubtitleCue[] {
  let structured: StructuredLyricLine[] = [];
  if (typeof rawInput === "string") {
    structured = parseStructuredLyrics(rawInput);
  } else if (Array.isArray(rawInput)) {
    if (rawInput.length > 0 && typeof rawInput[0] === "object" && "vocalType" in rawInput[0]) {
      structured = rawInput as StructuredLyricLine[];
    } else {
      structured = parseStructuredLyrics((rawInput as string[]).join("\n"));
    }
  }

  if (structured.length === 0) return [];

  const duration = audioBuffer.duration;
  const sr = audioBuffer.sampleRate;
  const numChannels = audioBuffer.numberOfChannels;
  const totalSamples = audioBuffer.length;

  // Frame size = 50ms
  const frameSec = 0.05;
  const frameSamples = Math.max(1, Math.floor(sr * frameSec));
  const numFrames = Math.max(1, Math.floor(totalSamples / frameSamples));

  const channelData: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channelData.push(audioBuffer.getChannelData(ch));
  }

  const rawEnergy = new Float32Array(numFrames);
  let prevIn = 0;
  let prevHp = 0;
  let prevLp = 0;
  const stride = sr > 24000 ? 2 : 1;
  const effDt = stride / sr;
  const effAlphaHp = (1 / (2 * Math.PI * 250)) / ((1 / (2 * Math.PI * 250)) + effDt);
  const effAlphaLp = effDt / ((1 / (2 * Math.PI * 3800)) + effDt);

  for (let f = 0; f < numFrames; f++) {
    const startIdx = f * frameSamples;
    const endIdx = Math.min(totalSamples, startIdx + frameSamples);
    let sumSq = 0;
    let count = 0;
    for (let i = startIdx; i < endIdx; i += stride) {
      let mono = 0;
      for (let ch = 0; ch < numChannels; ch++) mono += channelData[ch][i];
      mono /= numChannels;

      const hp = effAlphaHp * (prevHp + mono - prevIn);
      prevIn = mono;
      prevHp = hp;
      const lp = prevLp + effAlphaLp * (hp - prevLp);
      prevLp = lp;

      sumSq += lp * lp;
      count++;
    }
    rawEnergy[f] = count > 0 ? Math.sqrt(sumSq / count) : 0;
  }

  // Smooth over 5 frames (250ms)
  const smooth = new Float32Array(numFrames);
  for (let f = 0; f < numFrames; f++) {
    let acc = 0;
    let cnt = 0;
    for (let k = -2; k <= 2; k++) {
      const idx = f + k;
      if (idx >= 0 && idx < numFrames) {
        acc += rawEnergy[idx];
        cnt++;
      }
    }
    smooth[f] = cnt > 0 ? acc / cnt : 0;
  }

  // Energy distribution percentiles
  const sortedE = Array.from(smooth).sort((a, b) => a - b);
  const p15 = sortedE[Math.floor(sortedE.length * 0.15)] ?? 0;
  const p50 = sortedE[Math.floor(sortedE.length * 0.50)] ?? 0.02;
  const p85 = sortedE[Math.floor(sortedE.length * 0.85)] ?? 0.05;
  const threshold = p15 + (p85 - p15) * 0.20;

  // Active vocal segments
  const rawSegments: Array<{ start: number; end: number; energy: number }> = [];
  let segStart = -1;
  for (let f = 0; f < numFrames; f++) {
    const active = smooth[f] > threshold;
    if (active && segStart === -1) {
      segStart = f;
    } else if (!active && segStart !== -1) {
      rawSegments.push({ start: segStart * frameSec, end: f * frameSec, energy: 85 });
      segStart = -1;
    }
  }
  if (segStart !== -1) {
    rawSegments.push({ start: segStart * frameSec, end: duration, energy: 85 });
  }

  // Merge segments separated by gaps < 0.45s and discard blips < 0.35s
  const merged: Array<{ start: number; end: number }> = [];
  for (const seg of rawSegments) {
    if (merged.length > 0 && seg.start - merged[merged.length - 1].end < 0.45) {
      merged[merged.length - 1].end = seg.end;
    } else {
      merged.push({ start: seg.start, end: seg.end });
    }
  }
  const activeRegions = merged.filter((s) => s.end - s.start >= 0.38);

  // Identify index of "ท่อนที่หนึ่ง" (the first primary singing vocal line)
  let idxFirstSinging = structured.findIndex((l) => l.isFirstMainVocal);
  if (idxFirstSinging === -1) {
    idxFirstSinging = structured.findIndex((l) => l.vocalType === "singing");
  }
  if (idxFirstSinging === -1) idxFirstSinging = 0;

  // Detect Acoustic Onset of First Singing Vocal ("จับเสียงร้องตามท่อนที่หนึ่ง")
  const singingThreshold = p15 + (p85 - p15) * 0.36;
  let firstSingingFrame = -1;
  for (let f = 0; f < numFrames - 8; f++) {
    // Look for at least 6 of 8 frames with clear sustained vocal resonance
    let highCount = 0;
    for (let k = 0; k < 8; k++) {
      if (smooth[f + k] > singingThreshold) highCount++;
    }
    if (highCount >= 6) {
      firstSingingFrame = f;
      break;
    }
  }

  // Trace back to the actual rising slope onset
  let singingOnsetTime: number;
  if (firstSingingFrame !== -1) {
    let onsetF = firstSingingFrame;
    while (onsetF > 0 && smooth[onsetF] > threshold && onsetF > firstSingingFrame - 10) {
      onsetF--;
    }
    singingOnsetTime = Number((onsetF * frameSec).toFixed(2));
  } else {
    singingOnsetTime = activeRegions[0]?.start ?? (duration > 30 ? 6.0 : 1.0);
  }

  // If there are intro whisper / "เอื้อนเอ่ย" lines before the first singing phrase:
  const cues: SubtitleCue[] = [];

  if (idxFirstSinging > 0) {
    const introLines = structured.slice(0, idxFirstSinging);
    const introEnd = Math.max(1.2, singingOnsetTime - 0.35);
    const introStart = Math.max(0.4, introEnd - Math.min(8.0, introLines.length * 2.5));
    const introDur = Math.max(introLines.length * 1.0, introEnd - introStart);

    introLines.forEach((line, idx) => {
      const step = introDur / introLines.length;
      const st = Number((introStart + idx * step).toFixed(2));
      const et = Number(Math.min(introEnd, st + step - 0.1).toFixed(2));
      cues.push({
        id: line.id,
        startTime: st,
        endTime: Math.max(st + 0.8, et),
        text: line.text,
        vocalEnergy: 65,
        vocalType: line.vocalType,
        isFirstMainVocal: false,
        sectionTag: line.section,
      });
    });
  }

  // Align remaining lines (starting with "ท่อนที่หนึ่ง" anchored to singingOnsetTime)
  const remainingLines = structured.slice(idxFirstSinging);
  const remainingRegions = activeRegions
    .map((r) => ({
      start: Math.max(singingOnsetTime, r.start),
      end: r.end,
    }))
    .filter((r) => r.end - r.start >= 0.3);

  const totalRemainActiveDur = remainingRegions.reduce((acc, r) => acc + (r.end - r.start), 0);
  const minRequiredDur = remainingLines.length * 1.1;

  if (remainingRegions.length === 0 || totalRemainActiveDur < minRequiredDur) {
    const baseEnd = Math.max(singingOnsetTime + minRequiredDur, duration - 0.5);
    const span = Math.max(minRequiredDur, baseEnd - singingOnsetTime);
    const fallbackCues = distributeLinesByLength(remainingLines, span);
    const shifted = fallbackCues.map((c) => ({
      ...c,
      startTime: Number((c.startTime + singingOnsetTime).toFixed(2)),
      endTime: Number(Math.min(duration, c.endTime + singingOnsetTime).toFixed(2)),
    }));
    return normalizeSubtitleCues([...cues, ...shifted], { fixOverlaps: true, maxDuration: duration });
  }

  // Weights for remaining lines: compact for "เอื้อนเอ่ย", full for "เสียงร้อง"
  const weights = remainingLines.map((l) =>
    l.vocalType === "adlib"
      ? Math.max(3, Math.min(10, l.text.length * 0.6))
      : Math.max(5, l.text.replace(/[\s.,!?'"()\-—]/g, "").length)
  );
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  const mapActiveTimeToTrack = (activePos: number): number => {
    let rem = Math.max(0, activePos);
    for (const reg of remainingRegions) {
      const len = reg.end - reg.start;
      if (rem <= len) return reg.start + rem;
      rem -= len;
    }
    return remainingRegions[remainingRegions.length - 1].end;
  };

  const snapToValley = (t: number, minT: number, maxT: number): number => {
    const centerFrame = Math.round(t / frameSec);
    const searchFrames = 6;
    let bestFrame = centerFrame;
    let bestVal = Infinity;
    for (let f = centerFrame - searchFrames; f <= centerFrame + searchFrames; f++) {
      if (f <= 0 || f >= numFrames - 1) continue;
      const ft = f * frameSec;
      if (ft <= minT + 0.3 || ft >= maxT - 0.3) continue;
      if (smooth[f] < bestVal) {
        bestVal = smooth[f];
        bestFrame = f;
      }
    }
    return bestFrame * frameSec;
  };

  let activeCursor = 0;
  for (let i = 0; i < remainingLines.length; i++) {
    const line = remainingLines[i];
    const share = (weights[i] / totalWeight) * totalRemainActiveDur;
    const rawStart = i === 0 ? singingOnsetTime : mapActiveTimeToTrack(activeCursor);
    activeCursor += share;
    const rawEnd = mapActiveTimeToTrack(activeCursor);

    const prevEnd = cues.length > 0 ? cues[cues.length - 1].endTime : 0;
    const startTime = i === 0 ? singingOnsetTime : Math.max(prevEnd + 0.04, rawStart);
    const candidateEnd = i < remainingLines.length - 1 ? snapToValley(rawEnd, startTime, rawEnd + 0.4) : rawEnd;
    const maxDur = line.vocalType === "adlib" ? 2.8 : 8.0;
    const endTime = Math.min(duration, Math.min(startTime + maxDur, Math.max(startTime + 0.8, candidateEnd - 0.06)));

    const f0 = Math.max(0, Math.floor(startTime / frameSec));
    const f1 = Math.min(numFrames - 1, Math.ceil(endTime / frameSec));
    let sumE = 0;
    for (let f = f0; f <= f1; f++) sumE += smooth[f];
    const avgE = f1 >= f0 ? sumE / (f1 - f0 + 1) : p85;
    const normEnergy = Math.round(Math.max(55, Math.min(99, (avgE / Math.max(p85, 1e-4)) * 88)));

    cues.push({
      id: line.id,
      startTime: Number(startTime.toFixed(2)),
      endTime: Number(endTime.toFixed(2)),
      text: line.text,
      vocalEnergy: normEnergy,
      vocalType: line.vocalType,
      isFirstMainVocal: line.isFirstMainVocal,
      sectionTag: line.section,
    });
  }

  return normalizeSubtitleCues(cues, { fixOverlaps: true, maxDuration: duration });
}

/**
 * Shift all cues by delta offset (e.g. +0.2s or -0.5s)
 */
export function adjustCuesOffset(
  cues: SubtitleCue[], 
  offsetSeconds: number, 
  maxDuration: number = 3600
): SubtitleCue[] {
  return cues.map((cue) => {
    const origDur = Math.max(0.5, safeEnd(cue) - safeStart(cue));
    const newStart = Math.max(0, Number((safeStart(cue) + offsetSeconds).toFixed(3)));
    const newEnd = Math.min(
      Math.max(newStart + 0.5, maxDuration),
      Math.max(newStart + 0.5, Number((newStart + origDur).toFixed(3)))
    );
    return {
      ...cue,
      startTime: newStart,
      endTime: newEnd
    };
  });
}

/**
 * Helper to encode an AudioBuffer downsampled to Mono WAV Base64 for fast AI API transfer.
 * Adapts sample rate automatically for longer tracks so full songs fit comfortably under upload limits.
 */
export async function encodeAudioBufferToWavBase64(
  audioBuffer: AudioBuffer,
  maxDurationSec: number = 420
): Promise<string> {
  const duration = Math.min(audioBuffer.duration, maxDurationSec);
  // 16kHz up to 4 min (~7.7MB raw), 12kHz up to 6 min, 8kHz up to 7 min (~6.7MB raw)
  const targetSampleRate = duration <= 240 ? 16000 : duration <= 360 ? 12000 : 8000;
  const targetLength = Math.max(1, Math.floor(duration * targetSampleRate));

  // OfflineAudioContext for high-speed resampling and mixing down to mono
  const offlineCtx = new OfflineAudioContext(1, targetLength, targetSampleRate);
  const source = offlineCtx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offlineCtx.destination);
  source.start(0);

  const renderedBuffer = await offlineCtx.startRendering();
  const pcmData = renderedBuffer.getChannelData(0);

  // Create WAV header & 16-bit PCM
  const wavBuffer = new ArrayBuffer(44 + pcmData.length * 2);
  const view = new DataView(wavBuffer);

  // Write RIFF header
  const writeString = (offset: number, string: string) => {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + pcmData.length * 2, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true); // Subchunk1Size (16 for PCM)
  view.setUint16(20, 1, true);  // AudioFormat (1 for PCM)
  view.setUint16(22, 1, true);  // NumChannels (1 = mono)
  view.setUint32(24, targetSampleRate, true); // SampleRate
  view.setUint32(28, targetSampleRate * 2, true); // ByteRate
  view.setUint16(32, 2, true);  // BlockAlign
  view.setUint16(34, 16, true); // BitsPerSample
  writeString(36, "data");
  view.setUint32(40, pcmData.length * 2, true);

  // Write PCM samples
  let offset = 44;
  for (let i = 0; i < pcmData.length; i++) {
    const s = Math.max(-1, Math.min(1, pcmData[i]));
    const intSample = s < 0 ? s * 0x8000 : s * 0x7fff;
    view.setInt16(offset, intSample, true);
    offset += 2;
  }

  // Convert to base64 without blowing the call stack
  const bytes = new Uint8Array(wavBuffer);
  let binary = "";
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return btoa(binary);
}
