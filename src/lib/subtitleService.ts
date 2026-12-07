/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI, Type } from "@google/genai";
import { SubtitleCue, SubtitleProject } from "../types";
import {
  alignLyricsToAudioBuffer,
  cleanCueText,
  distributeLinesByLength,
  encodeAudioBufferToWavBase64,
  extractCleanLyricLines,
  generateLrc,
  generateSbv,
  generateSrt,
  generateVtt,
  generateYoutubeDescription,
  normalizeSubtitleCues,
  stripBracketTagsFromLyrics,
} from "./subtitleUtils";

export interface TranscribeSubtitlesParams {
  audioBuffer?: AudioBuffer | null;
  trackTitle: string;
  artistName: string;
  genre: string;
  duration: number;
  language: string;
  providedLyrics?: string;
  geminiApiKey?: string;
  bedrockApiKey?: string;
  bedrockModel?: string;
  aiProvider?: string;
  onProgress?: (msg: string) => void;
}

export interface TranscribeSubtitlesResult extends SubtitleProject {
  engine: string;
}

export function sanitizeSubtitleFilenameStem(raw: string, fallback: string = "Subtitles"): string {
  const cleaned = String(raw || "")
    .replace(/[\x00-\x1f\\/:*?"<>|]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|\.+$/g, "");
  return cleaned || fallback;
}

export function triggerTextDownload(
  filename: string,
  content: string,
  mimeType: string = "text/plain;charset=utf-8"
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try {
      document.body.removeChild(a);
    } catch {}
    URL.revokeObjectURL(url);
  }, 250);
}

export async function copyToClipboardSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function buildClientSubtitleProject(
  rawCues: SubtitleCue[],
  meta: {
    trackTitle: string;
    artistName: string;
    language: string;
    duration: number;
    engine: string;
    summary?: string;
  }
): TranscribeSubtitlesResult {
  const cues = normalizeSubtitleCues(rawCues, { fixOverlaps: true });
  return {
    trackTitle: meta.trackTitle,
    artistName: meta.artistName,
    language: meta.language,
    duration: meta.duration,
    engine: meta.engine,
    cues,
    srtContent: generateSrt(cues),
    sbvContent: generateSbv(cues),
    vttContent: generateVtt(cues, meta.language),
    lrcContent: generateLrc(cues, meta.trackTitle, meta.artistName),
    youtubeDescription: generateYoutubeDescription(cues, meta.trackTitle, meta.artistName),
    summary: meta.summary,
  };
}

function parseBrowserJsonResponse(rawText: string): any | null {
  if (!rawText) return null;
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed);
  } catch {}
  const cleaned = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {}
  const first = cleaned.indexOf("{");
  const last = cleaned.lastIndexOf("}");
  if (first !== -1 && last > first) {
    try {
      return JSON.parse(cleaned.slice(first, last + 1));
    } catch {}
  }
  return null;
}

