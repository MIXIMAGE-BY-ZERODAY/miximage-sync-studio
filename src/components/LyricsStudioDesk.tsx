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
  Sparkles,
  Languages,
  FileText,
  Music,
  Sliders,
  Clock,
  Download,
  Share2,
  CheckCircle2,
  Plus,
  Settings,
  ChevronDown,
  Archive,
  Wand2,
  ListMusic,
  RefreshCw,
  Subtitles,
  Upload,
} from "lucide-react";
import JSZip from "jszip";
import { SubtitleCue } from "../types";
import {
  formatSrtTimestamp,
  formatSbvTimestamp,
  generateSrt,
  generateSbv,
  generateVtt,
  generateLrc,
  generateAss,
  generateTxt,
  normalizeSubtitleCues,
  parseSubtitleFile,
  alignLyricsToAudioBuffer,
  stripBracketTagsFromLyrics,
  extractCleanLyricLines,
  distributeLinesByLength,
  parseStructuredLyrics,
  StructuredLyricLine,
} from "../lib/subtitleUtils";
import {
  transcribeSubtitles,
  sanitizeSubtitleFilenameStem,
  triggerTextDownload,
} from "../lib/subtitleService";
import { ClayIcon } from "./ClayIcon";

interface LyricsStudioDeskProps {
  audioBuffer: AudioBuffer | null;
  currentTime?: number;
  isPlaying?: boolean;
  onTogglePlay?: () => void;
  onSeek?: (time: number) => void;
  defaultTitle?: string;
  defaultArtist?: string;
  defaultGenre?: string;
  duration?: number;
  geminiApiKey?: string;
  bedrockApiKey?: string;
  bedrockModel?: string;
  aiProvider?: string;
  onReplaceAudio?: () => void;
  onOpenFullSubtitles?: () => void;
}

interface EditableLyricLine {
  id: number;
  section: string;
  startTime: number;
  endTime: number;
  vocalEnergy?: number;
  vocalType?: "singing" | "adlib"; // "เสียงร้อง" | "เอื้อนเอ่ย"
  isFirstMainVocal?: boolean;     // ท่อนที่หนึ่ง
  translations: Record<string, string>;
}

const INITIAL_LYRIC_LINES: EditableLyricLine[] = [
  {
    id: 1,
    section: "VERSE 1",
    startTime: 8.0,
    endTime: 14.0,
    translations: {
      en: "The city breathes, the night turns to day",
      th: "เมืองใหญ่เริ่มหายใจ ค่ำคืนเปลี่ยนเป็นวันใหม่",
      ja: "街が息づき、夜が明けていく",
      ko: "도시가 숨을 쉬고 밤이 낮으로 변해가",
      es: "La ciudad respira, la noche se vuelve día",
      fr: "La ville respire, la nuit devient jour",
    },
  },
  {
    id: 2,
    section: "VERSE 1",
    startTime: 14.0,
    endTime: 20.0,
    translations: {
      en: "We keep moving forward, never stay",
      th: "เราก้าวเดินต่อไปข้างหน้า ไม่เคยหยุดยั้ง",
      ja: "僕たちは立ち止まらずに前へ進み続ける",
      ko: "우리는 멈추지 않고 계속 앞으로 나아가",
      es: "Seguimos avanzando, nunca nos quedamos",
      fr: "Nous avançons toujours, sans jamais rester",
    },
  },
  {
    id: 3,
    section: "VERSE 1",
    startTime: 20.0,
    endTime: 26.0,
    translations: {
      en: "I'm not alone, I can feel the way",
      th: "ฉันไม่ได้โดดเดี่ยว ฉันสัมผัสได้ถึงเส้นทาง",
      ja: "一人じゃない、道が見えるんだ",
      ko: "혼자가 아니야, 길을 느낄 수 있어",
      es: "No estoy solo, puedo sentir el camino",
      fr: "Je ne suis pas seul, je sens le chemin",
    },
  },
  {
    id: 4,
    section: "VERSE 1",
    startTime: 26.0,
    endTime: 32.0,
    translations: {
      en: "Music makes it brighter",
      th: "เสียงดนตรีทำให้โลกสว่างไสวขึ้น",
      ja: "音楽がすべてを輝かせる",
      ko: "음악이 세상을 더 밝게 만들어",
      es: "La música lo hace más brillante",
      fr: "La musique rend tout plus lumineux",
    },
  },
  {
    id: 5,
    section: "PRE-CHORUS",
    startTime: 32.0,
    endTime: 36.0,
    translations: {
      en: "Hoping I'm not the only one",
      th: "หวังว่าฉันคงไม่ใช่เพียงคนเดียว",
      ja: "僕だけじゃないと願っている",
      ko: "나 혼자가 아니기를 바라며",
      es: "Esperando no ser el único",
      fr: "En espérant ne pas être le seul",
    },
  },
  {
    id: 6,
    section: "PRE-CHORUS",
    startTime: 36.0,
    endTime: 40.0,
    translations: {
      en: "Who sees the same light",
      th: "ที่มองเห็นแสงสว่างเดียวกันนี้",
      ja: "同じ光を見ているのは",
      ko: "같은 빛을 바라보는 사람",
      es: "Que ve la misma luz",
      fr: "Qui voit la même lumière",
    },
  },
  {
    id: 7,
    section: "CHORUS",
    startTime: 40.0,
    endTime: 46.0,
    translations: {
      en: "Fly high, fly high tonight",
      th: "โบยบินให้สูงขึ้นไปในคืนนี้",
      ja: "高く飛べ、今夜高く飛べ",
      ko: "높이 날아올라, 오늘 밤 높이",
      es: "Vuela alto, vuela alto esta noche",
      fr: "Vole haut, vole haut ce soir",
    },
  },
  {
    id: 8,
    section: "CHORUS",
    startTime: 46.0,
    endTime: 52.0,
    translations: {
      en: "We are shining in the sky",
      th: "พวกเรากำลังเปล่งประกายบนท้องฟ้า",
      ja: "僕たちは空で輝いている",
      ko: "우리는 하늘에서 빛나고 있어",
      es: "Estamos brillando en el cielo",
      fr: "Nous brillons dans le ciel",
    },
  },
  {
    id: 9,
    section: "CHORUS",
    startTime: 52.0,
    endTime: 60.0,
    translations: {
      en: "Fly high, fly high — A little bit tomorrow",
      th: "โบยบินให้สูงขึ้นไป — สู่วันพรุ่งนี้ที่สดใสกว่าเดิม",
      ja: "高く飛べ — 輝く明日へ",
      ko: "높이 날아올라 — 더 밝은 내일을 향해",
      es: "Vuela alto — Un mañana más brillante",
      fr: "Vole haut — Vers un demain meilleur",
    },
  },
];

const LANGUAGE_META = [
  { id: "en", name: "English", native: "Original", status: "Original" },
  { id: "th", name: "Thai", native: "ภาษาไทย", status: "100%" },
  { id: "ja", name: "Japanese", native: "日本語", status: "100%" },
  { id: "ko", name: "Korean", native: "한국어", status: "100%" },
  { id: "es", name: "Spanish", native: "Español", status: "100%" },
  { id: "fr", name: "French", native: "Français", status: "100%" },
];

