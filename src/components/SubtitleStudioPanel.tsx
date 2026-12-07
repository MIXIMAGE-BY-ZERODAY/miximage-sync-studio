/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from "react";
import { 
  FileText, 
  Sparkles, 
  Download, 
  Copy, 
  Check, 
  Play, 
  Pause, 
  Clock, 
  Globe, 
  Plus, 
  Trash2, 
  RotateCcw, 
  Share2, 
  Film, 
  Youtube, 
  Facebook, 
  Music, 
  Sliders,
  CheckCircle2,
  FileCode,
  Archive,
  Volume2,
  Upload,
  AlertTriangle,
  Wrench
} from "lucide-react";
import JSZip from "jszip";
import { SubtitleCue, SubtitleProject } from "../types";
import { 
  formatDisplayTime,
  generateSrt, 
  generateSbv, 
  generateVtt, 
  generateLrc,
  generateAss,
  generateYoutubeDescription,
  adjustCuesOffset,
  normalizeSubtitleCues,
  validateSubtitleCues,
  parseSubtitleFile,
  alignLyricsToAudioBuffer,
  stripBracketTagsFromLyrics,
  extractCleanLyricLines,
  distributeLinesByLength
} from "../lib/subtitleUtils";
import {
  transcribeSubtitles,
  buildClientSubtitleProject,
  sanitizeSubtitleFilenameStem,
  triggerTextDownload,
  copyToClipboardSafe
} from "../lib/subtitleService";
import { ClayIcon } from "./ClayIcon";

interface SubtitleStudioPanelProps {
  defaultTitle: string;
  defaultArtist: string;
  defaultGenre: string;
  duration: number;
  audioBuffer?: AudioBuffer | null;
  currentTime?: number;
  isPlaying?: boolean;
  onTogglePlay?: () => void;
  onSeek?: (time: number) => void;
  geminiApiKey?: string;
  bedrockApiKey?: string;
  bedrockModel?: string;
  aiProvider?: string;
  onAudioUploadRequested?: () => void;
}