async function tryBrowserGeminiTranscribe(
  geminiApiKey: string,
  audioBase64: string | undefined,
  params: TranscribeSubtitlesParams
): Promise<SubtitleCue[] | null> {
  const cleanLyrics = stripBracketTagsFromLyrics(params.providedLyrics || "");
  if (!geminiApiKey || (!audioBase64 && !cleanLyrics)) return null;

  const ai = new GoogleGenAI({ apiKey: geminiApiKey });
  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      cues: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.INTEGER },
            startTime: { type: Type.NUMBER },
            endTime: { type: Type.NUMBER },
            text: { type: Type.STRING },
            vocalEnergy: { type: Type.NUMBER },
          },
          required: ["id", "startTime", "endTime", "text"],
        },
      },
    },
    required: ["cues"],
  };

  const models = [
    "gemini-3.8-flash",
    "gemini-3.5-flash",
    "gemini-3.0-flash",
    "gemini-2.5-flash",
    "gemini-2.5-pro",
  ];
  for (const model of models) {
    try {
      const contents: any = audioBase64
        ? [
            { inlineData: { mimeType: "audio/wav", data: audioBase64 } },
            {
              text: `Transcribe all vocals/speech in this audio track with exact startTime and endTime in seconds. Track: "${params.trackTitle}" (${params.duration}s, Language: ${params.language}). ${cleanLyrics ? `Reference Lyrics:\n${cleanLyrics}` : ""} Use 2-6s phrasing, no overlapping cues.`,
            },
          ]
        : `Synchronize these exact lyrics across ${params.duration}s for "${params.trackTitle}" (Language: ${params.language}):\n${cleanLyrics}`;

      const res = await ai.models.generateContent({
        model,
        contents,
        config: { responseMimeType: "application/json", responseSchema },
      });
      const parsed = res?.text ? parseBrowserJsonResponse(res.text) : null;
      const list = Array.isArray(parsed) ? parsed : parsed?.cues || parsed?.subtitles;
      if (Array.isArray(list) && list.length > 0) {
        return list.map((c: any, i: number) => ({
          id: Number(c.id) || i + 1,
          startTime: Number(c.startTime) || 0,
          endTime: Number(c.endTime) || (Number(c.startTime) || 0) + 1.5,
          text: cleanCueText(c.text || ""),
          vocalEnergy: Number(c.vocalEnergy) || 85,
        }));
      }
    } catch (err) {
      console.warn(`Browser Gemini (${model}) failed:`, err);
    }
  }
  return null;
}

/**
 * End-to-end subtitle transcription & vocal alignment orchestrator:
 * 1. Backend /api/gemini/transcribe-lyrics (Gemini Audio -> Local Whisper AI -> Bedrock/Timing)
 * 2. Browser Direct Gemini Audio (works on static CloudFront/Netlify hosting when user supplies Gemini Key)
 * 3. Client-side Acoustic Vocal-Band Aligner (aligns providedLyrics to real AudioBuffer vocal energy)
 * 4. Honest actionable error if neither audio transcription nor lyrics were available.
 */