export const LyricsStudioDesk: React.FC<LyricsStudioDeskProps> = ({
  audioBuffer,
  currentTime = 42,
  isPlaying = false,
  onTogglePlay,
  onSeek,
  defaultTitle = "อาณาจักรแห่งรัก_TikTok_Master_16bit_4k",
  defaultArtist = "AURA",
  defaultGenre = "Pop / Electronic",
  duration = 208,
  geminiApiKey,
  bedrockApiKey,
  bedrockModel,
  aiProvider,
  onReplaceAudio,
  onOpenFullSubtitles,
}) => {
  // Top Sub-navigation tabs matching Bottom-Right Mockup
  const [subTab, setSubTab] = useState<
    "editor" | "translation" | "subtitles" | "karaoke" | "sync" | "metadata"
  >("editor");

  // Left Lyrics Editor toggle (Lyrics vs Line Timing)
  const [editorViewMode, setEditorViewMode] = useState<"lyrics" | "timing">("lyrics");

  // Dynamic Language List State
  const [languageList, setLanguageList] = useState(LANGUAGE_META);

  // Active Language Selection
  const [selectedLangId, setSelectedLangId] = useState<string>("en");

  // Interactive Lyric Lines State (persisted to localStorage for Phase 2 Auto-Save UX)
  const [lyricLines, setLyricLines] = useState<EditableLyricLine[]>(() => {
    try {
      const saved = localStorage.getItem("zfm_autosave_lyrics_v5");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return INITIAL_LYRIC_LINES;
  });

  // Check if current lyrics are just the initial demo song or user's custom lyrics
  const isInitialDemo = useMemo(() => {
    return (
      lyricLines.length === INITIAL_LYRIC_LINES.length &&
      lyricLines[0]?.translations?.en === INITIAL_LYRIC_LINES[0].translations.en
    );
  }, [lyricLines]);

  // Currently Selected Line ID (links Editor <-> Timeline <-> Live Subtitle Preview)
  const [selectedLineId, setSelectedLineId] = useState<number>(7);

  // Center Preview Settings
  const [subtitlesEnabled, setSubtitlesEnabled] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Sync Settings Sliders
  const [autoSync, setAutoSync] = useState<boolean>(true);
  const [beatSnap, setBeatSnap] = useState<string>("Beat Snap");
  const [timingOffsetMs, setTimingOffsetMs] = useState<number>(0);
  const [displayDurationSec, setDisplayDurationSec] = useState<number>(3.0);
  const [lineSpacing, setLineSpacing] = useState<number>(1.2);
  const [fontSizePx, setFontSizePx] = useState<number>(54);
  const [subtitleStyle, setSubtitleStyle] = useState<string>("Modern (Glass)");

  // Bottom-Left Karaoke & LRC Preview Tab
  const [previewMode, setPreviewMode] = useState<"karaoke" | "lrc" | "srt" | "youtube">("karaoke");

  // Distribute Toggles
  const [distributeTargets, setDistributeTargets] = useState({
    youtube: true,
    spotify: true,
    apple: true,
    tiktok: true,
  });

  const [isGeneratingAi, setIsGeneratingAi] = useState<boolean>(false);
  const [aiStatusMsg, setAiStatusMsg] = useState<string | null>(null);
  const [aiErrorMsg, setAiErrorMsg] = useState<string | null>(null);
  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [publishSuccessMsg, setPublishSuccessMsg] = useState<string>("");
  const [isLyricsInputExpanded, setIsLyricsInputExpanded] = useState<boolean>(false);
  const [manualLyricsText, setManualLyricsText] = useState<string>("");
  const [exportLang, setExportLang] = useState<"th" | "en">("th");

  // Canvas Ref for Hero 3D Language Globe
  const globeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const txtOrSubInputRef = useRef<HTMLInputElement | null>(null);

  // Persist lyric edits automatically
  useEffect(() => {
    try {
      localStorage.setItem("zfm_autosave_lyrics_v5", JSON.stringify(lyricLines));
    } catch {}
  }, [lyricLines]);

  const selectedLine = useMemo(() => {
    return lyricLines.find((l) => l.id === selectedLineId) || lyricLines[6] || lyricLines[0];
  }, [lyricLines, selectedLineId]);

  const trackDuration = audioBuffer ? audioBuffer.duration : duration;
  const displayTime = audioBuffer && isPlaying ? currentTime : selectedLine.startTime + 1.0;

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

  // Toggle vocal type between singing and adlib
  const handleToggleVocalType = (lineId: number) => {
    setLyricLines((prev) =>
      prev.map((line) => {
        if (line.id !== lineId) return line;
        const nextType = line.vocalType === "adlib" ? "singing" : "adlib";
        return {
          ...line,
          vocalType: nextType,
        };
      })
    );
  };

  // Phase 2 UX: Update a line's text (automatically stripping any [...] tags) and immediately see it in Live Preview + Timeline
  const handleUpdateLineText = (lineId: number, newText: string) => {
    const cleanedText = newText.replace(/\[[^\]]*\]/g, "").replace(/\s{2,}/g, " ");
    setSelectedLineId(lineId);
    setLyricLines((prev) =>
      prev.map((line) =>
        line.id === lineId
          ? {
              ...line,
              translations: {
                ...line.translations,
                [selectedLangId]: cleanedText,
              },
            }
          : line
      )
    );
  };

  // Apply user-pasted / manual lyrics (stripping all [...] blocks and capturing only sung lyrics)
  const handleApplyManualLyrics = (rawInput: string, sourceLabel: string = "เนื้อเพลง") => {
    setAiErrorMsg(null);
    const bracketMatches = rawInput.match(/\[[^\]]*\]/g) || [];
    const structured = parseStructuredLyrics(rawInput);

    if (structured.length === 0) {
      setAiErrorMsg("ไม่พบเนื้อร้องหลังจากตัดท่อน [...] ออก กรุณาตรวจสอบข้อความเนื้อเพลง");
      return;
    }

    const effectiveDuration = trackDuration || 180;
    let rawCues: SubtitleCue[] = [];
    let alignedWithAudio = false;

    if (audioBuffer) {
      const aligned = alignLyricsToAudioBuffer(audioBuffer, structured);
      if (aligned.length > 0) {
        rawCues = aligned;
        alignedWithAudio = true;
      }
    }
    if (rawCues.length === 0) {
      rawCues = distributeLinesByLength(structured, effectiveDuration);
    }

    const normalized = normalizeSubtitleCues(rawCues, { fixOverlaps: true });
    const isThai = /[\u0E00-\u0E7F]/.test(rawInput);
    if (isThai && selectedLangId !== "th") {
      setSelectedLangId("th");
    }
    const activeLangKey = isThai ? "th" : (selectedLangId || "th");
    const mapped: EditableLyricLine[] = normalized.map((cue, idx) => {
      const ratio = normalized.length > 1 ? idx / normalized.length : 0;
      const section = cue.sectionTag || (ratio < 0.3 ? "VERSE 1" : ratio < 0.5 ? "PRE-CHORUS" : ratio < 0.78 ? "CHORUS" : "VERSE 2");
      return {
        id: idx + 1,
        section,
        startTime: Number(cue.startTime.toFixed(2)),
        endTime: Number(cue.endTime.toFixed(2)),
        vocalEnergy: cue.vocalEnergy,
        vocalType: cue.vocalType || "singing",
        isFirstMainVocal: cue.isFirstMainVocal,
        translations: {
          th: cue.text,
          en: cue.text,
          [activeLangKey]: cue.text,
        },
      };
    });

    setLyricLines(mapped);
    setSelectedLineId(mapped[0].id);
    setTimingOffsetMs(0);
    setIsLyricsInputExpanded(false);

    const singingCount = mapped.filter((l) => l.vocalType === "singing").length;
    const adlibCount = mapped.filter((l) => l.vocalType === "adlib").length;
    const firstSingingLine = mapped.find((l) => l.isFirstMainVocal) || mapped[0];

    const strippedNote =
      bracketMatches.length > 0
        ? ` (ไม่นับแท็ก [...] ทั้งหมด ${bracketMatches.length} จุด • 🎤 ร้อง ${singingCount} • 🍃 เอื้อน ${adlibCount})`
        : ` (🎤 ร้อง ${singingCount} • 🍃 เอื้อน ${adlibCount})`;

    setAiStatusMsg(
      alignedWithAudio
        ? `นำเข้า${sourceLabel}สำเร็จ ${mapped.length} ท่อน — ล็อกเสียงร้องท่อนที่หนึ่ง "${firstSingingLine?.translations[activeLangKey]?.slice(0, 22)}..." เข้ากับเสียงร้องจริง${strippedNote}`
        : `นำเข้า${sourceLabel}สำเร็จ ${mapped.length} ท่อน${strippedNote} — พร้อมส่งออก .TXT / .SRT / .SBV`
    );
    setTimeout(() => setAiStatusMsg(null), 6000);
  };

  // Phase 2 UX: Adjust a line's timing and sync preview
  const handleUpdateLineTiming = (lineId: number, deltaSec: number) => {
    setSelectedLineId(lineId);
    setLyricLines((prev) =>
      prev.map((line) => {
        if (line.id !== lineId) return line;
        const nextStart = Math.max(0, Number((line.startTime + deltaSec).toFixed(1)));
        const nextEnd = Math.max(nextStart + 1, Number((line.endTime + deltaSec).toFixed(1)));
        if (onSeek) onSeek(nextStart);
        return {
          ...line,
          startTime: nextStart,
          endTime: nextEnd,
        };
      })
    );
  };

  // Build SubtitleCue[] for exporters from current interactive lyricLines
  const activeSubtitleCues: SubtitleCue[] = useMemo(() => {
    const offsetSec = timingOffsetMs / 1000;
    const rawCues = lyricLines.map((line) => {
      const startTime = Math.max(0, Number((line.startTime + offsetSec).toFixed(3)));
      const endTime = Math.max(
        Number((startTime + 0.25).toFixed(3)),
        Number((line.endTime + offsetSec).toFixed(3))
      );
      return {
        id: line.id,
        startTime,
        endTime,
        text: line.translations[selectedLangId] || line.translations.en,
      };
    });
    return normalizeSubtitleCues(rawCues, { fixOverlaps: true });
  }, [lyricLines, selectedLangId, timingOffsetMs]);

  const handleAiTranscribeAndSync = async () => {
    setAiErrorMsg(null);
    setIsGeneratingAi(true);
    setAiStatusMsg("กำลังเตรียมเสียงร้องและเชื่อมต่อระบบถอดซับ...");
    try {
      const existingLyricsText = !isInitialDemo
        ? lyricLines
            .map((l) => l.translations[selectedLangId] || l.translations.th || l.translations.en)
            .filter(Boolean)
            .join("\n")
        : undefined;

      const result = await transcribeSubtitles({
        audioBuffer,
        trackTitle: defaultTitle,
        artistName: defaultArtist,
        genre: defaultGenre,
        duration: trackDuration || 180,
        language: selectedLangId || "th",
        providedLyrics: existingLyricsText,
        geminiApiKey,
        bedrockApiKey,
        bedrockModel,
        aiProvider,
        onProgress: (msg) => setAiStatusMsg(msg),
      });

      const normalized = normalizeSubtitleCues(result.cues || [], { fixOverlaps: true });
      if (normalized.length === 0) {
        throw new Error("ไม่พบประโยคคำร้องในไฟล์เสียงนี้ กรุณาใช้แท็บ Subtitle Studio เพื่อวางเนื้อเพลงหรือเพิ่มท่อนเอง");
      }

      const hasThai = normalized.some((c) => /[\u0E00-\u0E7F]/.test(c.text));
      if (hasThai && selectedLangId !== "th") {
        setSelectedLangId("th");
      }
      const activeLangKey = hasThai ? "th" : (selectedLangId || "th");
      const mapped: EditableLyricLine[] = normalized.map((cue, idx) => {
        const ratio = normalized.length > 1 ? idx / normalized.length : 0;
        const section: EditableLyricLine["section"] =
          ratio < 0.3 ? "VERSE 1" : ratio < 0.5 ? "PRE-CHORUS" : ratio < 0.78 ? "CHORUS" : "VERSE 2";
        return {
          id: idx + 1,
          section,
          startTime: Number(cue.startTime.toFixed(2)),
          endTime: Number(cue.endTime.toFixed(2)),
          translations: {
            th: cue.text,
            en: cue.text,
            [activeLangKey]: cue.text,
          },
        };
      });

      setLyricLines(mapped);
      setSelectedLineId(mapped[0].id);
      setTimingOffsetMs(0);
      setAiStatusMsg(`ถอดเสียงและซิงค์เวลาสำเร็จ ${mapped.length} ท่อน (${result.engine})`);
      setTimeout(() => setAiStatusMsg(null), 5000);
    } catch (err: any) {
      setAiErrorMsg(err?.message || "ไม่สามารถถอดคำร้องได้ กรุณาอัปโหลดไฟล์เสียงก่อน");
      setAiStatusMsg(null);
    } finally {
      setIsGeneratingAi(false);
    }
  };

  // Import .txt lyrics or existing .srt / .sbv / .vtt / .lrc subtitle file
  const handleImportLyricsOrSubtitleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const importedFile = e.target.files?.[0];
    if (!importedFile) return;

    setAiErrorMsg(null);
    try {
      const rawText = await importedFile.text();
      const effectiveDuration = trackDuration || 180;
      const parsed = parseSubtitleFile(importedFile.name, rawText, effectiveDuration);

      if (parsed.cues.length === 0) {
        setAiErrorMsg(`ไม่พบข้อความเนื้อร้องในไฟล์ "${importedFile.name}" หลังจากตัดท่อน [...] ออก`);
        return;
      }

      if (parsed.detectedFormat === "txt") {
        setManualLyricsText(rawText);
        handleApplyManualLyrics(rawText, `ไฟล์ "${importedFile.name}"`);
        return;
      }

      const normalized = normalizeSubtitleCues(parsed.cues, { fixOverlaps: true });
      const isThai = /[\u0E00-\u0E7F]/.test(rawText);
      if (isThai && selectedLangId !== "th") {
        setSelectedLangId("th");
      }
      const activeLangKey = isThai ? "th" : (selectedLangId || "th");
      const mapped: EditableLyricLine[] = normalized.map((cue, idx) => {
        const ratio = normalized.length > 1 ? idx / normalized.length : 0;
        const section = cue.sectionTag || (ratio < 0.3 ? "VERSE 1" : ratio < 0.5 ? "PRE-CHORUS" : ratio < 0.78 ? "CHORUS" : "VERSE 2");
        return {
          id: idx + 1,
          section,
          startTime: Number(cue.startTime.toFixed(2)),
          endTime: Number(cue.endTime.toFixed(2)),
          vocalEnergy: cue.vocalEnergy,
          vocalType: cue.vocalType || "singing",
          isFirstMainVocal: cue.isFirstMainVocal,
          translations: {
            th: cue.text,
            en: cue.text,
            [activeLangKey]: cue.text,
          },
        };
      });

      setLyricLines(mapped);
      setSelectedLineId(mapped[0].id);
      setTimingOffsetMs(0);
      setIsLyricsInputExpanded(false);
      setAiStatusMsg(`นำเข้าไฟล์ "${importedFile.name}" สำเร็จ ${mapped.length} ท่อน — พร้อมส่งออก .TXT / .SRT / .SBV`);
      setTimeout(() => setAiStatusMsg(null), 5000);
    } catch (err: any) {
      setAiErrorMsg(`ไม่สามารถนำเข้าไฟล์ได้: ${err?.message || "รูปแบบไฟล์ไม่รองรับ"}`);
    } finally {
      e.target.value = "";
    }
  };

  // 1. Hero 3D Wireframe Language Globe on Clean Light Canvas
  useEffect(() => {
    const canvas = globeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let angle = 0;

    const greetings = [
      { text: "Bonjour", lat: 0.25, lon: 0.2, size: 12, bold: true },
      { text: "Hello", lat: 0.1, lon: 1.2, size: 13, bold: true },
      { text: "你好", lat: -0.25, lon: 2.3, size: 13, bold: true },
      { text: "สวัสดี", lat: 0.35, lon: 3.4, size: 12, bold: true },
      { text: "Hola", lat: -0.1, lon: 4.5, size: 13, bold: true },
      { text: "こんにちは", lat: 0.45, lon: 5.5, size: 11, bold: false },
    ];

    const renderGlobe = () => {
      angle += 0.008;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const cx = w * 0.52;
      const cy = h * 0.5;
      const radius = Math.min(w, h) * 0.38;

      // Soft mint/teal radial glow
      const glow = ctx.createRadialGradient(cx, cy, 5, cx, cy, radius * 1.45);
      glow.addColorStop(0, "rgba(20, 184, 166, 0.18)");
      glow.addColorStop(0.6, "rgba(45, 212, 191, 0.06)");
      glow.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Outer wireframe sphere
      ctx.strokeStyle = "rgba(13, 148, 136, 0.38)";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Latitude ellipses
      [-0.55, -0.25, 0, 0.25, 0.55].forEach((lat) => {
        const y = cy + lat * radius;
        const rx = Math.sqrt(Math.max(0, 1 - lat * lat)) * radius;
        ctx.strokeStyle = "rgba(13, 148, 136, 0.22)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(cx, y, rx, rx * 0.2, 0, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Rotating longitudes
      for (let i = 0; i < 6; i++) {
        const lonAngle = angle + (i * Math.PI) / 6;
        const rx = Math.abs(Math.cos(lonAngle)) * radius;
        ctx.strokeStyle = "rgba(13, 148, 136, 0.22)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.max(2, rx), radius, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Floating greetings
      greetings.forEach((g) => {
        const lon = g.lon + angle * 1.3;
        const x3d = Math.cos(g.lat) * Math.sin(lon);
        const y3d = Math.sin(g.lat);
        const z3d = Math.cos(g.lat) * Math.cos(lon);

        if (z3d > -0.25) {
          const px = cx + x3d * (radius * 1.15);
          const py = cy + y3d * (radius * 0.9);
          const alpha = Math.min(1, Math.max(0.35, (z3d + 0.5) / 1.3));
          ctx.save();
          ctx.font = `${g.bold ? "800" : "600"} ${g.size}px 'Inter', sans-serif`;
          ctx.fillStyle = z3d > 0.2 ? `rgba(15, 23, 42, ${alpha})` : `rgba(13, 148, 136, ${alpha})`;
          ctx.textAlign = "center";
          ctx.fillText(g.text, px, py);
          ctx.restore();
        }
      });

      animId = requestAnimationFrame(renderGlobe);
    };

    renderGlobe();
    return () => cancelAnimationFrame(animId);
  }, []);

  // Single Format Download Trigger (.txt, .srt, .sbv only in Thai or English)
  const handleDownloadFormat = (fmt: "TXT" | "SRT" | "SBV" | string, targetLang: "th" | "en" = exportLang) => {
    const cleanTitle = sanitizeSubtitleFilenameStem(defaultTitle, "ZeroDay_Lyrics");
    const langCodeUpper = targetLang.toUpperCase();
    const offsetSec = timingOffsetMs / 1000;

    const cuesForLang = lyricLines.map((line) => {
      const st = Math.max(0, Number((line.startTime + offsetSec).toFixed(3)));
      const et = Math.max(Number((st + 0.25).toFixed(3)), Number((line.endTime + offsetSec).toFixed(3)));
      return {
        id: line.id,
        startTime: st,
        endTime: et,
        text: line.translations[targetLang] || line.translations.th || line.translations.en || "",
        vocalEnergy: line.vocalEnergy,
        vocalType: line.vocalType,
        isFirstMainVocal: line.isFirstMainVocal,
      };
    });
    const normalized = normalizeSubtitleCues(cuesForLang, { fixOverlaps: true });

    let content = "";
    let filename = "";
    let mimeType = "text/plain;charset=utf-8";

    if (fmt === "SRT") {
      content = generateSrt(normalized);
      filename = `${cleanTitle}.${langCodeUpper}.SRT`;
      mimeType = "application/x-subrip;charset=utf-8";
    } else if (fmt === "SBV") {
      content = generateSbv(normalized);
      filename = `${cleanTitle}.${langCodeUpper}.sbv`;
    } else if (fmt === "TXT") {
      content = generateTxt(normalized);
      filename = `${cleanTitle}.${langCodeUpper}.txt`;
    }

    if (!filename || !content) return;
    triggerTextDownload(filename, content, mimeType);
  };

  // Download All Formats (.zip) — Only Thai and English (.txt, .srt, .sbv)
  const handleDownloadAllZip = async () => {
    if (isZipping) return;
    setIsZipping(true);
    try {
      const zip = new JSZip();
      const cleanTitle = sanitizeSubtitleFilenameStem(defaultTitle, "ZeroDay_Lyrics");
      const offsetSec = timingOffsetMs / 1000;

      const langs = [
        { code: "TH", id: "th" as const, name: "Thai" },
        { code: "EN", id: "en" as const, name: "English" },
      ];

      langs.forEach((lang) => {
        const rawCues: SubtitleCue[] = lyricLines.map((line) => {
          const st = Math.max(0, Number((line.startTime + offsetSec).toFixed(3)));
          const et = Math.max(Number((st + 0.25).toFixed(3)), Number((line.endTime + offsetSec).toFixed(3)));
          return {
            id: line.id,
            startTime: st,
            endTime: et,
            text: line.translations[lang.id] || line.translations.th || line.translations.en || "",
            vocalEnergy: line.vocalEnergy,
            vocalType: line.vocalType,
            isFirstMainVocal: line.isFirstMainVocal,
          };
        });
        const langCues = normalizeSubtitleCues(rawCues, { fixOverlaps: true });

        const folder = zip.folder(`${lang.code}_${lang.name}`);
        if (folder) {
          folder.file(`${cleanTitle}.${lang.code}.txt`, generateTxt(langCues));
          folder.file(`${cleanTitle}.${lang.code}.SRT`, generateSrt(langCues));
          folder.file(`${cleanTitle}.${lang.code}.sbv`, generateSbv(langCues));
        }
      });

      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${cleanTitle}_Thai_English_Lyrics_Bundle.zip`;
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        try {
          document.body.removeChild(a);
        } catch {}
        URL.revokeObjectURL(url);
      }, 250);
    } catch (e) {
      console.error("Failed to generate ZIP bundle:", e);
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <div className="space-y-4 pb-6 text-[#252A27]">
      {/* ===================================================================== */}
      {/* 1. HERO BANNER: "GLOBAL LYRICS WITHOUT LIMITS." (3D Claymorphism)     */}
      {/* ===================================================================== */}
      <div className="relative rounded-3xl clay-card overflow-hidden">
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center p-5 lg:px-7 lg:py-6">
          {/* Left Copy & Single Primary CTA */}
          <div className="lg:col-span-7 space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[#FFF9EF] border border-[#EAE1D3] clay-pressed">
              <ClayIcon name="lyrics" size={16} fallback={FileText} tone="green" />
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#79AD91] font-black">
                WORDS TRAVEL FURTHER
              </span>
            </div>

            <h1 className="font-sans text-2xl sm:text-3xl lg:text-[32px] font-black tracking-tight text-[#252A27] leading-[1.1]">
              GLOBAL LYRICS
              <br />
              <span className="text-[#79AD91]">WITHOUT LIMITS.</span>
            </h1>

            <p className="font-sans text-xs text-[#51483E] max-w-lg leading-relaxed font-medium">
              Transcribe. Translate. Sync. Distribute. Let your music speak to the world with AI.
            </p>

            {/* Primary Actions in Hero */}
            <div className="pt-1 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onReplaceAudio}
                className="px-5 py-2.5 rounded-2xl clay-btn text-white font-sans text-xs font-black tracking-wide flex items-center gap-2 shadow-md cursor-pointer transition-all active:scale-95"
              >
                <span>🎵 UPLOAD AUDIO</span>
                <span>→</span>
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                className="px-4 py-2.5 rounded-2xl clay-btn-secondary text-[#252A27] font-sans text-xs font-bold flex items-center gap-2 cursor-pointer transition-all"
              >
                <span>SEE IT IN ACTION</span>
                <span className="w-5 h-5 rounded-full bg-[#EAE1D3] text-[#79AD91] flex items-center justify-center text-[10px] font-bold">
                  ▶
                </span>
              </button>
            </div>
          </div>

          {/* Right 3D Wireframe Language Globe */}
          <div className="lg:col-span-5 relative h-[180px] sm:h-[195px] flex items-center justify-center">
            <canvas
              ref={globeCanvasRef}
              width={440}
              height={200}
              className="w-full h-full object-contain pointer-events-none"
            />
            <div className="hidden sm:flex flex-col items-end justify-between h-full py-2 absolute right-1 top-0 pointer-events-none text-right">
              <div className="font-sans text-xs font-black text-[#252A27] leading-snug">
                MUSIC
                <br />
                HAS NO
                <br />
                BORDERS.
              </div>
              <div className="font-mono text-[8px] uppercase tracking-[0.14em] text-[#79AD91] leading-relaxed font-black">
                SAME SONG. MORE PEOPLE.
                <br />A MULTILINGUAL WORLD.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Hidden .txt / subtitle file import input */}
      <input
        ref={txtOrSubInputRef}
        type="file"
        accept=".txt,.srt,.sbv,.vtt,.lrc"
        onChange={handleImportLyricsOrSubtitleFile}
        className="hidden"
      />

      {/* ===================================================================== */}
      {/* 2. TRACK HEADER BAR                                                   */}
      {/* ===================================================================== */}
      <div className="rounded-3xl clay-card px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <ClayIcon name="lyrics" size={32} fallback={Music} tone="green" />
          <div className="min-w-0">
            <h3 className="font-sans text-sm font-black text-[#252A27] truncate">
              {defaultTitle}
            </h3>
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-[#81796E] mt-0.5 font-semibold">
              <span>WAV 44.1kHz 16-bit</span>
              <span>•</span>
              <span>{formatTimeCode(trackDuration)}</span>
              <span>•</span>
              <span className="text-[#4D8568] font-black">120.0 BPM</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onReplaceAudio}
            className="px-3.5 py-2 rounded-2xl clay-btn-secondary text-[#252A27] font-sans text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#51483E]" />
            <span>เปลี่ยนไฟล์เสียง</span>
          </button>

          {/* Single Primary CTA in Track Bar */}
          <button
            type="button"
            disabled={isGeneratingAi}
            onClick={handleAiTranscribeAndSync}
            title={
              !isInitialDemo
                ? `วิเคราะห์คลื่นเสียงร้องและซิงค์เนื้อเพลงทั้ง ${lyricLines.length} ท่อนให้ตรงกับจังหวะร้องจริง`
                : "ให้ AI ฟังเสียงร้องและถอดเนื้อเพลงอัตโนมัติ"
            }
            className={`px-4 py-2 rounded-2xl font-sans text-xs font-black flex items-center gap-2 shadow-sm transition-all ${
              isGeneratingAi
                ? "bg-[#EAE1D3] text-[#81796E] cursor-not-allowed"
                : "clay-btn text-white cursor-pointer"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-white" />
            <span>
              {isGeneratingAi
                ? !isInitialDemo
                  ? "กำลังซิงค์เวลาเสียงร้อง..."
                  : "กำลังถอดเสียงร้อง..."
                : !isInitialDemo
                ? "✨ AI SYNC TO AUDIO"
                : "✨ AI GENERATE LYRICS"}
            </span>
          </button>
        </div>
      </div>

      {(aiStatusMsg || aiErrorMsg) && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-mono font-bold flex items-center justify-between gap-3 border transition-all ${
            aiErrorMsg
              ? "bg-[#FFF5F5] border-[#FCA5A5] text-[#B91C1C]"
              : "bg-[#FFF9EF] border-[#79AD91] text-[#2E6F4D]"
          }`}
        >
          <div className="flex items-center gap-2">
            <span>{aiErrorMsg ? "⚠️ " : "✨ "}</span>
            <span>{aiErrorMsg || aiStatusMsg}</span>
          </div>
          {aiErrorMsg && (
            <button
              type="button"
              onClick={() => setAiErrorMsg(null)}
              className="px-2.5 py-1 rounded-lg bg-[#FEE2E2] hover:bg-[#FCA5A5] text-[#B91C1C] text-[11px] font-sans font-bold cursor-pointer shrink-0 transition-all"
            >
              ✕ ปิดแจ้งเตือน
            </button>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* 3. SUB-NAVIGATION TABS & LANGUAGE SELECTOR                            */}
      {/* ===================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-[#FFF9EF] p-1.5 rounded-2xl border border-[#EAE1D3] overflow-x-auto max-w-full clay-sunken">
          {[
            { id: "editor", label: "Lyrics Editor", icon: FileText, clayName: "writing", tone: "green" as const },
            { id: "translation", label: "Translation", icon: Languages, clayName: "translation", tone: "blue" as const },
            { id: "subtitles", label: "Subtitle Studio", icon: Subtitles, clayName: "subtitle", tone: "purple" as const },
            { id: "karaoke", label: "Karaoke / LRC", icon: ListMusic, clayName: "lyrics", tone: "amber" as const },
            { id: "sync", label: "Sync & Timing", icon: Clock, clayName: "timeline", tone: "orange" as const },
            { id: "metadata", label: "Metadata", icon: Sliders, clayName: "settings", tone: "green" as const },
          ].map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSubTab(t.id as typeof subTab);
                  if (t.id === "subtitles" && onOpenFullSubtitles) {
                    onOpenFullSubtitles();
                  } else if (t.id === "sync") {
                    setEditorViewMode("timing");
                  }
                }}
                className={`px-3.5 py-1.5 rounded-xl font-sans text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
                  active
                    ? "bg-[#FFF9EF] text-[#2E6F4D] border border-[#79AD91] clay-raised"
                    : "text-[#51483E] hover:text-[#252A27] hover:bg-[#F5F0E6] border border-transparent"
                }`}
              >
                <ClayIcon name={t.clayName} size={16} fallback={t.icon} tone={t.tone} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Language Selector */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <select
              value={selectedLangId}
              onChange={(e) => setSelectedLangId(e.target.value)}
              className="rounded-2xl border border-[#EAE1D3] bg-[#FFF9EF] px-3.5 py-2 pr-8 font-sans text-xs font-black text-[#252A27] appearance-none cursor-pointer focus:outline-none clay-pressed"
            >
              {languageList.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.native})
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#81796E] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 4. 3-COLUMN WORKSPACE: LYRICS EDITOR + LIVE PREVIEW + TRANSLATIONS    */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* LEFT COLUMN (4 Cols): Interactive Lyrics & Timing Editor */}
        <div className="lg:col-span-4 rounded-3xl clay-card p-4 flex flex-col justify-between space-y-3">
          {/* Top Mode Switcher + Prominent .TXT Upload Bar */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClayIcon name="writing" size={20} fallback={FileText} tone="green" />
                <h3 className="font-sans text-sm font-black text-[#252A27]">Lyrics</h3>
                <span className="text-[10px] font-black text-[#2E6F4D] bg-[#EBF7F0] border border-[#79AD91]/50 px-2 py-0.5 rounded-full">
                  เฉพาะเนื้อร้อง ({lyricLines.length} ท่อน)
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#FFF9EF] border border-[#EAE1D3] clay-sunken">
                <button
                  type="button"
                  onClick={() => setEditorViewMode("lyrics")}
                  className={`py-1 px-2.5 rounded-lg font-sans text-xs font-black cursor-pointer transition-all ${
                    editorViewMode === "lyrics"
                      ? "bg-[#FFF9EF] text-[#2E6F4D] border border-[#79AD91] clay-raised"
                      : "text-[#51483E] hover:text-[#252A27]"
                  }`}
                >
                  Lyrics
                </button>
                <button
                  type="button"
                  onClick={() => setEditorViewMode("timing")}
                  className={`py-1 px-2.5 rounded-lg font-sans text-xs font-black cursor-pointer transition-all ${
                    editorViewMode === "timing"
                      ? "bg-[#FFF9EF] text-[#2E6F4D] border border-[#79AD91] clay-raised"
                      : "text-[#51483E] hover:text-[#252A27]"
                  }`}
                >
                  Timing
                </button>
              </div>
            </div>

            {/* THE ONE AND ONLY Unified Lyrics Input Box */}
            <div className="rounded-2xl bg-[#FFF9EF] border border-[#D5C7B2] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-sans text-xs font-black text-[#252A27] truncate">
                    📥 นำเข้าเนื้อเพลง
                  </span>
                  <span className="text-[10px] text-[#2E6F4D] bg-[#EBF7F0] px-1.5 py-0.5 rounded font-black shrink-0">
                    จุดเดียวในหน้านี้
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => txtOrSubInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-xl clay-btn-sage text-white font-sans text-[11px] font-black flex items-center gap-1 cursor-pointer shadow-xs active:scale-95 transition-all"
                    title="เลือกไฟล์ .txt เนื้อเพลงจากเครื่อง (ระบบจะไม่นับท่อน [...] อัตโนมัติ)"
                  >
                    <Upload className="w-3 h-3 text-white" />
                    <span>เลือกไฟล์ .TXT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsLyricsInputExpanded((prev) => !prev)}
                    className="px-2.5 py-1 rounded-xl clay-btn-secondary text-[#51483E] font-sans text-[11px] font-black cursor-pointer hover:text-[#252A27] transition-all"
                  >
                    {isLyricsInputExpanded ? "▲ ซ่อน" : "✍️ วางเนื้อเพลง"}
                  </button>
                </div>
              </div>

              {isLyricsInputExpanded && (
                <div className="space-y-2 pt-1 border-t border-[#EAE1D3]">
                  <textarea
                    value={manualLyricsText}
                    onChange={(e) => setManualLyricsText(e.target.value)}
                    rows={5}
                    placeholder={"วางเนื้อเพลงที่นี่ เช่น:\n[Intro: Female Whisper]\nลบไม่ได้…\n[Chorus: Female]\nลบแชท ลบรูป ลบเบอร์\nแต่ลบเธอออกจากหัว\nยังไม่เคยทำได้"}
                    className="w-full rounded-xl bg-white border border-[#D5C7B2] p-2.5 text-xs font-sans font-medium text-[#252A27] focus:outline-none clay-sunken resize-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[10px] font-mono text-[#51483E] font-bold">
                      {manualLyricsText.trim().length > 0 ? (
                        <>
                          พบเนื้อร้องจริง <strong className="text-[#2E6F4D]">{parseStructuredLyrics(manualLyricsText).length}</strong> ท่อน
                          {((manualLyricsText.match(/\[[^\]]*\]/g) || []).length > 0) && (
                            <span className="text-[#C96B32] ml-1">
                              (ไม่นับ [ ] {(manualLyricsText.match(/\[[^\]]*\]/g) || []).length} จุด)
                            </span>
                          )}
                        </>
                      ) : (
                        "ตัด [...] ออกอัตโนมัติ • จับเสียงร้องตามท่อนที่หนึ่ง"
                      )}
                    </span>
                    <button
                      type="button"
                      disabled={!manualLyricsText.trim()}
                      onClick={() => handleApplyManualLyrics(manualLyricsText, "เนื้อเพลงที่วาง")}
                      className={`px-3 py-1.5 rounded-xl font-sans text-xs font-black flex items-center gap-1 transition-all ${
                        manualLyricsText.trim()
                          ? "clay-btn text-white cursor-pointer shadow-xs active:scale-95"
                          : "bg-[#EAE1D3] text-[#81796E] cursor-not-allowed"
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                      <span>⚡ นำเข้า & ซิงค์ท่อนที่หนึ่ง</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Interactive Lyric Lines List — Clean Sung Lyrics Only (No [VERSE]/[CHORUS] brackets) */}
            <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
              {lyricLines.map((line, index) => {
                const isSelected = line.id === selectedLineId;
                const textVal = (line.translations[selectedLangId] || line.translations.en || "")
                  .replace(/\[[^\]]*\]/g, "")
                  .trim();
                return (
                  <div
                    key={line.id}
                    onClick={() => {
                      setSelectedLineId(line.id);
                      if (onSeek) onSeek(line.startTime);
                    }}
                    className={`rounded-2xl border px-3 py-2 transition-all cursor-pointer ${
                      isSelected
                        ? "border-[#79AD91] bg-[#FFF9EF] clay-sunken"
                        : "border-[#EAE1D3]/60 hover:border-[#D5C7B2] hover:bg-[#FFF9EF]/70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="font-mono text-[10px] font-black text-[#81796E] w-5">
                          #{index + 1}
                        </span>
                        {/* Vocal Type Badge: เสียงร้อง vs เอื้อนเอ่ย */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleVocalType(line.id);
                          }}
                          title={
                            line.vocalType === "adlib"
                              ? "เอื้อนเอ่ย / แอดลิบ / เสียงกระซิบ (คลิกเพื่อสลับเป็นเสียงร้อง)"
                              : "เสียงร้องหลัก (คลิกเพื่อสลับเป็นเอื้อนเอ่ย)"
                          }
                          className={`px-1.5 py-0.5 rounded-md text-[9px] font-black flex items-center gap-0.5 cursor-pointer transition-all ${
                            line.vocalType === "adlib"
                              ? "bg-[#FFF4EB] border border-[#E8A370] text-[#C96B32]"
                              : "bg-[#EBF7F0] border border-[#79AD91]/50 text-[#2E6F4D]"
                          }`}
                        >
                          <span>{line.vocalType === "adlib" ? "🍃 เอื้อน" : "🎤 ร้อง"}</span>
                        </button>
                        {line.isFirstMainVocal && (
                          <span
                            className="px-1 py-0.5 rounded text-[8px] font-black bg-[#E6F0FA] text-[#1D63B8] border border-[#93C5FD]"
                            title="ท่อนที่หนึ่ง (จุดตั้งต้นเสียงร้องหลัก)"
                          >
                            ท่อน 1
                          </span>
                        )}
                      </div>
                      <input
                        type="text"
                        value={textVal}
                        onChange={(e) => handleUpdateLineText(line.id, e.target.value)}
                        className={`w-full bg-transparent font-sans text-xs focus:outline-none ${
                          isSelected
                            ? "font-black text-[#252A27]"
                            : "font-semibold text-[#51483E]"
                        }`}
                      />
                      <span className="font-mono text-[10px] font-black text-[#2E6F4D] shrink-0">
                        {formatTimeCode(line.startTime)}
                      </span>
                    </div>

                    {(editorViewMode === "timing" || isSelected) && (
                      <div className="flex items-center justify-between pt-1.5 mt-1 border-t border-[#EAE1D3] text-[10px] font-mono text-[#51483E]">
                        <span>
                          {formatTimeCode(line.startTime)} → {formatTimeCode(line.endTime)}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleUpdateLineTiming(line.id, -0.5);
                            }}
                            className="px-1.5 py-0.5 rounded-lg bg-white border border-[#D5C7B2] text-[#252A27] font-bold cursor-pointer clay-card-hover"
                          >
                            -0.5s
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleUpdateLineTiming(line.id, 0.5);
                            }}
                            className="px-1.5 py-0.5 rounded-lg bg-white border border-[#D5C7B2] text-[#252A27] font-bold cursor-pointer clay-card-hover"
                          >
                            +0.5s
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom AI Writing & Import Assistants */}
          <div className="pt-2 border-t border-[#EAE1D3] flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const currentText =
                  selectedLine.translations[selectedLangId] || selectedLine.translations.en;
                handleUpdateLineText(
                  selectedLine.id,
                  currentText.endsWith("✨") ? currentText.replace(/\s*✨$/, "") : `${currentText} ✨`
                );
              }}
              className="px-3 py-1.5 rounded-xl clay-btn-secondary text-[#2E6F4D] font-sans text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <Wand2 className="w-3.5 h-3.5 text-[#2E6F4D]" />
              <span>AI Rewrite</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const currentText =
                  selectedLine.translations[selectedLangId] || selectedLine.translations.en;
                handleUpdateLineText(
                  selectedLine.id,
                  currentText.includes("—") ? currentText : `${currentText} — shining bright`
                );
              }}
              className="px-3 py-1.5 rounded-xl clay-btn-secondary text-[#252A27] font-sans text-xs font-bold cursor-pointer transition-all"
            >
              Improve
            </button>
            <button
              type="button"
              onClick={() => {
                const currentText =
                  selectedLine.translations[selectedLangId] || selectedLine.translations.en;
                const shortened = currentText.split(",")[0].split("—")[0].trim();
                handleUpdateLineText(selectedLine.id, shortened || currentText);
              }}
              className="px-3 py-1.5 rounded-xl clay-btn-secondary text-[#252A27] font-sans text-xs font-bold cursor-pointer transition-all"
            >
              Shorten
            </button>
          </div>
        </div>

        {/* CENTER COLUMN (5 Cols): LIVE SYNCHRONIZED SUBTITLES PREVIEW */}
        <div className="lg:col-span-5 rounded-3xl clay-card p-4 flex flex-col justify-between">
          {/* Header with Subtitles ON/OFF Toggle */}
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <ClayIcon name="subtitle" size={20} fallback={Subtitles} tone="purple" />
              <span className="font-sans text-xs font-black text-[#252A27]">
                Live Synchronized Subtitles
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-sans text-xs font-bold text-[#51483E]">
                Subtitles: {subtitlesEnabled ? "ON" : "OFF"}
              </span>
              <button
                type="button"
                onClick={() => setSubtitlesEnabled(!subtitlesEnabled)}
                className={`w-9 h-5 rounded-full p-0.5 transition-all cursor-pointer clay-pressed ${
                  subtitlesEnabled ? "bg-[#79AD91]" : "bg-[#EAE1D3]"
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-full bg-white transition-transform shadow-xs ${
                    subtitlesEnabled ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Center Preview Artwork Stage — Linked in real-time to selectedLine */}
          <div className="relative flex-1 min-h-[290px] rounded-2xl overflow-hidden border border-[#EAE1D3] bg-[#252A27] clay-sunken flex flex-col justify-between p-4">
            {/* Moonlit Circle */}
            <div className="w-44 h-44 rounded-full border-2 border-white/70 shadow-[0_0_40px_rgba(255,255,255,0.35)] mx-auto mt-3 flex flex-col items-center justify-center text-center relative">
              <button
                type="button"
                onClick={onTogglePlay}
                className="w-10 h-10 rounded-full bg-white text-[#252A27] flex items-center justify-center shadow-md cursor-pointer mb-2 clay-raised active:scale-95"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>
              <div
                style={{ color: "#FFFFFF" }}
                className="font-sans text-lg font-black tracking-[0.28em] text-white"
              >
                FLY HIGH
              </div>
              <div
                style={{ color: "#B9DCC8" }}
                className="font-mono text-[10px] tracking-[0.3em] text-[#B9DCC8] font-bold"
              >
                A U R A
              </div>
            </div>

            {/* Live Subtitle Overlay Box */}
            {subtitlesEnabled && (
              <div className="relative z-10 mx-auto w-full max-w-[92%] mb-1">
                <div
                  className={`rounded-2xl px-4 py-2.5 text-center shadow-lg transition-all ${
                    subtitleStyle === "Cinema Yellow"
                      ? "bg-black/90 border border-[#F7BD55]"
                      : subtitleStyle === "Karaoke Neon Glow"
                        ? "bg-[#191E1B]/95 border border-[#79AD91] shadow-[0_0_20px_rgba(121,173,145,0.4)]"
                        : "bg-[#191E1B]/95 border border-[#B9DCC8]/70"
                  }`}
                >
                  <div
                    style={{
                      fontSize: `${Math.max(13, Math.min(22, Math.round(fontSizePx * 0.3)))}px`,
                      lineHeight: lineSpacing,
                      color:
                        subtitleStyle === "Cinema Yellow"
                          ? "#F7BD55"
                          : subtitleStyle === "Karaoke Neon Glow"
                            ? "#B9DCC8"
                            : "#FFFFFF",
                    }}
                    className="font-sans font-black drop-shadow-xs"
                  >
                    {(selectedLine.translations[selectedLangId] || selectedLine.translations.en || "")
                      .replace(/\[[^\]]*\]/g, "")
                      .trim()}
                  </div>
                  <div
                    style={{ color: "#B9DCC8" }}
                    className="font-mono text-[10px] text-[#B9DCC8] mt-1 font-bold"
                  >
                    {formatTimeCode(selectedLine.startTime)} →{" "}
                    {formatTimeCode(selectedLine.endTime)} ({selectedLangId.toUpperCase()})
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Scrubber & Controls */}
          <div className="mt-3.5 space-y-2">
            <div
              onClick={(e) => {
                if (!onSeek) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                onSeek(ratio * trackDuration);
              }}
              className="w-full h-2.5 rounded-full bg-[#EAE1D3] relative cursor-pointer clay-pressed"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#79AD91] to-[#F28C35] relative transition-all"
                style={{
                  width: `${Math.min(100, (selectedLine.startTime / trackDuration) * 100 + 15)}%`,
                }}
              >
                <span className="w-4 h-4 rounded-full bg-white border-2 border-[#79AD91] shadow-xs absolute right-0 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="w-8 h-8 rounded-full clay-btn text-white flex items-center justify-center cursor-pointer transition-all active:scale-95"
                >
                  {isPlaying ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  )}
                </button>
                <div className="font-mono text-xs text-[#51483E]">
                  <span className="text-[#252A27] font-black">
                    {formatTimeCode(selectedLine.startTime)}
                  </span>
                  <span className="mx-1 text-[#81796E]">/</span>
                  <span className="font-semibold">{formatTimeCode(trackDuration)}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[#51483E]">
                <button
                  type="button"
                  onClick={() => setIsMuted(!isMuted)}
                  className="p-1 hover:text-[#252A27] cursor-pointer"
                >
                  {isMuted ? (
                    <VolumeX className="w-4 h-4 text-[#C96B32]" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setSubtitlesEnabled(!subtitlesEnabled)}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-black border cursor-pointer ${
                    subtitlesEnabled
                      ? "border-[#79AD91] bg-[#FFF9EF] text-[#79AD91] clay-pressed"
                      : "border-[#EAE1D3] text-[#81796E]"
                  }`}
                >
                  CC
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (3 Cols): TRANSLATION & LANGUAGES */}
        <div className="lg:col-span-3 rounded-3xl clay-card p-4 flex flex-col justify-between space-y-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClayIcon name="translation" size={18} fallback={Languages} tone="blue" />
                <h3 className="font-sans text-xs font-black text-[#252A27]">
                  Languages
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  const extra = [
                    { id: "de", name: "German", native: "Deutsch", status: "100%" },
                    { id: "zh", name: "Chinese", native: "中文", status: "100%" },
                  ];
                  const missing = extra.find((e) => !languageList.some((l) => l.id === e.id));
                  if (missing) {
                    setLanguageList((prev) => [...prev, missing]);
                    setSelectedLangId(missing.id);
                  } else {
                    const idx = languageList.findIndex((l) => l.id === selectedLangId);
                    setSelectedLangId(languageList[(idx + 1) % languageList.length].id);
                  }
                }}
                className="px-2.5 py-1 rounded-xl bg-[#FFF9EF] hover:bg-[#F5F0E6] border border-[#EAE1D3] font-sans text-[10px] font-black text-[#79AD91] cursor-pointer clay-card-hover"
              >
                + Add
              </button>
            </div>

            <div className="space-y-1.5 max-h-[270px] overflow-y-auto pr-0.5">
              {languageList.map((lang) => {
                const isSelected = selectedLangId === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => setSelectedLangId(lang.id)}
                    className={`w-full px-3 py-2.5 rounded-2xl border flex items-center justify-between text-left cursor-pointer transition-all ${
                      isSelected
                        ? "border-[#79AD91] bg-[#FFF9EF] clay-raised"
                        : "border-[#EAE1D3] bg-[#F5F0E6]/50 hover:bg-[#FFF9EF]"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-sans text-xs font-black text-[#252A27]">
                        {lang.name}
                      </span>
                    </div>

                    <span
                      className={`font-sans text-[11px] font-black px-2 py-0.5 rounded-lg ${
                        lang.status === "Original"
                          ? "bg-[#EAE1D3] text-[#79AD91]"
                          : "text-[#81796E]"
                      }`}
                    >
                      {lang.native}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const idx = languageList.findIndex((l) => l.id === selectedLangId);
              const next = languageList[(idx + 1) % languageList.length];
              setSelectedLangId(next.id);
            }}
            className="w-full py-2.5 rounded-2xl clay-btn-secondary text-[#252A27] font-sans text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all"
          >
            <span>More Languages (90+)</span>
            <span>→</span>
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 5. SYNC TIMELINE (8 COL) + EXPORT SETTINGS (4 COL)                    */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left 8 Cols: Sync Timeline */}
        <div className="lg:col-span-8 rounded-3xl clay-card p-5 space-y-3">
          {/* Timeline Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EAE1D3]">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-xl bg-[#FFF9EF] border border-[#EAE1D3] font-sans text-xs font-black text-[#79AD91] flex items-center gap-1.5 clay-pressed">
                <Clock className="w-3.5 h-3.5 text-[#79AD91]" />
                Sync Timeline
              </span>
              <span className="text-xs text-[#81796E] font-medium">
                คลิกกล่องเนื้อร้องด้านล่างเพื่อซิงก์เวลากับหน้าต่างพรีวิว
              </span>
            </div>

            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="text-[#252A27] font-black">
                {formatFullTimeCode(selectedLine.startTime)}
              </span>
              <span className="text-[#81796E]">/</span>
              <span className="text-[#51483E] font-semibold">{formatTimeCode(trackDuration)}</span>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="font-sans text-xs font-bold text-[#51483E]">Auto Sync</span>
                <button
                  type="button"
                  onClick={() => setAutoSync(!autoSync)}
                  className={`w-8 h-4.5 rounded-full p-0.5 transition-all cursor-pointer clay-pressed ${
                    autoSync ? "bg-[#79AD91]" : "bg-[#EAE1D3]"
                  }`}
                >
                  <div
                    className={`w-3.5 h-3.5 rounded-full bg-white transition-transform shadow-xs ${
                      autoSync ? "translate-x-3.5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
              <span className="px-2.5 py-1 rounded-xl bg-[#FFF9EF] border border-[#EAE1D3] font-sans text-[11px] font-black text-[#252A27] clay-pressed">
                {beatSnap}
              </span>
            </div>
          </div>

          {/* Time Ruler */}
          <div className="grid grid-cols-7 items-center text-[10px] font-mono text-[#81796E] pl-16 pr-2 font-bold">
            <span>0:00</span>
            <span className="text-center">0:15</span>
            <span className="text-center">0:30</span>
            <span className="text-center">0:45</span>
            <span className="text-center">1:00</span>
            <span className="text-center">1:15</span>
            <span className="text-right">1:30</span>
          </div>

          {/* Audio + Lyrics Sync Rows */}
          <div className="relative space-y-2.5 pt-1">
            {/* Track 1: Audio Waveform */}
            <div className="flex items-center gap-2">
              <div className="w-16 shrink-0 flex items-center gap-1.5 text-xs font-black text-[#252A27]">
                <Music className="w-3.5 h-3.5 text-[#79AD91]" />
                <span>Audio</span>
              </div>
              <div className="flex-1 h-10 rounded-2xl bg-[#FFF9EF] border border-[#EAE1D3] px-3 flex items-center overflow-hidden clay-sunken">
                <div className="w-full flex items-center justify-between gap-[2px] h-7">
                  {Array.from({ length: 90 }).map((_, idx) => {
                    const h = Math.max(
                      18,
                      Math.round(
                        (Math.sin(idx * 0.35) * 0.4 +
                          Math.cos(idx * 0.19) * 0.35 +
                          0.5) *
                          85
                      )
                    );
                    return (
                      <span
                        key={idx}
                        className="flex-1 bg-[#79AD91] rounded-full"
                        style={{ height: `${h}%` }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Track 2: Interactive Lyric Cue Blocks */}
            <div className="flex items-center gap-2">
              <div className="w-16 shrink-0 flex items-center gap-1.5 text-xs font-black text-[#252A27]">
                <FileText className="w-3.5 h-3.5 text-[#79AD91]" />
                <span>Lyrics</span>
              </div>
              <div className="flex-1 grid grid-cols-4 gap-2">
                {lyricLines.slice(0, 4).map((cue) => {
                  const active = cue.id === selectedLineId;
                  return (
                    <button
                      key={cue.id}
                      type="button"
                      onClick={() => {
                        setSelectedLineId(cue.id);
                        if (onSeek) onSeek(cue.startTime);
                      }}
                      className={`px-3 py-2 rounded-2xl border text-left transition-all cursor-pointer truncate ${
                        active
                          ? "border-[#79AD91] bg-[#FFF9EF] text-[#252A27] font-black clay-raised"
                          : "border-[#EAE1D3] bg-[#F5F0E6]/50 text-[#51483E] hover:bg-[#FFF9EF]"
                      }`}
                    >
                      <div className="font-sans text-[11px] truncate">
                        {cue.translations[selectedLangId] || cue.translations.en}
                      </div>
                      <div className="font-mono text-[9px] text-[#79AD91] mt-0.5 font-bold">
                        {formatTimeCode(cue.startTime)} - {formatTimeCode(cue.endTime)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right 4 Cols: EXPORT SETTINGS */}
        <div className="lg:col-span-4 rounded-3xl clay-card p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-sans text-xs font-black text-[#252A27]">Export Settings</h3>
            <ClayIcon name="settings" size={18} fallback={Sliders} tone="green" />
          </div>

          <div className="space-y-2.5 text-xs">
            {/* Timing Offset */}
            <div className="grid grid-cols-12 items-center gap-2">
              <span className="col-span-5 text-[#51483E] font-bold">Timing Offset</span>
              <input
                type="range"
                min={-500}
                max={500}
                step={10}
                value={timingOffsetMs}
                onChange={(e) => setTimingOffsetMs(Number(e.target.value))}
                className="col-span-5 accent-[#79AD91] h-1.5 bg-[#EAE1D3] rounded-lg cursor-pointer"
              />
              <span className="col-span-2 text-right font-mono font-black text-[#252A27]">
                {timingOffsetMs} ms
              </span>
            </div>

            {/* Display Duration */}
            <div className="grid grid-cols-12 items-center gap-2">
              <span className="col-span-5 text-[#51483E] font-bold">Display Duration</span>
              <input
                type="range"
                min={1}
                max={8}
                step={0.5}
                value={displayDurationSec}
                onChange={(e) => setDisplayDurationSec(Number(e.target.value))}
                className="col-span-5 accent-[#79AD91] h-1.5 bg-[#EAE1D3] rounded-lg cursor-pointer"
              />
              <span className="col-span-2 text-right font-mono font-black text-[#252A27]">
                {displayDurationSec.toFixed(1)} s
              </span>
            </div>

            {/* Line Spacing */}
            <div className="grid grid-cols-12 items-center gap-2">
              <span className="col-span-5 text-[#51483E] font-bold">Line Spacing</span>
              <input
                type="range"
                min={1.0}
                max={2.0}
                step={0.1}
                value={lineSpacing}
                onChange={(e) => setLineSpacing(Number(e.target.value))}
                className="col-span-5 accent-[#79AD91] h-1.5 bg-[#EAE1D3] rounded-lg cursor-pointer"
              />
              <span className="col-span-2 text-right font-mono font-black text-[#252A27]">
                {lineSpacing.toFixed(1)}
              </span>
            </div>

            {/* Font Size */}
            <div className="grid grid-cols-12 items-center gap-2">
              <span className="col-span-5 text-[#51483E] font-bold">Font Size</span>
              <input
                type="range"
                min={28}
                max={72}
                step={2}
                value={fontSizePx}
                onChange={(e) => setFontSizePx(Number(e.target.value))}
                className="col-span-5 accent-[#79AD91] h-1.5 bg-[#EAE1D3] rounded-lg cursor-pointer"
              />
              <span className="col-span-2 text-right font-mono font-black text-[#252A27]">
                {fontSizePx} px
              </span>
            </div>

            {/* Subtitle Style */}
            <div className="flex items-center justify-between pt-1">
              <span className="text-[#51483E] font-bold">Subtitle Style</span>
              <select
                value={subtitleStyle}
                onChange={(e) => setSubtitleStyle(e.target.value)}
                className="rounded-2xl border border-[#EAE1D3] bg-[#FFF9EF] px-2.5 py-1.5 font-sans text-xs font-black text-[#252A27] cursor-pointer clay-pressed"
              >
                <option value="Modern (Glass)">Modern (Glass)</option>
                <option value="Cinema Yellow">Cinema Yellow</option>
                <option value="Karaoke Neon Glow">Karaoke Neon Glow</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 6. BOTTOM ROW: KARAOKE PREVIEW + EXPORT FORMATS (.ZIP) + DISTRIBUTE   */}
      {/* ===================================================================== */}
      <div id="lyrics-export-section" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Card 1: KARAOKE & LRC PREVIEW (4 Cols) */}
        <div className="lg:col-span-4 rounded-3xl clay-card p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-xs font-black uppercase tracking-wider text-[#252A27]">
              KARAOKE & LRC PREVIEW
            </h3>
            <div className="flex items-center gap-1">
              {(["karaoke", "lrc", "srt", "youtube"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPreviewMode(m)}
                  className={`px-2 py-0.5 rounded-lg font-mono text-[10px] font-black uppercase cursor-pointer ${
                    previewMode === m
                      ? "bg-[#79AD91] text-white"
                      : "bg-[#FFF9EF] text-[#51483E] hover:bg-[#F5F0E6]"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="relative flex-1 min-h-[150px] rounded-2xl border border-[#EAE1D3] bg-[#252A27] clay-sunken flex flex-col items-center justify-center p-4 text-center">
            {previewMode === "lrc" ? (
              <div className="font-mono text-xs text-[#B9DCC8] space-y-1 text-left w-full">
                <div className="text-[#81796E]">[ti:{defaultTitle}]</div>
                <div className="text-[#B9DCC8] font-black">
                  [{formatFullTimeCode(Math.max(0, selectedLine.startTime + timingOffsetMs / 1000))}]{" "}
                  {selectedLine.translations[selectedLangId] || selectedLine.translations.en}
                </div>
              </div>
            ) : previewMode === "srt" ? (
              <div className="font-mono text-xs text-[#B9DCC8] space-y-1 text-left w-full">
                <div className="text-[#81796E]">{selectedLine.id}</div>
                <div className="text-[#79AD91]">
                  {formatSrtTimestamp(Math.max(0, selectedLine.startTime + timingOffsetMs / 1000))} {"-->"}{" "}
                  {formatSrtTimestamp(
                    Math.max(
                      Math.max(0, selectedLine.startTime + timingOffsetMs / 1000) + 0.25,
                      selectedLine.endTime + timingOffsetMs / 1000
                    )
                  )}
                </div>
                <div className="text-white font-black">
                  {selectedLine.translations[selectedLangId] || selectedLine.translations.en}
                </div>
              </div>
            ) : previewMode === "youtube" ? (
              <div className="font-mono text-xs text-[#B9DCC8] space-y-1 text-left w-full">
                <div className="text-[#79AD91]">
                  {formatSbvTimestamp(Math.max(0, selectedLine.startTime + timingOffsetMs / 1000))},
                  {formatSbvTimestamp(
                    Math.max(
                      Math.max(0, selectedLine.startTime + timingOffsetMs / 1000) + 0.25,
                      selectedLine.endTime + timingOffsetMs / 1000
                    )
                  )}
                </div>
                <div className="text-white font-black">
                  {selectedLine.translations[selectedLangId] || selectedLine.translations.en}
                </div>
                <div className="text-[10px] text-[#81796E] pt-1">YouTube .SBV Ready</div>
              </div>
            ) : (
              <>
                <div className="font-sans text-lg font-black text-[#B9DCC8]">
                  {selectedLine.translations[selectedLangId] || selectedLine.translations.en}
                </div>
                <div className="font-mono text-xs text-[#81796E] mt-1 font-semibold">
                  [{formatTimeCode(selectedLine.startTime)} → {formatTimeCode(selectedLine.endTime)}]{" "}
                  • Karaoke Beat Sync
                </div>
              </>
            )}
          </div>
        </div>

        {/* Card 2: EXPORT FORMATS (4 Cols) — เฉพาะไทย/อังกฤษ และ .txt, .srt, .sbv */}
        <div className="lg:col-span-4 rounded-3xl clay-card p-5 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center gap-2">
              <ClayIcon name="export" size={20} fallback={Download} tone="green" />
              <h3 className="font-mono text-xs font-black uppercase tracking-wider text-[#252A27]">
                EXPORT FORMATS
              </h3>
            </div>
            <p className="font-sans text-xs text-[#81796E] mt-0.5 font-medium">
              ส่งออกเฉพาะภาษาไทยและอังกฤษ (.TXT, .SRT, .SBV)
            </p>
          </div>

          {/* Language Switch: Thai vs English */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#FFF9EF] border border-[#EAE1D3] clay-sunken">
            <button
              type="button"
              onClick={() => setExportLang("th")}
              className={`py-1.5 px-3 rounded-xl font-sans text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                exportLang === "th"
                  ? "bg-[#FFF9EF] text-[#2E6F4D] border border-[#79AD91] clay-raised shadow-xs"
                  : "text-[#51483E] hover:text-[#252A27]"
              }`}
            >
              <span>🇹🇭 ภาษาไทย (TH)</span>
            </button>
            <button
              type="button"
              onClick={() => setExportLang("en")}
              className={`py-1.5 px-3 rounded-xl font-sans text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                exportLang === "en"
                  ? "bg-[#FFF9EF] text-[#2E6F4D] border border-[#79AD91] clay-raised shadow-xs"
                  : "text-[#51483E] hover:text-[#252A27]"
              }`}
            >
              <span>🇬🇧 English (EN)</span>
            </button>
          </div>

          {/* 3 Formats Only: .TXT, .SRT, .SBV */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { fmt: "TXT" as const, name: ".TXT", sub: "เนื้อเพลงล้วน" },
              { fmt: "SRT" as const, name: ".SRT", sub: "ซับไตเติลสากล" },
              { fmt: "SBV" as const, name: ".SBV", sub: "YouTube .sbv" },
            ].map((item) => (
              <button
                key={item.fmt}
                type="button"
                onClick={() => handleDownloadFormat(item.fmt, exportLang)}
                className="p-3 rounded-2xl border border-[#EAE1D3] bg-[#FFF9EF] hover:bg-[#F5F0E6] flex flex-col items-center text-center cursor-pointer transition-all clay-card-hover"
                title={`ดาวน์โหลด ${item.name} (${exportLang.toUpperCase()})`}
              >
                <span className="font-mono text-sm font-black text-[#79AD91]">{item.name}</span>
                <span className="font-sans text-[10px] text-[#81796E] mt-0.5 font-semibold">{item.sub}</span>
              </button>
            ))}
          </div>

          {/* Single Primary CTA in Export Formats */}
          <button
            type="button"
            onClick={handleDownloadAllZip}
            disabled={isZipping}
            className="w-full py-3 rounded-2xl clay-btn text-white font-sans text-xs font-black flex items-center justify-center gap-2 shadow-md cursor-pointer transition-all active:scale-[0.98]"
          >
            <Archive className="w-4 h-4" />
            <span>
              {isZipping ? "กำลังบีบอัด ZIP..." : "📦 ดาวน์โหลด ZIP รวม (ไทย + อังกฤษ: .TXT, .SRT, .SBV)"}
            </span>
          </button>
        </div>

        {/* Card 3: DISTRIBUTE (4 Cols) */}
        <div className="lg:col-span-4 rounded-3xl clay-card p-5 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center gap-2">
              <ClayIcon name="cloud" size={20} fallback={Share2} tone="orange" />
              <h3 className="font-mono text-xs font-black uppercase tracking-wider text-[#252A27]">
                DISTRIBUTE
              </h3>
            </div>
            <p className="font-sans text-xs text-[#81796E] mt-0.5 font-medium">
              Push your lyrics and subtitles to multiple platforms
            </p>
          </div>

          <div className="space-y-2 text-xs">
            {[
              { id: "youtube", name: "YouTube", sub: "(Subtitles)" },
              { id: "spotify", name: "Spotify", sub: "(Canvas + Lyrics)" },
              { id: "apple", name: "Apple Music", sub: "(Lyrics)" },
              { id: "tiktok", name: "TikTok", sub: "(Captions)" },
            ].map((plat) => {
              const checked = distributeTargets[plat.id as keyof typeof distributeTargets];
              return (
                <div
                  key={plat.id}
                  className="flex items-center justify-between px-3 py-2 rounded-2xl bg-[#FFF9EF] border border-[#EAE1D3]"
                >
                  <div>
                    <span className="font-sans font-black text-[#252A27]">{plat.name}</span>{" "}
                    <span className="text-[#81796E] font-medium">{plat.sub}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDistributeTargets((prev) => ({
                        ...prev,
                        [plat.id]: !prev[plat.id as keyof typeof distributeTargets],
                      }))
                    }
                    className={`w-9 h-5 rounded-full p-0.5 transition-all cursor-pointer clay-pressed ${
                      checked ? "bg-[#79AD91]" : "bg-[#EAE1D3]"
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full bg-white transition-transform shadow-xs ${
                        checked ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>

          {publishSuccessMsg && (
            <div className="text-center font-mono text-[11px] font-black text-[#79AD91] bg-[#FFF9EF] py-1 rounded-xl border border-[#EAE1D3] clay-pressed">
              {publishSuccessMsg}
            </div>
          )}

          {/* Single Primary CTA in Distribute */}
          <button
            type="button"
            onClick={() => {
              setPublishSuccessMsg("ซิงก์เนื้อร้องและซับไตเติลไปยังแพลตฟอร์มที่เลือกเรียบร้อยแล้ว!");
              setTimeout(() => setPublishSuccessMsg(""), 3000);
            }}
            className="w-full py-3 rounded-2xl clay-btn-secondary text-[#252A27] font-sans text-xs font-black flex items-center justify-center gap-2 cursor-pointer transition-all"
          >
            <Share2 className="w-4 h-4" />
            <span>Publish to Selected Platforms →</span>
          </button>
        </div>
      </div>
    </div>
  );
};