export const SubtitleStudioPanel: React.FC<SubtitleStudioPanelProps> = ({
  defaultTitle,
  defaultArtist,
  defaultGenre,
  duration,
  audioBuffer,
  currentTime = 0,
  isPlaying = false,
  onTogglePlay,
  onSeek,
  geminiApiKey,
  bedrockApiKey,
  bedrockModel,
  aiProvider,
  onAudioUploadRequested
}) => {
  const [trackTitle, setTrackTitle] = useState(defaultTitle || "Untitled Master");
  const [artistName, setArtistName] = useState(defaultArtist || "Artist");
  const [language, setLanguage] = useState<string>("th");
  const [providedLyrics, setProvidedLyrics] = useState<string>("");
  const [showLyricsInput, setShowLyricsInput] = useState<boolean>(false);
  
  const [project, setProject] = useState<SubtitleProject | null>(null);
  const [cues, setCues] = useState<SubtitleCue[]>([]);
  const [activeTab, setActiveTab] = useState<"visual" | "srt" | "sbv" | "vtt" | "lrc" | "youtube">("visual");
  const [isLoading, setIsLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [engineUsed, setEngineUsed] = useState<string | null>(null);

  const activeCueRef = useRef<HTMLDivElement | null>(null);
  const subtitleFileInputRef = useRef<HTMLInputElement | null>(null);
  const txtLyricsFileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync title when default changes
  useEffect(() => {
    if (defaultTitle && defaultTitle !== "Untitled Master") {
      setTrackTitle(defaultTitle);
    }
  }, [defaultTitle]);

  // Live validation report for SRT/SBV compliance
  const validationReport = useMemo(() => validateSubtitleCues(cues), [cues]);

  // Find currently playing active cue based on currentTime
  const activeCue = cues.find(c => currentTime >= c.startTime && currentTime <= c.endTime);

  // Copy helper
  const handleCopy = async (text: string, key: string) => {
    const ok = await copyToClipboardSafe(text);
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2500);
    } else {
      setErrorMessage("เบราว์เซอร์บล็อกการคัดลอกอัตโนมัติ กรุณากด Ctrl+C จากกล่องโค้ดด้านล่าง");
    }
  };

  // Download single file helper
  const downloadFile = (filename: string, content: string, mimeType: string = "text/plain;charset=utf-8") => {
    triggerTextDownload(filename, content, mimeType);
  };

  // 1-Click Real Transcribe & Vocal-Sync Pipeline (Gemini -> Whisper -> Client Acoustic Aligner)
  const handleGenerateSubtitles = async () => {
    setErrorMessage(null);
    setIsLoading(true);
    setStatusMessage("กำลังเตรียมไฟล์เสียงและตรวจสอบเอ็นจินถอดคำร้อง...");

    try {
      const effectiveDuration = audioBuffer?.duration || duration || 180;
      const result = await transcribeSubtitles({
        audioBuffer,
        trackTitle,
        artistName,
        genre: defaultGenre,
        duration: effectiveDuration,
        language,
        providedLyrics: providedLyrics.trim() || undefined,
        geminiApiKey,
        bedrockApiKey,
        bedrockModel,
        aiProvider,
        onProgress: (msg) => setStatusMessage(msg)
      });

      const normalized = normalizeSubtitleCues(result.cues || [], { fixOverlaps: true });
      const cleanProject = buildClientSubtitleProject(normalized, {
        trackTitle,
        artistName,
        language: result.language || language,
        duration: result.duration || effectiveDuration,
        engine: result.engine || "unknown"
      });

      setProject(cleanProject);
      setCues(normalized);
      setEngineUsed(result.engine || null);
      setStatusMessage(
        `สร้างซับไตเติ้ลสำเร็จ ${normalized.length} ท่อน (${result.engine}) พร้อมส่งออก .srt / .sbv`
      );
      setTimeout(() => setStatusMessage(null), 5000);
    } catch (err: any) {
      console.error("Transcribe error:", err);
      const msg = err?.message || "ไม่สามารถถอดเสียงหรือจัดเวลาซับไตเติ้ลได้ กรุณาตรวจสอบไฟล์เสียงหรือเนื้อเพลง";
      setErrorMessage(msg);
      setStatusMessage(null);
      if (!audioBuffer && !providedLyrics.trim()) {
        setShowLyricsInput(true);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Import existing .srt / .sbv / .vtt / .lrc / .txt file for editing, validation, or format conversion
  const handleImportSubtitleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const importedFile = e.target.files?.[0];
    if (!importedFile) return;

    setErrorMessage(null);
    try {
      const text = await importedFile.text();
      const effectiveDuration = audioBuffer?.duration || duration || 180;
      const parsed = parseSubtitleFile(importedFile.name, text, effectiveDuration);

      if (parsed.cues.length === 0) {
        setErrorMessage(`ไม่พบข้อความซับไตเติ้ลที่อ่านได้ในไฟล์ "${importedFile.name}"`);
        return;
      }

      let rawCues = parsed.cues;
      let engineLabel = `import-${parsed.detectedFormat}`;
      const bracketCount = (text.match(/\[[^\]]*\]/g) || []).length;

      if (parsed.detectedFormat === "txt") {
        const cleanRawText = stripBracketTagsFromLyrics(text);
        setProvidedLyrics(cleanRawText);
        setShowLyricsInput(true);
        const rawLines = extractCleanLyricLines(text);
        if (audioBuffer && rawLines.length > 0) {
          const aligned = alignLyricsToAudioBuffer(audioBuffer, rawLines);
          if (aligned.length > 0) {
            rawCues = aligned;
            engineLabel = "import-txt-acoustic";
          }
        }
      }

      const normalized = normalizeSubtitleCues(rawCues, { fixOverlaps: true });
      const importedStem = sanitizeSubtitleFilenameStem(
        importedFile.name.replace(/\.[^.]+$/, ""),
        trackTitle || "Subtitles"
      );
      if (!defaultTitle || defaultTitle === "Untitled Master" || trackTitle === "Untitled Master") {
        setTrackTitle(importedStem);
      }

      const cleanProject = buildClientSubtitleProject(normalized, {
        trackTitle: trackTitle || importedStem,
        artistName,
        language,
        duration: effectiveDuration,
        engine: engineLabel
      });

      setProject(cleanProject);
      setCues(normalized);
      setEngineUsed(engineLabel);
      const bracketNote =
        bracketCount > 0 ? ` (ตัดท่อน [...] ออกอัตโนมัติ ${bracketCount} จุด — จับเฉพาะเนื้อร้อง)` : "";
      setStatusMessage(
        `นำเข้าไฟล์ ${parsed.detectedFormat.toUpperCase()} สำเร็จ ${normalized.length} ท่อน${bracketNote} — ส่งออก .TH.SRT / .sbv ได้ทันที`
      );
      setTimeout(() => setStatusMessage(null), 5000);
    } catch (err: any) {
      setErrorMessage(`นำเข้าไฟล์ไม่สำเร็จ: ${err?.message || "รูปแบบไฟล์ไม่ถูกต้อง"}`);
    } finally {
      e.target.value = "";
    }
  };

  // Load a plain .txt lyrics file directly into the Optional Lyrics box (auto-strips [...])
  const handleLoadTxtIntoLyricsBox = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const txtFile = e.target.files?.[0];
    if (!txtFile) return;
    setErrorMessage(null);
    try {
      const raw = (await txtFile.text()).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
      if (!raw) {
        setErrorMessage(`ไฟล์ "${txtFile.name}" ว่างเปล่า`);
        return;
      }
      const bracketCount = (raw.match(/\[[^\]]*\]/g) || []).length;
      const parsed = parseSubtitleFile(txtFile.name, raw, audioBuffer?.duration || duration || 180);
      const nextLyrics =
        parsed.detectedFormat === "txt" || parsed.cues.length === 0
          ? stripBracketTagsFromLyrics(raw)
          : parsed.cues.map((c) => c.text).join("\n");
      setProvidedLyrics(nextLyrics);
      setShowLyricsInput(true);
      const cleanLines = extractCleanLyricLines(nextLyrics);
      const effectiveDuration = audioBuffer?.duration || duration || 180;
      const rawCues =
        audioBuffer && cleanLines.length > 0
          ? alignLyricsToAudioBuffer(audioBuffer, cleanLines)
          : distributeLinesByLength(cleanLines, effectiveDuration);
      const normalized = normalizeSubtitleCues(rawCues, { fixOverlaps: true });
      if (normalized.length > 0) {
        const cleanProject = buildClientSubtitleProject(normalized, {
          trackTitle,
          artistName,
          language,
          duration: effectiveDuration,
          engine: audioBuffer ? "txt-acoustic-sync" : "txt-direct-sync",
        });
        setProject(cleanProject);
        setCues(normalized);
        setEngineUsed(audioBuffer ? "txt-acoustic-sync" : "txt-direct-sync");
      }
      const bracketNote =
        bracketCount > 0 ? ` (ตัดท่อน [...] ออกอัตโนมัติ ${bracketCount} จุด)` : "";
      setStatusMessage(
        `โหลดเนื้อร้องจากไฟล์ "${txtFile.name}" สำเร็จ (${cleanLines.length} ท่อน${bracketNote}) — สร้างซับไตเติ้ลพร้อมส่งออกแล้ว`
      );
      setTimeout(() => setStatusMessage(null), 5000);
    } catch (err: any) {
      setErrorMessage(`ไม่สามารถอ่านไฟล์ข้อความได้: ${err?.message || "Unknown error"}`);
    } finally {
      e.target.value = "";
    }
  };

  // Convert user-entered lyrics directly into cues (stripping [...] tags)
  const handleApplyLyricsDirectly = () => {
    setErrorMessage(null);
    const bracketCount = (providedLyrics.match(/\[[^\]]*\]/g) || []).length;
    const cleaned = stripBracketTagsFromLyrics(providedLyrics);
    const cleanLines = extractCleanLyricLines(cleaned);
    if (cleanLines.length === 0) {
      setErrorMessage("ไม่พบเนื้อร้องหลังจากตัดท่อน [...] ออก กรุณาวางเนื้อเพลงก่อน");
      return;
    }
    setProvidedLyrics(cleaned);
    const effectiveDuration = audioBuffer?.duration || duration || 180;
    const rawCues =
      audioBuffer && cleanLines.length > 0
        ? alignLyricsToAudioBuffer(audioBuffer, cleanLines)
        : distributeLinesByLength(cleanLines, effectiveDuration);
    const normalized = normalizeSubtitleCues(rawCues, { fixOverlaps: true });
    const cleanProject = buildClientSubtitleProject(normalized, {
      trackTitle,
      artistName,
      language,
      duration: effectiveDuration,
      engine: audioBuffer ? "manual-lyrics-acoustic" : "manual-lyrics-sync",
    });
    setProject(cleanProject);
    setCues(normalized);
    setEngineUsed(audioBuffer ? "manual-lyrics-acoustic" : "manual-lyrics-sync");
    const bracketNote =
      bracketCount > 0 ? ` (ตัดท่อน [...] ออกอัตโนมัติ ${bracketCount} จุด — จับเฉพาะเนื้อร้อง)` : "";
    setStatusMessage(
      `สร้างซับไตเติ้ลจากเนื้อร้องสำเร็จ ${normalized.length} ท่อน${bracketNote} — พร้อมดาวน์โหลด .TH.SRT / .sbv`
    );
    setTimeout(() => setStatusMessage(null), 5000);
  };

  // Re-calculate all formats when cues change
  const updateCues = (newCues: SubtitleCue[]) => {
    setCues(newCues);
    setProject(
      buildClientSubtitleProject(newCues, {
        trackTitle,
        artistName,
        language,
        duration: audioBuffer?.duration || duration || 180,
        engine: engineUsed || "manual-edit"
      })
    );
  };

  // Auto-fix timeline overlaps, negative times, and cue numbering
  const handleAutoFixCues = () => {
    const fixed = normalizeSubtitleCues(cues, { fixOverlaps: true, minDuration: 0.25 });
    updateCues(fixed);
    setErrorMessage(null);
    setStatusMessage(`ปรับแก้ลำดับเวลาและแก้การทับซ้อนเรียบร้อย (${fixed.length} ท่อน)`);
    setTimeout(() => setStatusMessage(null), 3500);
  };

  // Global Timing Offset Adjuster (e.g. +0.1s or -0.5s)
  const handleShiftOffset = (seconds: number) => {
    const updated = adjustCuesOffset(cues, seconds, duration || 3600);
    updateCues(updated);
  };

  // Edit single cue safely (never allowing NaN or negative timestamps)
  const handleEditCue = (id: number, field: keyof SubtitleCue, value: any) => {
    const safeVal =
      field === "startTime" || field === "endTime"
        ? Number.isFinite(Number(value))
          ? Math.max(0, Number(value))
          : 0
        : value;
    const updated = cues.map(c => {
      if (c.id === id) {
        return { ...c, [field]: safeVal };
      }
      return c;
    });
    updateCues(updated);
  };

  // Add new cue line
  const handleAddCue = () => {
    const lastCue = cues[cues.length - 1];
    const newStart = lastCue ? Number((lastCue.endTime + 0.25).toFixed(2)) : Math.max(0, currentTime || 0);
    const newEnd = Number((newStart + 3.5).toFixed(2));
    const newCue: SubtitleCue = {
      id: (cues.length > 0 ? Math.max(...cues.map(c => c.id)) : 0) + 1,
      startTime: newStart,
      endTime: newEnd,
      text: "เนื้อร้องท่อนใหม่...",
      vocalEnergy: 85
    };
    updateCues([...cues, newCue]);
  };

  // Delete single cue
  const handleDeleteCue = (id: number) => {
    const updated = cues.filter(c => c.id !== id);
    updateCues(updated);
  };

  // Download All Subtitle Formats in 1 ZIP Pack
  const handleDownloadAllZip = async () => {
    if (cues.length === 0) return;
    const normalized = normalizeSubtitleCues(cues, { fixOverlaps: true });
    const srt = generateSrt(normalized);
    const sbv = generateSbv(normalized);
    const vtt = generateVtt(normalized, language);
    const lrc = generateLrc(normalized, trackTitle, artistName);
    const ass = generateAss(normalized, trackTitle);
    const ytDesc = generateYoutubeDescription(normalized, trackTitle, artistName);

    const safeStem = sanitizeSubtitleFilenameStem(trackTitle || defaultTitle, "Subtitles");
    const safeArtist = sanitizeSubtitleFilenameStem(artistName, "Artist");
    const packName = `${safeArtist}_${safeStem}`.replace(/\s+/g, "_");
    const langTag = language && language !== "auto" ? `.${language.toLowerCase()}` : ".th";
    const langTagUpper = (language && language !== "auto" ? language : "th").toUpperCase();

    const zip = new JSZip();
    const folder = zip.folder(`${packName}_Subtitles_Pack`);

    if (folder) {
      folder.file(`${safeStem}.${langTagUpper}.SRT`, srt);
      folder.file(`${safeStem}.sbv`, sbv);
      folder.file(`${safeStem}${langTag}.vtt`, vtt);
      folder.file(`${safeStem}.lrc`, lrc);
      folder.file(`${safeStem}.ass`, ass);
      folder.file(`${packName}_YouTube_Description_Timestamps.txt`, ytDesc);
    }

    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${packName}_Subtitles_Pack.zip`;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try {
        document.body.removeChild(a);
      } catch {}
      URL.revokeObjectURL(url);
    }, 250);
  };

  // Calculated current exports
  const safeFileStem = sanitizeSubtitleFilenameStem(trackTitle || defaultTitle, "Subtitles");
  const safeArtistStem = sanitizeSubtitleFilenameStem(artistName, "Artist");
  const langExtensionSuffix = language && language !== "auto" ? `.${language.toLowerCase()}` : ".th";
  const langUpperCode = (language && language !== "auto" ? language : "th").toUpperCase();

  const currentSrt = cues.length > 0 ? generateSrt(cues) : "";
  const currentSbv = cues.length > 0 ? generateSbv(cues) : "";
  const currentVtt = cues.length > 0 ? generateVtt(cues, language) : "";
  const currentLrc = cues.length > 0 ? generateLrc(cues, trackTitle, artistName) : "";
  const currentYt = cues.length > 0 ? generateYoutubeDescription(cues, trackTitle, artistName) : "";

  return (
    <div className="space-y-4 font-sans text-[#252A27]">
      {/* Hidden subtitle & txt lyrics import inputs */}
      <input
        ref={subtitleFileInputRef}
        type="file"
        accept=".txt,.srt,.sbv,.vtt,.lrc"
        onChange={handleImportSubtitleFile}
        className="hidden"
      />
      <input
        ref={txtLyricsFileInputRef}
        type="file"
        accept=".txt,.lrc,.srt,.sbv,.vtt"
        onChange={handleLoadTxtIntoLyricsBox}
        className="hidden"
      />

      {/* Studio Header Card */}
      <div className="rounded-3xl clay-card p-6 relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10 border-b border-[#EAE1D3] pb-4">
          <div>
            <div className="flex items-center gap-3 mb-1.5">
              <ClayIcon name="subtitle" size={32} fallback={FileText} tone="purple" />
              <div>
                <h2 className="text-base font-mono font-black uppercase tracking-wider text-[#252A27] flex items-center gap-2">
                  AI LYRICS & SUBTITLE STUDIO
                  <span className="text-[9px] bg-[#FFF9EF] text-[#A995DE] px-2.5 py-0.5 rounded-full border border-[#EAE1D3] font-mono font-black clay-pressed">
                    {engineUsed ? engineUsed.toUpperCase() : "WHISPER + GEMINI AI"}
                  </span>
                </h2>
                <p className="text-xs text-[#51483E] font-medium">
                  วิเคราะห์เสียงร้องจริง หรือนำเข้าไฟล์ .txt / .srt / .sbv เพื่อซิงค์เวลาและแปลงไฟล์ซับไตเติ้ล (.srt / .sbv / .vtt / .lrc / .ass) ทันที
                </p>
              </div>
            </div>
          </div>

          {/* Action Trigger Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {onAudioUploadRequested && (
              <button
                type="button"
                onClick={onAudioUploadRequested}
                className="py-2.5 px-3.5 rounded-2xl clay-btn-secondary text-[#252A27] font-mono text-xs font-black flex items-center gap-1.5 cursor-pointer"
                title="อัปโหลดหรือเปลี่ยนไฟล์เสียง"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#79AD91]" />
                <span>{audioBuffer ? "เปลี่ยนเสียง" : "อัปโหลดเสียง"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => subtitleFileInputRef.current?.click()}
              className="py-2.5 px-4 rounded-2xl clay-btn-sage text-white font-mono text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm"
              title="เพิ่มไฟล์เนื้อเพลง .txt (ตัดท่อน [...] ออกอัตโนมัติ) หรือไฟล์ซับ .srt, .sbv, .vtt, .lrc"
            >
              <Upload className="w-3.5 h-3.5 text-white" />
              <span>📄 เพิ่มไฟล์เนื้อเพลง .TXT / ซับฯ</span>
            </button>

            <button
              onClick={handleGenerateSubtitles}
              disabled={isLoading}
              className={`py-3 px-5 rounded-2xl font-mono text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2.5 cursor-pointer shadow-md ${
                isLoading
                  ? "bg-[#EAE1D3] text-[#81796E] cursor-not-allowed"
                  : "clay-btn text-white active:scale-95"
              }`}
            >
              <Sparkles className={`w-4 h-4 ${isLoading ? "animate-spin text-[#F28C35]" : "text-white"}`} />
              <span>
                {isLoading 
                  ? "AI ANALYZING & TRANSCRIBING..." 
                  : cues.length > 0 
                  ? "⚡ RE-ANALYZE & SYNC" 
                  : "✨ 1-CLICK AI TRANSCRIBE"}
              </span>
            </button>
          </div>
        </div>

        {/* Configuration Row */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mt-4 text-xs font-mono">
          <div>
            <label className="text-[10px] text-[#81796E] uppercase tracking-wider font-bold block mb-1">
              🎵 TRACK TITLE (ชื่อเพลง)
            </label>
            <input
              type="text"
              value={trackTitle}
              onChange={e => setTrackTitle(e.target.value)}
              className="w-full bg-[#FFF9EF] border border-[#EAE1D3] rounded-2xl px-3 py-2 text-[#252A27] font-mono text-xs font-bold focus:outline-none clay-pressed"
              placeholder="Title..."
            />
          </div>

          <div>
            <label className="text-[10px] text-[#81796E] uppercase tracking-wider font-bold block mb-1">
              🎤 ARTIST NAME (ชื่อศิลปิน)
            </label>
            <input
              type="text"
              value={artistName}
              onChange={e => setArtistName(e.target.value)}
              className="w-full bg-[#FFF9EF] border border-[#EAE1D3] rounded-2xl px-3 py-2 text-[#252A27] font-mono text-xs font-bold focus:outline-none clay-pressed"
              placeholder="Artist..."
            />
          </div>

          <div>
            <label className="text-[10px] text-[#81796E] uppercase tracking-wider font-bold block mb-1 flex items-center gap-1">
              <Globe className="w-3 h-3 text-[#A995DE]" />
              LANGUAGE (ภาษาเสียงร้อง)
            </label>
            <select
              value={language}
              onChange={e => setLanguage(e.target.value)}
              className="w-full bg-[#FFF9EF] border border-[#EAE1D3] rounded-2xl px-3 py-2 text-[#252A27] font-mono text-xs font-bold focus:outline-none clay-pressed"
            >
              <option value="th">🇹🇭 ภาษาไทย (Thai)</option>
              <option value="en">🇺🇸 English (อังกฤษ)</option>
              <option value="ja">🇯🇵 日本語 (Japanese)</option>
              <option value="ko">🇰🇷 한국어 (Korean)</option>
              <option value="zh">🇨🇳 中文 (Chinese)</option>
              <option value="es">🇪🇸 Español (Spanish)</option>
              <option value="auto">🌐 Auto Detect (ตรวจจับอัตโนมัติ)</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              onClick={() => setShowLyricsInput(prev => !prev)}
              className={`w-full py-2.5 px-3 rounded-2xl border text-xs font-mono font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                showLyricsInput || providedLyrics.trim().length > 0
                  ? "bg-[#FFF9EF] border-[#A995DE] text-[#A995DE] clay-raised"
                  : "clay-btn-secondary text-[#51483E] hover:text-[#252A27]"
              }`}
            >
              <Music className="w-3.5 h-3.5" />
              <span>{showLyricsInput ? "ซ่อนช่องเนื้อเพลง" : "ใส่เนื้อเพลงต้นฉบับ (Option)"}</span>
              {providedLyrics.trim().length > 0 && (
                <span className="w-2 h-2 rounded-full bg-[#79AD91]" />
              )}
            </button>
          </div>
        </div>

        {/* Optional Lyrics Input Accordion */}
        {showLyricsInput && (
          <div className="mt-3 p-4 rounded-2xl bg-[#FFF9EF] border-2 border-[#79AD91] clay-sunken space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#51483E]">
              <span className="flex items-center gap-1.5 text-[#252A27] font-black">
                <Sparkles className="w-3.5 h-3.5 text-[#F28C35]" />
                วางเนื้อเพลงหรือเพิ่มไฟล์ .TXT (ระบบจะตัดท่อนที่มี [...] ออกทั้งหมด จับเฉพาะเนื้อร้องอัตโนมัติ):
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => txtLyricsFileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl clay-btn-sage text-white text-[11px] font-mono font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-white" />
                  <span>📄 เลือกไฟล์ .TXT เนื้อเพลง</span>
                </button>
                {providedLyrics && (
                  <>
                    <button
                      type="button"
                      onClick={() => setProvidedLyrics(stripBracketTagsFromLyrics(providedLyrics))}
                      className="px-2.5 py-1.5 rounded-xl clay-btn-secondary text-[#252A27] text-[11px] font-mono font-black cursor-pointer"
                    >
                      ✂️ ตัด [...] ออกทันที
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyLyricsDirectly}
                      className="px-3 py-1.5 rounded-xl clay-btn text-white text-[11px] font-mono font-black cursor-pointer"
                    >
                      ✅ สร้างซับจากเนื้อร้องนี้ทันที
                    </button>
                    <button
                      type="button"
                      onClick={() => setProvidedLyrics("")}
                      className="text-[10px] text-[#C96B32] font-bold hover:underline cursor-pointer"
                    >
                      ล้างข้อความ
                    </button>
                  </>
                )}
              </div>
            </div>
            <textarea
              value={providedLyrics}
              onChange={e => setProvidedLyrics(e.target.value)}
              placeholder={"วางเนื้อเพลงแต่ละท่อน (หากมี [Intro], [Verse 1], [Chorus], [Solo] ระบบจะตัดท่อนที่มี [] ออกทั้งหมดและจับเฉพาะเนื้อร้อง):\n[Verse 1]\nทุกค่ำคืนที่ดาวพร่างพรายบนฟ้าไกล\nใจดวงนี้ยังมีแต่เธอเสมอ"}
              rows={4}
              className="w-full bg-[#F5F0E6]/50 border border-[#D5C7B2] rounded-xl p-3 text-[#252A27] text-xs font-sans font-semibold focus:outline-none clay-pressed"
            />
          </div>
        )}

        {/* Status notification */}
        {statusMessage && (
          <div className="mt-3 p-3 rounded-2xl bg-[#FFF9EF] border border-[#EAE1D3] text-xs text-[#C96B32] font-mono font-black flex items-center gap-2 clay-pressed">
            <Sparkles className="w-4 h-4 text-[#F28C35] animate-pulse shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Error notification */}
        {errorMessage && (
          <div className="mt-3 p-3 rounded-2xl bg-[#FFF5F5] border border-[#FCA5A5] text-xs text-[#B91C1C] font-mono font-bold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-[10px] underline cursor-pointer shrink-0"
            >
              ปิด
            </button>
          </div>
        )}
      </div>

      {/* Main Studio Work Area */}
      {cues.length > 0 ? (
        <div className="space-y-4">
          {/* Quick Export & Format Download Ribbon */}
          <div className="rounded-3xl clay-card p-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#EAE1D3] pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full shadow-xs ${validationReport.valid ? "bg-[#79AD91]" : "bg-[#F28C35]"}`} />
                <span className="font-mono text-xs font-black text-[#252A27] uppercase tracking-wider">
                  EXPORT READY ({cues.length} CUES)
                </span>
                {validationReport.valid ? (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#EBF7F0] border border-[#79AD91]/40 text-[#2E6F4D] font-mono font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    SRT/SBV Validated
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleAutoFixCues}
                    className="text-[10px] px-2.5 py-0.5 rounded-full bg-[#FFF4E5] border border-[#F28C35]/50 text-[#C96B32] font-mono font-black flex items-center gap-1 cursor-pointer hover:bg-[#FFE8CC]"
                    title={validationReport.issues.slice(0, 5).map(i => `#${i.cueId}: ${i.message}`).join("\n")}
                  >
                    <Wrench className="w-3 h-3" />
                    พบ {validationReport.issues.length} จุดผิดปกติ — ซ่อมไทม์ไลน์อัตโนมัติ
                  </button>
                )}
              </div>

              {/* Download Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {/* 1. Download .srt */}
                <button
                  onClick={() => downloadFile(`${safeFileStem}.${langUpperCode}.SRT`, currentSrt, "application/x-subrip;charset=utf-8")}
                  className="py-2 px-3 rounded-xl bg-[#FFF9EF] hover:bg-[#F5F0E6] border border-[#EAE1D3] text-[#252A27] text-xs font-mono font-black flex items-center gap-1.5 transition-all cursor-pointer clay-card-hover"
                  title={`รองรับ Facebook Video, Premiere Pro, CapCut, DaVinci Resolve (${safeFileStem}.${langUpperCode}.SRT)`}
                >
                  <Facebook className="w-3.5 h-3.5 text-[#3B82F6]" />
                  <span>⬇️ .{langUpperCode}.SRT</span>
                </button>

                {/* 2. Download .sbv */}
                <button
                  onClick={() => downloadFile(`${safeFileStem}.sbv`, currentSbv, "text/plain;charset=utf-8")}
                  className="py-2 px-3 rounded-xl bg-[#FFF9EF] hover:bg-[#F5F0E6] border border-[#EAE1D3] text-[#252A27] text-xs font-mono font-black flex items-center gap-1.5 transition-all cursor-pointer clay-card-hover"
                  title={`รองรับ YouTube Creator Studio Subtitles 1-Click Upload (${safeFileStem}.sbv)`}
                >
                  <Youtube className="w-3.5 h-3.5 text-[#EF4444]" />
                  <span>⬇️ .sbv (YOUTUBE)</span>
                </button>

                {/* 3. Download .vtt */}
                <button
                  onClick={() => downloadFile(`${safeArtistStem}_${safeFileStem}.vtt`, currentVtt, "text/vtt;charset=utf-8")}
                  className="py-2 px-3 rounded-xl bg-[#FFF9EF] hover:bg-[#F5F0E6] border border-[#EAE1D3] text-[#51483E] text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer clay-card-hover"
                >
                  <FileCode className="w-3.5 h-3.5 text-[#79AD91]" />
                  <span>.VTT</span>
                </button>

                {/* 4. Download .lrc */}
                <button
                  onClick={() => downloadFile(`${safeArtistStem}_${safeFileStem}.lrc`, currentLrc, "text/plain;charset=utf-8")}
                  className="py-2 px-3 rounded-xl bg-[#FFF9EF] hover:bg-[#F5F0E6] border border-[#EAE1D3] text-[#51483E] text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer clay-card-hover"
                >
                  <Music className="w-3.5 h-3.5 text-[#F28C35]" />
                  <span>.LRC (KARAOKE)</span>
                </button>

                {/* 5. Download All in ZIP */}
                <button
                  onClick={handleDownloadAllZip}
                  className="py-2 px-3.5 rounded-xl clay-btn text-white text-xs font-mono font-black flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 shadow-md"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>📦 DOWNLOAD ALL (.ZIP)</span>
                </button>
              </div>
            </div>

            {/* Quick Copy Helpers */}
            <div className="flex flex-wrap items-center justify-between gap-3 mt-3 pt-1 text-xs">
              <span className="text-[11px] text-[#81796E] font-mono font-semibold">
                📋 คัดลอกไปใช้งานทันที:
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => handleCopy(currentSrt, "srt")}
                  className="px-2.5 py-1 rounded-xl bg-[#FFF9EF] border border-[#EAE1D3] text-[#252A27] text-[11px] font-mono font-bold flex items-center gap-1 hover:border-[#79AD91] cursor-pointer clay-pressed"
                >
                  {copiedKey === "srt" ? <Check className="w-3 h-3 text-[#79AD91]" /> : <Copy className="w-3 h-3 text-[#81796E]" />}
                  <span>{copiedKey === "srt" ? "คัดลอก SRT แล้ว!" : "Copy .SRT"}</span>
                </button>

                <button
                  onClick={() => handleCopy(currentSbv, "sbv")}
                  className="px-2.5 py-1 rounded-xl bg-[#FFF9EF] border border-[#EAE1D3] text-[#252A27] text-[11px] font-mono font-bold flex items-center gap-1 hover:border-[#79AD91] cursor-pointer clay-pressed"
                >
                  {copiedKey === "sbv" ? <Check className="w-3 h-3 text-[#79AD91]" /> : <Copy className="w-3 h-3 text-[#81796E]" />}
                  <span>{copiedKey === "sbv" ? "คัดลอก SBV แล้ว!" : "Copy .SBV"}</span>
                </button>

                <button
                  onClick={() => handleCopy(currentYt, "yt")}
                  className="px-2.5 py-1 rounded-xl bg-[#FFF9EF] border border-[#EAE1D3] text-[#252A27] text-[11px] font-mono font-bold flex items-center gap-1 hover:border-[#79AD91] cursor-pointer clay-pressed"
                >
                  {copiedKey === "yt" ? <Check className="w-3 h-3 text-[#79AD91]" /> : <Copy className="w-3 h-3 text-[#81796E]" />}
                  <span>{copiedKey === "yt" ? "คัดลอก YouTube แล้ว!" : "Copy YouTube"}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Live Karaoke Visualizer & Current Subtitle Banner */}
          <div className="rounded-3xl clay-card p-5 text-center relative overflow-hidden">
            <div className="flex items-center justify-between text-xs font-mono text-[#81796E] mb-2 border-b border-[#EAE1D3] pb-2">
              <div className="flex items-center gap-2">
                <span className="text-[#C96B32] font-black flex items-center gap-1">
                  <Volume2 className="w-3.5 h-3.5" />
                  LIVE SUBTITLE PREVIEW:
                </span>
                <span className="font-bold text-[#252A27]">{formatDisplayTime(currentTime)} / {formatDisplayTime(duration || 180)}</span>
              </div>

              {onTogglePlay && (
                <button
                  onClick={onTogglePlay}
                  className="px-3 py-1 rounded-xl clay-btn text-white text-xs font-black font-mono flex items-center gap-1.5 cursor-pointer active:scale-95 shadow-xs"
                >
                  {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  <span>{isPlaying ? "PAUSE PREVIEW" : "PLAY PREVIEW"}</span>
                </button>
              )}
            </div>

            {/* Glowing Active Subtitle Line */}
            <div className="min-h-[70px] flex flex-col items-center justify-center py-2">
              {activeCue ? (
                <div className="space-y-1 animate-fade-in">
                  <div className="text-xl md:text-2xl font-black text-[#252A27]">
                    "{activeCue.text}"
                  </div>
                  <div className="text-[11px] font-mono font-bold text-[#79AD91]">
                    ⏱️ {formatDisplayTime(activeCue.startTime)} ➔ {formatDisplayTime(activeCue.endTime)} (ความยาว {(activeCue.endTime - activeCue.startTime).toFixed(1)} วิ)
                  </div>
                </div>
              ) : (
                <div className="text-sm font-mono text-[#81796E] italic">
                  [ 🎵 ช่วงดนตรีบรรเลง / รอเสียงร้องเข้าตามไทม์โค้ด ]
                </div>
              )}
            </div>

            {/* Quick Global Offset Adjuster */}
            <div className="mt-3 pt-3 border-t border-[#EAE1D3] flex flex-wrap items-center justify-center gap-2 text-xs font-mono">
              <span className="text-[#51483E] font-bold flex items-center gap-1">
                <Sliders className="w-3.5 h-3.5 text-[#F28C35]" />
                ปรับเลื่อนเวลาทุกท่อนพร้อมกัน (Global Offset):
              </span>
              <div className="flex gap-1">
                {[-0.5, -0.1, 0.1, 0.5].map((val) => (
                  <button
                    key={val}
                    onClick={() => handleShiftOffset(val)}
                    className="px-2.5 py-1 rounded-xl bg-[#FFF9EF] border border-[#EAE1D3] hover:border-[#F28C35] text-[#252A27] font-black text-[10px] cursor-pointer clay-pressed"
                  >
                    {val > 0 ? `+${val}s` : `${val}s`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Subtitle Tabs: Visual Editor / SRT / SBV / VTT / LRC / YouTube */}
          <div className="rounded-2xl border border-[#D4AF37]/20 bg-[#141417]/90 backdrop-blur-xl p-4 shadow-xl space-y-4">
            {/* Tab Navigation */}
            <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
              {[
                { id: "visual", label: "📝 ตารางแก้ไขคำร้อง & ไทม์ไลน์ (Editor)" },
                { id: "srt", label: "Facebook / Premiere (.SRT)" },
                { id: "sbv", label: "YouTube Studio (.SBV)" },
                { id: "vtt", label: "WebVTT (.VTT)" },
                { id: "lrc", label: "Karaoke (.LRC)" },
                { id: "youtube", label: "YouTube Description Timestamps" },
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer ${
                    activeTab === tab.id
                      ? "bg-gradient-to-r from-[#D4AF37] to-[#AA820A] text-black shadow-md"
                      : "bg-[#09090B] text-[#A1A1AA] border border-white/10 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* TAB 1: VISUAL CUE EDITOR & TIMELINE */}
            {activeTab === "visual" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-[#A1A1AA] font-mono">
                  <span>กดที่บรรทัดใดก็ได้เพื่อกระโดดเล่นเพลงไปยังจุดนั้น (Click to Seek)</span>
                  <button
                    onClick={handleAddCue}
                    className="px-2.5 py-1 rounded-lg bg-[#09090B] hover:bg-[#27272A] border border-[#D4AF37]/40 text-[#F5D77F] text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>เพิ่มท่อนใหม่ (+ Add Cue)</span>
                  </button>
                </div>

                <div className="max-h-[420px] overflow-y-auto space-y-2 pr-1 font-mono text-xs">
                  {cues.map((cue, index) => {
                    const isCurrent = currentTime >= cue.startTime && currentTime <= cue.endTime;
                    return (
                      <div
                        key={cue.id}
                        ref={isCurrent ? activeCueRef : null}
                        className={`p-3 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                          isCurrent
                            ? "bg-[#D4AF37]/15 border-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.2)]"
                            : "bg-[#09090B]/90 border-white/10 hover:border-white/20"
                        }`}
                      >
                        {/* Left: Cue ID & Seek Button */}
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="w-6 h-6 rounded-full bg-[#18181B] border border-white/10 flex items-center justify-center text-[10px] font-bold text-[#A1A1AA]">
                            {index + 1}
                          </span>
                          
                          {onSeek && (
                            <button
                              onClick={() => onSeek(cue.startTime)}
                              className="p-1.5 rounded-lg bg-[#27272A] hover:bg-[#D4AF37] hover:text-black text-[#E4E4E7] transition-all cursor-pointer"
                              title="คลิกเพื่อฟังท่อนนี้"
                            >
                              <Play className="w-3 h-3" />
                            </button>
                          )}

                          {/* Time Stamp Inputs */}
                          <div className="flex items-center gap-1.5 text-[11px]">
                            <div className="flex items-center gap-1 bg-[#141417] px-2 py-1 rounded border border-white/10">
                              <span className="text-[#A1A1AA]">IN:</span>
                              <input
                                type="number"
                                min="0"
                                step="0.1"
                                value={cue.startTime}
                                onChange={e => {
                                  const v = parseFloat(e.target.value);
                                  handleEditCue(cue.id, "startTime", Number.isFinite(v) ? Math.max(0, v) : 0);
                                }}
                                className="w-16 bg-transparent text-white font-mono text-[11px] focus:outline-hidden"
                              />
                            </div>
                            <span className="text-[#A1A1AA]">➔</span>
                            <div className="flex items-center gap-1 bg-[#141417] px-2 py-1 rounded border border-white/10">
                              <span className="text-[#A1A1AA]">OUT:</span>
                              <input
                                type="number"
                                min="0"
                                step="0.1"
                                value={cue.endTime}
                                onChange={e => {
                                  const v = parseFloat(e.target.value);
                                  handleEditCue(cue.id, "endTime", Number.isFinite(v) ? Math.max(0, v) : 0);
                                }}
                                className="w-16 bg-transparent text-white font-mono text-[11px] focus:outline-hidden"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Center: Editable Text (supports multi-line cues) */}
                        <div className="flex-1">
                          <textarea
                            rows={Math.min(3, Math.max(1, (cue.text || "").split("\n").length))}
                            value={cue.text}
                            onChange={e => handleEditCue(cue.id, "text", e.target.value)}
                            className="w-full bg-[#18181B] border border-white/10 rounded-lg px-3 py-1.5 text-white font-sans text-xs focus:border-[#D4AF37] focus:outline-hidden resize-y leading-snug"
                          />
                        </div>

                        {/* Right: Delete Action */}
                        <div className="flex items-center justify-end gap-1 shrink-0">
                          <button
                            onClick={() => handleDeleteCue(cue.id)}
                            className="p-1.5 rounded-lg text-[#71717A] hover:text-red-400 hover:bg-red-500/10 transition-all cursor-pointer"
                            title="ลบท่อนนี้"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 2: SRT CODE VIEWER */}
            {activeTab === "srt" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-[#A1A1AA]">
                  <span>SubRip (.SRT) Format — รองรับ Facebook, CapCut, Premiere, DaVinci</span>
                  <button
                    onClick={() => handleCopy(currentSrt, "srt-tab")}
                    className="px-3 py-1 rounded bg-[#09090B] border border-white/10 hover:border-[#D4AF37] text-white flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === "srt-tab" ? <Check className="w-3 h-3 text-[#10B981]" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === "srt-tab" ? "Copied!" : "Copy Code"}</span>
                  </button>
                </div>
                <pre className="p-4 rounded-xl bg-[#09090B] border border-white/10 text-[#10B981] font-mono text-xs max-h-[360px] overflow-y-auto whitespace-pre-wrap select-all">
                  {currentSrt}
                </pre>
              </div>
            )}

            {/* TAB 3: SBV CODE VIEWER */}
            {activeTab === "sbv" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-[#A1A1AA]">
                  <span>YouTube SubViewer (.SBV) Format — รองรับ YouTube Creator Studio 100%</span>
                  <button
                    onClick={() => handleCopy(currentSbv, "sbv-tab")}
                    className="px-3 py-1 rounded bg-[#09090B] border border-white/10 hover:border-[#D4AF37] text-white flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === "sbv-tab" ? <Check className="w-3 h-3 text-[#10B981]" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === "sbv-tab" ? "Copied!" : "Copy Code"}</span>
                  </button>
                </div>
                <pre className="p-4 rounded-xl bg-[#09090B] border border-white/10 text-[#F87171] font-mono text-xs max-h-[360px] overflow-y-auto whitespace-pre-wrap select-all">
                  {currentSbv}
                </pre>
              </div>
            )}

            {/* TAB 4: VTT CODE VIEWER */}
            {activeTab === "vtt" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-[#A1A1AA]">
                  <span>WebVTT (.VTT) Format — สำหรับ HTML5 Video & Web Player</span>
                  <button
                    onClick={() => handleCopy(currentVtt, "vtt-tab")}
                    className="px-3 py-1 rounded bg-[#09090B] border border-white/10 hover:border-[#D4AF37] text-white flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === "vtt-tab" ? <Check className="w-3 h-3 text-[#10B981]" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === "vtt-tab" ? "Copied!" : "Copy Code"}</span>
                  </button>
                </div>
                <pre className="p-4 rounded-xl bg-[#09090B] border border-white/10 text-[#60A5FA] font-mono text-xs max-h-[360px] overflow-y-auto whitespace-pre-wrap select-all">
                  {currentVtt}
                </pre>
              </div>
            )}

            {/* TAB 5: LRC CODE VIEWER */}
            {activeTab === "lrc" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-[#A1A1AA]">
                  <span>LRC Karaoke Format — สำหรับแอปฟังเพลงและคาราโอเกะ</span>
                  <button
                    onClick={() => handleCopy(currentLrc, "lrc-tab")}
                    className="px-3 py-1 rounded bg-[#09090B] border border-white/10 hover:border-[#D4AF37] text-white flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === "lrc-tab" ? <Check className="w-3 h-3 text-[#10B981]" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === "lrc-tab" ? "Copied!" : "Copy Code"}</span>
                  </button>
                </div>
                <pre className="p-4 rounded-xl bg-[#09090B] border border-white/10 text-[#F5D77F] font-mono text-xs max-h-[360px] overflow-y-auto whitespace-pre-wrap select-all">
                  {currentLrc}
                </pre>
              </div>
            )}

            {/* TAB 6: YOUTUBE DESCRIPTION TIMESTAMPS */}
            {activeTab === "youtube" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-[#A1A1AA]">
                  <span>YouTube Video Description (คัดลอกใส่คำอธิบายใต้วิดีโอ YouTube ได้ทันที เป็น Chapter และเนื้อร้องคลิกได้)</span>
                  <button
                    onClick={() => handleCopy(currentYt, "yt-tab")}
                    className="px-3 py-1 rounded bg-[#09090B] border border-white/10 hover:border-[#D4AF37] text-white flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === "yt-tab" ? <Check className="w-3 h-3 text-[#10B981]" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === "yt-tab" ? "Copied!" : "Copy Text"}</span>
                  </button>
                </div>
                <pre className="p-4 rounded-xl bg-[#09090B] border border-white/10 text-[#E4E4E7] font-mono text-xs max-h-[360px] overflow-y-auto whitespace-pre-wrap select-all">
                  {currentYt}
                </pre>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Empty State */
        <div className="rounded-2xl border border-dashed border-[#D4AF37]/30 bg-[#141417]/50 p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 flex items-center justify-center mx-auto text-[#D4AF37]">
            <FileText className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-mono font-bold text-white uppercase tracking-wider">
              AI Lyric & Subtitle Studio Ready
            </h3>
            <p className="text-xs text-[#A1A1AA] max-w-lg mx-auto">
              อัปโหลดไฟล์เพลงเพื่อถอดคำร้องจริงด้วย Whisper / Gemini AI, วางเนื้อเพลงเพื่อซิงค์เวลาอัตโนมัติ, หรือเพิ่มไฟล์ <strong className="text-[#F5D77F]">.TXT / .SRT / .SBV / .VTT / .LRC</strong> เพื่อแปลงและแก้ไข
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {onAudioUploadRequested && !audioBuffer && (
              <button
                type="button"
                onClick={onAudioUploadRequested}
                className="py-2.5 px-4 rounded-xl bg-[#27272A] hover:bg-[#3F3F46] border border-white/10 text-white font-mono text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#79AD91]" />
                <span>อัปโหลดไฟล์เสียงก่อน</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => subtitleFileInputRef.current?.click()}
              className="py-2.5 px-4 rounded-xl bg-[#27272A] hover:bg-[#3F3F46] border border-white/10 text-white font-mono text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#A995DE]" />
              <span>เพิ่มไฟล์ .TXT / .SRT / .SBV</span>
            </button>
            <button
              onClick={handleGenerateSubtitles}
              disabled={isLoading}
              className="py-2.5 px-6 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA820A] text-black font-mono text-xs font-black uppercase cursor-pointer hover:scale-105 transition-all shadow-lg"
            >
              {isLoading ? "AI PROCESSING..." : "✨ START 1-CLICK TRANSCRIBE"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