export async function transcribeSubtitles(
  params: TranscribeSubtitlesParams
): Promise<TranscribeSubtitlesResult> {
  const {
    audioBuffer,
    trackTitle,
    artistName,
    genre,
    duration,
    language,
    providedLyrics = "",
    geminiApiKey,
    bedrockApiKey,
    bedrockModel,
    aiProvider,
    onProgress,
  } = params;

  const effectiveDuration = audioBuffer ? audioBuffer.duration : Math.max(5, duration || 180);
  const cleanLyrics = stripBracketTagsFromLyrics(providedLyrics);
  const lyricLines = extractCleanLyricLines(cleanLyrics);

  let audioBase64: string | undefined;
  if (audioBuffer) {
    onProgress?.("กำลังแปลงคลื่นเสียงเป็น Mono WAV สำหรับถอดเสียงร้อง...");
    try {
      audioBase64 = await encodeAudioBufferToWavBase64(audioBuffer, 420);
    } catch (encErr) {
      console.warn("AudioBuffer WAV encode error:", encErr);
    }
  }

  // 1. Try Backend Endpoint (Gemini Audio + Local Whisper + Bedrock) only on localhost
  const isLocalhost =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1");
  let serverErrorMsg: string | null = null;
  if (isLocalhost) {
    try {
      onProgress?.(
        audioBase64
          ? "กำลังส่งเสียงเข้าสู่ระบบ AI Transcribe (Gemini / Local Whisper)..."
          : "กำลังจัดเรียงไทม์โค้ดเนื้อเพลง..."
      );

      const response = await fetch("/api/gemini/transcribe-lyrics", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(geminiApiKey ? { "x-gemini-api-key": geminiApiKey } : {}),
          ...(bedrockApiKey ? { "x-bedrock-api-key": bedrockApiKey } : {}),
          ...(bedrockModel ? { "x-bedrock-model": bedrockModel } : {}),
          ...(aiProvider ? { "x-ai-provider": aiProvider } : {}),
        },
        body: JSON.stringify({
          audioBase64,
          mimeType: "audio/wav",
          trackTitle,
          artistName,
          genre,
          duration: effectiveDuration,
          language,
          providedLyrics: cleanLyrics || undefined,
        }),
      });

      const contentType = response.headers.get("content-type") || "";
      if (response.ok && contentType.includes("application/json")) {
        const data = await response.json();
        if (Array.isArray(data?.cues) && data.cues.length > 0) {
          return buildClientSubtitleProject(data.cues, {
            trackTitle: data.trackTitle || trackTitle,
            artistName: data.artistName || artistName,
            language: data.language || language,
            duration: data.duration || effectiveDuration,
            engine: data.engine || "server-ai",
            summary: data.summary,
          });
        }
      } else if (contentType.includes("application/json")) {
        const errBody = await response.json().catch(() => null);
        if (errBody?.error) serverErrorMsg = errBody.error;
      }
    } catch (netErr) {
      console.warn("Backend /api/gemini/transcribe-lyrics unavailable, trying client engines:", netErr);
    }
  }

  // 2. Direct Browser Gemini fallback (great for static S3/CloudFront deployment)
  if (geminiApiKey && (audioBase64 || cleanLyrics)) {
    onProgress?.("กำลังวิเคราะห์เสียงร้องผ่าน Google Gemini Direct...");
    const geminiCues = await tryBrowserGeminiTranscribe(geminiApiKey, audioBase64, {
      ...params,
      duration: effectiveDuration,
    });
    if (geminiCues && geminiCues.length > 0) {
      return buildClientSubtitleProject(geminiCues, {
        trackTitle,
        artistName,
        language,
        duration: effectiveDuration,
        engine: audioBase64 ? "gemini-direct-audio" : "gemini-direct-lyrics",
        summary: `ถอดเสียงและซิงก์ซับไตเติล ${geminiCues.length} ท่อนผ่าน Gemini Direct`,
      });
    }
  }

  // 3. Client-side Acoustic Vocal-Band Aligner (aligns provided lyrics to REAL AudioBuffer energy!)
  if (lyricLines.length > 0) {
    if (audioBuffer) {
      onProgress?.("กำลังวิเคราะห์ย่านความถี่เสียงร้อง (250Hz-3.8kHz) และซิงก์เนื้อเพลง...");
      const aligned = alignLyricsToAudioBuffer(audioBuffer, lyricLines);
      return buildClientSubtitleProject(aligned, {
        trackTitle,
        artistName,
        language,
        duration: effectiveDuration,
        engine: "acoustic-vocal-sync",
        summary: `ซิงก์เนื้อเพลง ${aligned.length} ท่อนเข้ากับย่านเสียงร้องจริงของไฟล์เสียงเรียบร้อย`,
      });
    }

    const distributed = distributeLinesByLength(lyricLines, effectiveDuration);
    return buildClientSubtitleProject(distributed, {
      trackTitle,
      artistName,
      language,
      duration: effectiveDuration,
      engine: "lyrics-timing",
      summary: `จัดจังหวะ ${distributed.length} ท่อนตามความยาวเนื้อเพลง (ยังไม่ได้อัปโหลดไฟล์เสียง สามารถปรับเวลาละเอียดได้)`,
    });
  }

  // 4. Honest error instead of silent fake lyrics
  throw new Error(
    serverErrorMsg ||
      (audioBuffer
        ? "💡 บนเว็บ GitHub Pages หากต้องการให้ AI แกะเนื้อเพลงจากไฟล์เสียงอัตโนมัติ กรุณาใส่ Gemini 3.8 Flash API Key ที่ปุ่มตั้งค่า (🔑 รูปกุญแจ) หรือกดปุ่ม '+ เพิ่มไฟล์เนื้อเพลง .TXT' เพื่อให้ระบบซิงก์จังหวะให้ทันทีโดยไม่ต้องใช้ API Key"
        : "กรุณาอัปโหลดไฟล์เสียง หรือนำเข้าไฟล์เนื้อเพลง (.txt) ก่อนกดสร้างไฟล์ซับไตเติล (.SRT / .SBV)")
  );
}
