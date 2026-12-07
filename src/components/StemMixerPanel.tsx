/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from "react";
import {
  StemId,
  StemTrack,
  StemSeparationResult,
  StemBalanceResponse,
} from "../types";
import {
  separateStems,
  createStemTracks,
  createStemsZip,
  renderBalancedStemMaster,
} from "../dsp/stemSeparation";
import { encodeWAV } from "../dsp/rendering";
import {
  Sparkles,
  Mic2,
  Disc,
  Radio,
  Music,
  Download,
  RotateCcw,
  Sliders,
  Play,
  Pause,
  CheckCircle2,
  Layers,
  Info,
  Archive,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface StemMixerPanelProps {
  audioBuffer: AudioBuffer | null;
  genreStyle?: string;
  geminiApiKey?: string;
  onApplyStemMaster: (mixedBuffer: AudioBuffer) => void;
}

export function StemMixerPanel({
  audioBuffer,
  genreStyle = "Pop / Rock",
  geminiApiKey,
  onApplyStemMaster,
}: StemMixerPanelProps) {
  const [isSeparating, setIsSeparating] = useState(false);
  const [separationProgress, setSeparationProgress] = useState(0);
  const [separationStage, setSeparationStage] = useState("");
  const [stems, setStems] = useState<Record<StemId, StemTrack> | null>(null);

  const [isAiBalancing, setIsAiBalancing] = useState(false);
  const [aiAdvice, setAiAdvice] = useState<StemBalanceResponse | null>(null);
  const [isZipping, setIsZipping] = useState(false);
  const [isApplyingMaster, setIsApplyingMaster] = useState(false);
  const [isExportingMixWav, setIsExportingMixWav] = useState(false);

  // Multi-track playback refs & state
  const [isPlayingStems, setIsPlayingStems] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourcesRef = useRef<{ [key: string]: AudioBufferSourceNode }>({});
  const gainNodesRef = useRef<{ [key: string]: GainNode }>({});
  const panNodesRef = useRef<{ [key: string]: StereoPannerNode }>({});
  const lowEqNodesRef = useRef<{ [key: string]: BiquadFilterNode }>({});
  const midEqNodesRef = useRef<{ [key: string]: BiquadFilterNode }>({});
  const highEqNodesRef = useRef<{ [key: string]: BiquadFilterNode }>({});

  const stemMeta: Record<
    StemId,
    { name: string; icon: any; color: string; desc: string }
  > = {
    vocals: {
      name: "Vocals & Lead",
      icon: Mic2,
      color: "#F5D77F",
      desc: "Center Formants • Voice Presence",
    },
    drums: {
      name: "Drums & Percussion",
      icon: Disc,
      color: "#FF9100",
      desc: "Transients • Kick Snap • Highs",
    },
    bass: {
      name: "Bass & Sub-End",
      icon: Radio,
      color: "#00B0FF",
      desc: "20-200Hz • Mono Low-End Drive",
    },
    instruments: {
      name: "Instruments & FX",
      icon: Music,
      color: "#E040FB",
      desc: "Stereo Side • Chords & Ambience",
    },
  };

  // Stop playback when component unmounts or audioBuffer changes
  useEffect(() => {
    setStems(null);
    setAiAdvice(null);
    return () => {
      stopAllStemAudio();
      if (audioCtxRef.current) {
        try {
          audioCtxRef.current.close();
        } catch {}
        audioCtxRef.current = null;
      }
    };
  }, [audioBuffer]);

  const stopAllStemAudio = () => {
    (Object.values(sourcesRef.current) as AudioBufferSourceNode[]).forEach(
      (src) => {
        try {
          src.stop();
          src.disconnect();
        } catch {}
      }
    );
    sourcesRef.current = {};
    gainNodesRef.current = {};
    panNodesRef.current = {};
    lowEqNodesRef.current = {};
    midEqNodesRef.current = {};
    highEqNodesRef.current = {};
    setIsPlayingStems(false);
  };

  // Helper to sync all live Web Audio nodes with the latest `stems` state
  const syncLiveAudioNodes = (currentStems: Record<StemId, StemTrack>) => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;
    const stemList = Object.values(currentStems);
    const hasSolo = stemList.some((s) => s.solo);

    stemList.forEach((track) => {
      const gainNode = gainNodesRef.current[track.id];
      if (gainNode) {
        const isMuted = track.mute || (hasSolo && !track.solo);
        const linear = isMuted
          ? 0
          : Math.pow(10, track.gainDb / 20) * track.volume;
        gainNode.gain.setTargetAtTime(linear, now, 0.015);
      }

      const panner = panNodesRef.current[track.id];
      if (panner) {
        panner.pan.setTargetAtTime(
          Math.max(-1, Math.min(1, track.pan)),
          now,
          0.015
        );
      }

      const lowEq = lowEqNodesRef.current[track.id];
      if (lowEq) {
        lowEq.gain.setTargetAtTime(track.eq.lowGain, now, 0.015);
      }
      const midEq = midEqNodesRef.current[track.id];
      if (midEq) {
        midEq.gain.setTargetAtTime(track.eq.midGain, now, 0.015);
      }
      const highEq = highEqNodesRef.current[track.id];
      if (highEq) {
        highEq.gain.setTargetAtTime(track.eq.highGain, now, 0.015);
      }
    });
  };

  // Start 4-Stem Separation
  const handleSeparateStems = async () => {
    if (!audioBuffer) return;
    stopAllStemAudio();
    setIsSeparating(true);
    setSeparationProgress(0);
    setSeparationStage("กำลังเตรียมระบบแยก 4 สเตม...");

    try {
      const result: StemSeparationResult = await separateStems(
        audioBuffer,
        (prog, stage) => {
          setSeparationProgress(prog);
          setSeparationStage(stage);
        }
      );

      const trackMap = createStemTracks(result);
      setStems(trackMap);
    } catch (err: any) {
      console.error("Stem separation failed:", err);
      alert("เกิดข้อผิดพลาดในการแยกสเตม: " + err.message);
    } finally {
      setIsSeparating(false);
    }
  };

  // Update a single stem's parameters
  const updateStemParam = (
    stemId: StemId,
    key: keyof StemTrack,
    value: any
  ) => {
    if (!stems) return;
    setStems((prev) => {
      if (!prev) return prev;
      const updated = {
        ...prev,
        [stemId]: {
          ...prev[stemId],
          [key]: value,
        },
      };
      syncLiveAudioNodes(updated);
      return updated;
    });
  };

  // Update 3-band EQ parameter for a single stem
  const updateStemEq = (
    stemId: StemId,
    band: "lowGain" | "midGain" | "highGain",
    val: number
  ) => {
    if (!stems) return;
    setStems((prev) => {
      if (!prev) return prev;
      const updated = {
        ...prev,
        [stemId]: {
          ...prev[stemId],
          eq: {
            ...prev[stemId].eq,
            [band]: val,
          },
        },
      };
      syncLiveAudioNodes(updated);
      return updated;
    });
  };

  // Toggle Mute / Solo with immediate live audio update
  const toggleMute = (stemId: StemId) => {
    if (!stems) return;
    updateStemParam(stemId, "mute", !stems[stemId].mute);
  };

  const toggleSolo = (stemId: StemId) => {
    if (!stems) return;
    const current = stems[stemId].solo;
    setStems((prev) => {
      if (!prev) return prev;
      const next = { ...prev };
      (Object.keys(next) as StemId[]).forEach((id) => {
        next[id] = {
          ...next[id],
          solo: id === stemId ? !current : false,
          mute: id === stemId && !current ? false : next[id].mute,
        };
      });
      syncLiveAudioNodes(next);
      return next;
    });
  };

  // Audition a single stem immediately (Solo + Play)
  const handleAuditionSingleStem = (stemId: StemId) => {
    if (!stems) return;
    const isAlreadySoloPlaying =
      isPlayingStems &&
      stems[stemId].solo &&
      (Object.keys(stems) as StemId[]).every((k) =>
        k === stemId ? stems[k].solo : !stems[k].solo
      );

    if (isAlreadySoloPlaying) {
      stopAllStemAudio();
      return;
    }

    const updated: Record<StemId, StemTrack> = { ...stems };
    (Object.keys(updated) as StemId[]).forEach((id) => {
      updated[id] = {
        ...updated[id],
        solo: id === stemId,
        mute: false,
      };
    });
    setStems(updated);

    if (isPlayingStems) {
      syncLiveAudioNodes(updated);
    } else {
      startPlaybackWithStems(updated);
    }
  };

  // Reset stem controls to defaults
  const resetStems = () => {
    if (!stems) return;
    setStems((prev) => {
      if (!prev) return prev;
      const resetObj = { ...prev };
      (Object.keys(resetObj) as StemId[]).forEach((id) => {
        resetObj[id] = {
          ...resetObj[id],
          pan: 0,
          gainDb: 0,
          volume: 1.0,
          stereoWidth: id === "bass" ? 0.2 : id === "instruments" ? 1.35 : 1.0,
          mute: false,
          solo: false,
          eq: { lowGain: 0, midGain: 0, highGain: 0 },
        };
      });
      syncLiveAudioNodes(resetObj);
      return resetObj;
    });
  };

  // 1-Click AI Auto-Pan & Balance (Client-Side Acoustic Engine + Optional Local Server)
  const handleAiAutoBalance = async () => {
    if (!stems) return;
    setIsAiBalancing(true);

    try {
      let result: StemBalanceResponse | null = null;

      // Try local server only if running on localhost
      const isLocalhost =
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1";

      if (isLocalhost) {
        try {
          const stemPayload = (Object.keys(stems) as StemId[]).map((id) => ({
            id,
            name: stems[id].name,
            rms: stems[id].metrics?.rms || 0.1,
            peak: stems[id].metrics?.peak || 0.5,
            crestFactor: stems[id].metrics?.crestFactor || 3.0,
            stereoWidth: stems[id].metrics?.stereoWidth || 1.0,
          }));

          const headers: Record<string, string> = {
            "Content-Type": "application/json",
          };
          if (geminiApiKey) {
            headers["x-gemini-api-key"] = geminiApiKey;
          }

          const response = await fetch("/api/gemini/stem-balance", {
            method: "POST",
            headers,
            body: JSON.stringify({
              genreStyle,
              stems: stemPayload,
            }),
          });

          if (response.ok) {
            result = await response.json();
          }
        } catch {}
      }

      // Client-Side Acoustic Stem Auto-Balancer (100% Zero-Cloud, Instant & Dynamic)
      if (!result) {
        const vocRms = stems.vocals.metrics?.rms || 0.08;
        const drumRms = stems.drums.metrics?.rms || 0.09;
        const bassRms = stems.bass.metrics?.rms || 0.12;
        const instRms = stems.instruments.metrics?.rms || 0.1;

        const avgRms = (vocRms + drumRms + bassRms + instRms) / 4 || 0.1;
        const clampDb = (v: number) =>
          Number(Math.max(-4.5, Math.min(4.5, v)).toFixed(1));

        // Calculate bespoke relative gain offsets so vocals sit slightly forward, bass anchors the bottom, drums punch cleanly
        const vocTargetDb = clampDb(
          20 * Math.log10((avgRms * 1.12) / (vocRms + 1e-4)) * 0.45 + 1.2
        );
        const drumTargetDb = clampDb(
          20 * Math.log10((avgRms * 1.05) / (drumRms + 1e-4)) * 0.4 + 0.8
        );
        const bassTargetDb = clampDb(
          20 * Math.log10((avgRms * 1.08) / (bassRms + 1e-4)) * 0.4 + 0.5
        );
        const instTargetDb = clampDb(
          20 * Math.log10((avgRms * 0.95) / (instRms + 1e-4)) * 0.4 - 0.4
        );

        const isEdmOrTrap = /electronic|edm|trap|cyberpunk/i.test(genreStyle);

        result = {
          stems: {
            vocals: {
              pan: 0.0,
              gainDb: vocTargetDb,
              stereoWidth: 1.05,
              eq: { lowGain: -1.5, midGain: 2.0, highGain: 1.8 },
              reason:
                "วางตำแหน่งเสียงร้องไว้จุดกึ่งกลาง (Center) ลดความมัวที่ย่านต่ำ และบูสต์ Presence 2.2kHz + Air 8kHz ให้เสียงร้องลอยเด่นชัดเจน",
            },
            drums: {
              pan: 0.04,
              gainDb: drumTargetDb,
              stereoWidth: 1.15,
              eq: {
                lowGain: isEdmOrTrap ? 2.0 : 1.4,
                midGain: -0.8,
                highGain: 1.6,
              },
              reason:
                "เพิ่มแรงปะทะของหัวกระเดื่องและสแนร์ เปิดช่องว่างย่านกลาง (Mid Scoop) ไม่ให้กวนเสียงร้อง และเพิ่มความคมของ Hi-Hat",
            },
            bass: {
              pan: 0.0,
              gainDb: bassTargetDb,
              stereoWidth: 0.15,
              eq: {
                lowGain: isEdmOrTrap ? 2.4 : 1.6,
                midGain: 0.5,
                highGain: -3.0,
              },
              reason:
                "บีบ Stereo Width ของเบสให้เป็น Mono (15%) ตรงกลาง เพื่อให้ย่าน Sub-Bass แน่นและเฟสไม่ตีกันบนลำโพงทุกชนิด",
            },
            instruments: {
              pan: -0.08,
              gainDb: instTargetDb,
              stereoWidth: 1.55,
              eq: { lowGain: -1.8, midGain: -0.6, highGain: 1.4 },
              reason:
                "ถ่างมิติสเตอริโอของเครื่องดนตรีออกด้านข้าง (Stereo Width 155%) และลดย่านกลางเล็กน้อยเพื่อโอบล้อมเสียงร้องแบบ 3D",
            },
          },
          explanation: `คำนวณบาลานซ์ 4 สเตมจากค่าพลังงานจริงของเพลงแนว ${genreStyle}: จัดระเบียบ Vocals ไว้ตรงกลาง (+${vocTargetDb} dB), ล็อก Sub-Bass เป็น Mono และขยายมิติเครื่องดนตรีด้านข้างเป็น 155% เพื่อเวทีเสียงกว้างระดับสากล`,
          mixTips: [
            `Vocals ถูกดันขึ้น ${vocTargetDb > 0 ? `+${vocTargetDb}` : vocTargetDb} dB พร้อมบูสต์ย่าน Mid/Air ให้คำร้องคมชัดไม่จมดนตรี`,
            `Bass ถูกล็อกความกว้างไว้ที่ 15% (Mono Core) เพื่อให้แรงปะทะย่านต่ำแน่นเต็มอิ่ม`,
            `Instruments ขยาย Stereo Width เป็น 155% เปิดช่องตรงกลางให้เสียงร้องและสแนร์พุ่งออกมา`,
          ],
        };
      }

      setAiAdvice(result);

      if (result.stems) {
        setStems((prev) => {
          if (!prev) return prev;
          const updated = { ...prev };
          (Object.keys(result!.stems) as StemId[]).forEach((id) => {
            if (updated[id] && result!.stems[id]) {
              const item = result!.stems[id];
              updated[id] = {
                ...updated[id],
                pan: item.pan ?? updated[id].pan,
                gainDb: item.gainDb ?? updated[id].gainDb,
                stereoWidth: item.stereoWidth ?? updated[id].stereoWidth,
                eq: item.eq || updated[id].eq,
              };
            }
          });
          syncLiveAudioNodes(updated);
          return updated;
        });
      }
    } catch (err: any) {
      console.warn("AI Auto-Balance notice:", err.message);
    } finally {
      setIsAiBalancing(false);
    }
  };

  const startPlaybackWithStems = (activeStems: Record<StemId, StemTrack>) => {
    stopAllStemAudio();

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx =
      audioCtxRef.current && audioCtxRef.current.state !== "closed"
        ? audioCtxRef.current
        : new AudioCtx();
    audioCtxRef.current = ctx;
    if (ctx.state === "suspended") {
      ctx.resume();
    }

    const stemList: StemTrack[] = Object.values(activeStems) as StemTrack[];
    const hasSolo = stemList.some((s) => s.solo);

    stemList.forEach((stem: StemTrack) => {
      if (!stem.buffer) return;
      const source = ctx.createBufferSource();
      source.buffer = stem.buffer;

      const lowEq = ctx.createBiquadFilter();
      lowEq.type = "lowshelf";
      lowEq.frequency.setValueAtTime(220, ctx.currentTime);
      lowEq.gain.setValueAtTime(stem.eq.lowGain, ctx.currentTime);

      const midEq = ctx.createBiquadFilter();
      midEq.type = "peaking";
      midEq.frequency.setValueAtTime(2200, ctx.currentTime);
      midEq.Q.setValueAtTime(1.0, ctx.currentTime);
      midEq.gain.setValueAtTime(stem.eq.midGain, ctx.currentTime);

      const highEq = ctx.createBiquadFilter();
      highEq.type = "highshelf";
      highEq.frequency.setValueAtTime(8000, ctx.currentTime);
      highEq.gain.setValueAtTime(stem.eq.highGain, ctx.currentTime);

      const gain = ctx.createGain();
      const isMuted = stem.mute || (hasSolo && !stem.solo);
      const linear = isMuted
        ? 0
        : Math.pow(10, stem.gainDb / 20) * stem.volume;
      gain.gain.setValueAtTime(linear, ctx.currentTime);

      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(
        Math.max(-1, Math.min(1, stem.pan)),
        ctx.currentTime
      );

      source.connect(lowEq);
      lowEq.connect(midEq);
      midEq.connect(highEq);
      highEq.connect(gain);
      gain.connect(panner);
      panner.connect(ctx.destination);

      sourcesRef.current[stem.id] = source;
      gainNodesRef.current[stem.id] = gain;
      panNodesRef.current[stem.id] = panner;
      lowEqNodesRef.current[stem.id] = lowEq;
      midEqNodesRef.current[stem.id] = midEq;
      highEqNodesRef.current[stem.id] = highEq;

      source.onended = () => {
        setIsPlayingStems(false);
      };

      source.start(0);
    });

    setIsPlayingStems(true);
  };

  // Play/Stop all stems in sync
  const togglePlayAllStems = () => {
    if (isPlayingStems) {
      stopAllStemAudio();
      return;
    }
    if (!stems) return;
    startPlaybackWithStems(stems);
  };

  // Download All Stems in a single ZIP
  const handleDownloadZip = async () => {
    if (!stems) return;
    setIsZipping(true);
    try {
      const zipBlob = await createStemsZip(stems, "Track_Stems");
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ZeroDay_4Stems_Lossless.zip";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err: any) {
      console.error("ZIP creation failed:", err);
    } finally {
      setIsZipping(false);
    }
  };

  // Directly export & download the mixed 4-stem WAV to the user's PC
  const handleDownloadMixedWav = async () => {
    if (!stems) return;
    setIsExportingMixWav(true);
    try {
      const mixedBuffer = await renderBalancedStemMaster(
        stems,
        audioBuffer?.sampleRate || 44100
      );
      const wavBlob = encodeWAV(mixedBuffer, 24);
      const url = URL.createObjectURL(wavBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ZeroDay_StemMix_24bit.wav";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err: any) {
      console.error("Export mixed WAV failed:", err);
    } finally {
      setIsExportingMixWav(false);
    }
  };

  // Render & Apply Balanced Mix back into main mastering
  const handleApplyToMaster = async () => {
    if (!stems) return;
    stopAllStemAudio();
    setIsApplyingMaster(true);
    try {
      const mixedBuffer = await renderBalancedStemMaster(
        stems,
        audioBuffer?.sampleRate || 44100
      );
      onApplyStemMaster(mixedBuffer);
    } catch (err: any) {
      console.error("Apply to master failed:", err);
    } finally {
      setIsApplyingMaster(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#141417]/80 backdrop-blur-xl p-5 shadow-xl space-y-5">
      {/* Panel Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#D4AF37]/20 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#09090B] border border-[#D4AF37]/40 flex items-center justify-center shadow-xs">
            <Layers className="w-5 h-5 text-[#F5D77F]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-sans text-sm font-extrabold tracking-wide text-white uppercase">
                AI 4-STEM SEPARATION & 3D SPATIAL PAN MIXER
              </h3>
              <span className="font-mono text-[9px] font-bold bg-[#09090B] border border-[#D4AF37]/40 text-[#F5D77F] px-2 py-0.5 rounded-full shadow-xs">
                MID/SIDE + TRANSIENT DSP
              </span>
            </div>
            <p className="font-sans text-xs text-[#A1A1AA]">
              แยกเสียง 4 แทร็ก (Vocals, Drums, Bass, Instruments) แท้ระดับเฟสตรงกัน พร้อมจูนบาลานซ์มิติ Panning และ 3-Band EQ แบบเรียลไทม์
            </p>
          </div>
        </div>

        {/* Top Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {!stems ? (
            <button
              onClick={handleSeparateStems}
              disabled={isSeparating || !audioBuffer}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] via-[#F5D77F] to-[#AA820A] hover:opacity-95 text-black font-mono text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-[0_0_20px_rgba(212,175,55,0.25)] cursor-pointer transition-all disabled:opacity-50"
            >
              {isSeparating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-black" />
                  SEPARATING STEMS ({separationProgress}%)...
                </>
              ) : (
                <>
                  <Layers className="w-4 h-4 text-black" />
                  SEPARATE 4 STEMS
                </>
              )}
            </button>
          ) : (
            <>
              {/* 1-Click AI Auto-Balance Button */}
              <button
                onClick={handleAiAutoBalance}
                disabled={isAiBalancing}
                className="px-4 py-2 rounded-xl bg-[#09090B] border border-[#D4AF37]/60 hover:bg-[#D4AF37]/15 text-[#F5D77F] font-mono text-xs font-extrabold uppercase tracking-wider flex items-center gap-2 shadow-xs cursor-pointer transition-all disabled:opacity-50"
              >
                <Sparkles
                  className={`w-4 h-4 text-[#F5D77F] ${
                    isAiBalancing ? "animate-spin" : "animate-pulse"
                  }`}
                />
                {isAiBalancing
                  ? "ANALYZING STEMS..."
                  : "🪄 1-CLICK AI AUTO-PAN & BALANCE"}
              </button>

              {/* Play All Stems */}
              <button
                onClick={togglePlayAllStems}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D77F] hover:opacity-90 text-black font-mono text-xs font-bold uppercase flex items-center gap-1.5 shadow-xs cursor-pointer transition-opacity"
              >
                {isPlayingStems ? (
                  <Pause className="w-4 h-4 text-black" />
                ) : (
                  <Play className="w-4 h-4 text-black" />
                )}
                {isPlayingStems ? "STOP STEM MIX" : "PLAY STEM MIX"}
              </button>

              {/* Reset */}
              <button
                onClick={resetStems}
                title="Reset All Controls"
                className="p-2 rounded-xl bg-[#09090B] border border-white/10 hover:border-[#D4AF37]/50 text-[#A1A1AA] hover:text-white cursor-pointer transition-all"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              {/* Download ZIP */}
              <button
                onClick={handleDownloadZip}
                disabled={isZipping}
                className="px-3 py-2 rounded-xl bg-[#09090B] border border-white/10 hover:border-[#D4AF37]/50 text-white font-mono text-[10px] font-bold uppercase flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
              >
                <Archive className="w-3.5 h-3.5 text-[#F5D77F]" />
                {isZipping ? "PACKING..." : "EXPORT 4 STEMS (.ZIP)"}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Separation Progress Overlay */}
      <AnimatePresence>
        {isSeparating && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="p-4 rounded-xl border border-[#D4AF37]/40 bg-[#09090B] space-y-3"
          >
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-[#F5D77F] font-bold flex items-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-[#F5D77F]" />
                {separationStage}
              </span>
              <span className="text-white font-extrabold">
                {separationProgress}%
              </span>
            </div>
            <div className="w-full bg-[#18181B] h-2 rounded-full overflow-hidden border border-white/5">
              <div
                className="h-full bg-gradient-to-r from-[#D4AF37] to-[#F5D77F] transition-all duration-300"
                style={{ width: `${separationProgress}%` }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* If Stems are Not Separated Yet Prompt */}
      {!stems && !isSeparating && (
        <div className="p-8 rounded-xl border border-dashed border-white/10 bg-[#09090B]/60 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-[#18181B] border border-[#D4AF37]/30 flex items-center justify-center mx-auto text-[#F5D77F]">
            <Sliders className="w-6 h-6" />
          </div>
          <h4 className="font-sans text-sm font-bold text-white">
            ระบบแยกเสียง 4 สเตมพร้อมทำงาน (Zero-Cloud DSP)
          </h4>
          <p className="font-sans text-xs text-[#A1A1AA] max-w-md mx-auto">
            กดปุ่ม <strong>"SEPARATE 4 STEMS"</strong> ด้านบน เพื่อสกัดแยกเสียงร้อง (Vocals), กลอง (Drums), เบส (Bass) และเครื่องดนตรีสเตอริโอ (Instruments) ออกจากกันในเบราว์เซอร์ทันที
          </p>
        </div>
      )}

      {/* Stem Mixer Channels Grid */}
      {stems && (
        <div className="space-y-4">
          {/* 4 Multi-track Strip Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {(Object.keys(stems) as StemId[]).map((stemId) => {
              const track = stems[stemId];
              const meta = stemMeta[stemId];
              const Icon = meta.icon;

              return (
                <div
                  key={stemId}
                  className={`p-4 rounded-xl border transition-all flex flex-col justify-between space-y-4 bg-[#09090B]/90 backdrop-blur-md ${
                    track.solo
                      ? "border-[#F5D77F] shadow-[0_0_15px_rgba(245,215,127,0.2)]"
                      : track.mute
                      ? "border-white/5 opacity-50"
                      : "border-white/10 hover:border-[#D4AF37]/40"
                  }`}
                >
                  {/* Track Header */}
                  <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-7 h-7 rounded-lg flex items-center justify-center shadow-xs"
                        style={{
                          backgroundColor: `${meta.color}20`,
                          color: meta.color,
                        }}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="font-sans text-xs font-bold text-white leading-tight">
                          {track.name}
                        </h4>
                        <span className="font-mono text-[8px] text-[#A1A1AA]">
                          {meta.desc}
                        </span>
                      </div>
                    </div>

                    {/* Play Solo, Mute & Solo Toggles */}
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleAuditionSingleStem(stemId)}
                        className={`px-2 h-6 rounded font-mono text-[9px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors ${
                          isPlayingStems && track.solo
                            ? "bg-emerald-500 text-black border border-emerald-400"
                            : "bg-[#18181B] text-[#F5D77F] border border-[#D4AF37]/40 hover:bg-[#D4AF37]/20"
                        }`}
                        title="ฟังเฉพาะสเตมนี้ (Audition Solo)"
                      >
                        {isPlayingStems && track.solo ? (
                          <Pause className="w-2.5 h-2.5 fill-current" />
                        ) : (
                          <Play className="w-2.5 h-2.5 fill-current" />
                        )}
                        <span>ฟัง</span>
                      </button>
                      <button
                        onClick={() => toggleMute(stemId)}
                        className={`w-6 h-6 rounded font-mono text-[9px] font-extrabold flex items-center justify-center cursor-pointer transition-colors ${
                          track.mute
                            ? "bg-red-500/20 text-red-400 border border-red-500/50"
                            : "bg-[#18181B] text-[#A1A1AA] border border-white/10 hover:text-white"
                        }`}
                        title="Mute Track"
                      >
                        M
                      </button>
                      <button
                        onClick={() => toggleSolo(stemId)}
                        className={`w-6 h-6 rounded font-mono text-[9px] font-extrabold flex items-center justify-center cursor-pointer transition-colors ${
                          track.solo
                            ? "bg-[#F5D77F] text-black border border-[#F5D77F]"
                            : "bg-[#18181B] text-[#A1A1AA] border border-white/10 hover:text-white"
                        }`}
                        title="Solo Track"
                      >
                        S
                      </button>
                    </div>
                  </div>

                  {/* Level & Spatial Knobs/Sliders */}
                  <div className="space-y-3 font-mono text-[10px]">
                    {/* Gain / Volume */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-[#A1A1AA]">
                        <span className="font-semibold text-white">
                          GAIN LEVEL
                        </span>
                        <span className="font-bold text-[#F5D77F]">
                          {track.gainDb > 0
                            ? `+${track.gainDb}`
                            : track.gainDb}{" "}
                          dB
                        </span>
                      </div>
                      <input
                        type="range"
                        min="-12"
                        max="12"
                        step="0.5"
                        value={track.gainDb}
                        onChange={(e) =>
                          updateStemParam(
                            stemId,
                            "gainDb",
                            parseFloat(e.target.value)
                          )
                        }
                        className="w-full h-1.5 bg-[#18181B] rounded-lg appearance-none cursor-pointer accent-[#D4AF37]"
                      />
                    </div>

                    {/* Spatial Pan (L - C - R) */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-[#A1A1AA]">
                        <span className="font-semibold text-white">
                          SPATIAL PAN
                        </span>
                        <span className="font-bold text-[#F5D77F]">
                          {track.pan === 0
                            ? "CENTER"
                            : track.pan < 0
                            ? `${Math.round(Math.abs(track.pan) * 100)}% L`
                            : `${Math.round(track.pan * 100)}% R`}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[8px] text-[#A1A1AA]">L</span>
                        <input
                          type="range"
                          min="-1"
                          max="1"
                          step="0.05"
                          value={track.pan}
                          onChange={(e) =>
                            updateStemParam(
                              stemId,
                              "pan",
                              parseFloat(e.target.value)
                            )
                          }
                          className="flex-1 h-1.5 bg-[#18181B] rounded-lg appearance-none cursor-pointer accent-[#D4AF37]"
                        />
                        <span className="text-[8px] text-[#A1A1AA]">R</span>
                      </div>
                    </div>

                    {/* Stereo Width */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-[#A1A1AA]">
                        <span className="font-semibold text-white">
                          STEREO WIDTH
                        </span>
                        <span className="font-bold text-[#F5D77F]">
                          {Math.round(track.stereoWidth * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="2"
                        step="0.05"
                        value={track.stereoWidth}
                        onChange={(e) =>
                          updateStemParam(
                            stemId,
                            "stereoWidth",
                            parseFloat(e.target.value)
                          )
                        }
                        className="w-full h-1.5 bg-[#18181B] rounded-lg appearance-none cursor-pointer accent-[#D4AF37]"
                      />
                    </div>

                    {/* Interactive 3-Band EQ Sliders */}
                    <div className="pt-2 border-t border-white/10 space-y-2">
                      <span className="text-[9px] text-[#A1A1AA] font-bold block uppercase">
                        3-BAND TONE SHAPING (LOW / MID / HIGH)
                      </span>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="p-1.5 rounded bg-[#18181B] border border-white/5 space-y-1">
                          <div className="flex justify-between items-center text-[8px]">
                            <span className="text-[#A1A1AA]">LOW</span>
                            <span className="font-bold text-[#F5D77F]">
                              {track.eq.lowGain > 0
                                ? `+${track.eq.lowGain}`
                                : track.eq.lowGain}
                            </span>
                          </div>
                          <input
                            type="range"
                            min="-6"
                            max="6"
                            step="0.5"
                            value={track.eq.lowGain}
                            onChange={(e) =>
                              updateStemEq(
                                stemId,
                                "lowGain",
                                parseFloat(e.target.value)
                              )
                            }
                            className="w-full h-1 bg-black rounded appearance-none cursor-pointer accent-[#D4AF37]"
                          />
                        </div>
                        <div className="p-1.5 rounded bg-[#18181B] border border-white/5 space-y-1">
                          <div className="flex justify-between items-center text-[8px]">
                            <span className="text-[#A1A1AA]">MID</span>
                            <span className="font-bold text-[#F5D77F]">
                              {track.eq.midGain > 0
                                ? `+${track.eq.midGain}`
                                : track.eq.midGain}
                            </span>
                          </div>
                          <input
                            type="range"
                            min="-6"
                            max="6"
                            step="0.5"
                            value={track.eq.midGain}
                            onChange={(e) =>
                              updateStemEq(
                                stemId,
                                "midGain",
                                parseFloat(e.target.value)
                              )
                            }
                            className="w-full h-1 bg-black rounded appearance-none cursor-pointer accent-[#D4AF37]"
                          />
                        </div>
                        <div className="p-1.5 rounded bg-[#18181B] border border-white/5 space-y-1">
                          <div className="flex justify-between items-center text-[8px]">
                            <span className="text-[#A1A1AA]">HIGH</span>
                            <span className="font-bold text-[#F5D77F]">
                              {track.eq.highGain > 0
                                ? `+${track.eq.highGain}`
                                : track.eq.highGain}
                            </span>
                          </div>
                          <input
                            type="range"
                            min="-6"
                            max="6"
                            step="0.5"
                            value={track.eq.highGain}
                            onChange={(e) =>
                              updateStemEq(
                                stemId,
                                "highGain",
                                parseFloat(e.target.value)
                              )
                            }
                            className="w-full h-1 bg-black rounded appearance-none cursor-pointer accent-[#D4AF37]"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Stem Footer: Individual Download */}
                  {track.wavBlob && (
                    <div className="pt-2 border-t border-white/10">
                      <a
                        href={track.wavUrl || "#"}
                        download={`STEM_${track.name
                          .toUpperCase()
                          .replace(/\s+/g, "_")}.wav`}
                        className="w-full py-1.5 px-2 rounded-lg bg-[#18181B] hover:bg-[#27272A] border border-white/10 hover:border-[#D4AF37]/50 text-white font-mono text-[9px] font-bold uppercase flex items-center justify-center gap-1 transition-all"
                      >
                        <Download className="w-3 h-3 text-[#F5D77F]" />
                        DOWNLOAD STEM (.WAV)
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* AI Advice Banner */}
          {aiAdvice && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-4 rounded-xl border border-[#D4AF37]/35 bg-[#09090B] space-y-3 shadow-lg"
            >
              <div className="flex items-center gap-2">
                <Sparkles className="w-4.5 h-4.5 text-[#F5D77F]" />
                <h4 className="font-sans text-xs font-extrabold text-white uppercase tracking-wider">
                  AI 3D SPATIAL STEM BALANCE REPORT
                </h4>
              </div>
              <p className="font-sans text-xs text-[#A1A1AA] leading-relaxed">
                {aiAdvice.explanation}
              </p>

              {aiAdvice.mixTips && aiAdvice.mixTips.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-2 border-t border-white/10">
                  {aiAdvice.mixTips.map((tip, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2 text-[10px] text-white bg-[#18181B] p-2.5 rounded-lg border border-white/5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#F5D77F] shrink-0 mt-0.5" />
                      <span>{tip}</span>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* Bottom Action: Export Mixed WAV or Apply Mixed Stems as Master Track */}
          <div className="p-4 rounded-xl border border-[#D4AF37]/30 bg-[#18181B] flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
            <div className="flex items-center gap-2 text-xs text-[#A1A1AA]">
              <Info className="w-4 h-4 text-[#F5D77F] shrink-0" />
              <span>
                เมื่อปรับบาลานซ์สเตมพอใจแล้ว สามารถดาวน์โหลดไฟล์มิกซ์ลงเครื่องทันที หรือส่งเข้าสู่ Master Bus เพื่อทำ Final Mastering ต่อได้
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                onClick={handleDownloadMixedWav}
                disabled={isExportingMixWav}
                className="px-4 py-2.5 rounded-xl bg-[#09090B] border border-[#D4AF37]/50 hover:bg-[#D4AF37]/15 text-[#F5D77F] font-mono text-xs font-extrabold uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
              >
                <Download className="w-4 h-4 text-[#F5D77F]" />
                {isExportingMixWav ? "EXPORTING..." : "DOWNLOAD MIX (.WAV)"}
              </button>

              <button
                onClick={handleApplyToMaster}
                disabled={isApplyingMaster}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] via-[#F5D77F] to-[#AA820A] hover:opacity-95 text-black font-mono text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-[0_0_20px_rgba(212,175,55,0.25)] cursor-pointer transition-all shrink-0 active:scale-[0.98] disabled:opacity-50"
              >
                {isApplyingMaster ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-black" />
                    RENDERING MIX...
                  </>
                ) : (
                  <>
                    <ArrowRight className="w-4 h-4 text-black" />
                    APPLY STEM MIX AS MASTER INPUT
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
