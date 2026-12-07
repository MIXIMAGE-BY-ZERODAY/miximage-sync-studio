/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Download,
  Repeat,
  Zap,
  X,
  Volume2,
  ShieldCheck,
  Disc3,
  Sliders,
  ChevronRight,
  ArrowRight,
  Headphones,
  Check,
  Radio
} from "lucide-react";
import { AnalysisResults, MasteringPreset, BitDepth, GeminiMasteringDiagnosis, SampleRate, PlatformId } from "../types";
import { renderMasteredAudio, encodeWAV, encodeFLAC, getLastRenderReport, formatRenderReport } from "../dsp/rendering";
import { computeProducerMasteringPreset } from "../dsp/presets";
import { PLATFORM_TARGETS, PLATFORM_ORDER, getPlatformTarget } from "../dsp/platforms";
import { GoogleGenAI } from "@google/genai";

interface RemasterConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  audioBuffer: AudioBuffer | null;
  analysis: AnalysisResults | null;
  file: File | null;
  geminiApiKey?: string;
  bedrockApiKey?: string;
  aiProvider?: string;
  bedrockModel?: string;
  initialSampleRate?: SampleRate;
  initialPlatform?: PlatformId;
  onPlatformChange?: (platform: PlatformId) => void;
  onMasteringComplete: (
    masteredBuffer: AudioBuffer,
    preset: MasteringPreset,
    wavBlob: Blob,
    wavUrl: string,
    flacBlob?: Blob,
    flacUrl?: string,
    bitDepth?: BitDepth,
    sampleRate?: SampleRate
  ) => void;
}

type ModalStep = "analyzing" | "review_selection" | "rendering" | "completed";

export const RemasterConfirmModal: React.FC<RemasterConfirmModalProps> = ({
  isOpen,
  onClose,
  audioBuffer,
  analysis,
  file,
  geminiApiKey,
  bedrockApiKey,
  aiProvider = "bedrock",
  bedrockModel = "deepseek.v3.2",
  initialSampleRate = 48000,
  initialPlatform,
  onPlatformChange,
  onMasteringComplete,
}) => {
  const [currentStep, setCurrentStep] = useState<ModalStep>("analyzing");
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformId>(
    () => initialPlatform || (localStorage.getItem("zfm_target_platform") as PlatformId) || "youtube"
  );
  const [selectedBitDepth, setSelectedBitDepth] = useState<BitDepth>(24);
  const [selectedSampleRate, setSelectedSampleRate] = useState<SampleRate>(initialSampleRate || 48000);
  const [selectedFormat, setSelectedFormat] = useState<"wav" | "flac">("wav");
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [isRendering, setIsRendering] = useState<boolean>(false);
  const [renderProgress, setRenderProgress] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // AI Generated Mastering Parameters & Diagnosis
  const [aiPreset, setAiPreset] = useState<MasteringPreset | null>(null);
  const [diagnosis, setDiagnosis] = useState<GeminiMasteringDiagnosis | null>(null);

  // Rendered Output
  const [renderedBuffer, setRenderedBuffer] = useState<AudioBuffer | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadFileName, setDownloadFileName] = useState<string>("");

  // Sync external platform changes
  useEffect(() => {
    if (initialPlatform) {
      setSelectedPlatform(initialPlatform);
    }
  }, [initialPlatform]);

  // Start analysis whenever modal opens
  useEffect(() => {
    if (isOpen && audioBuffer && analysis) {
      runGeminiAnalysis();
    }
  }, [isOpen]);

  const calculateLocalAcousticPreset = (res: AnalysisResults, plat: PlatformId = selectedPlatform): { preset: MasteringPreset; diagnosis: GeminiMasteringDiagnosis } => {
    const { preset, diagnosis: diag } = computeProducerMasteringPreset(res, res.style, plat);
    return { preset, diagnosis: diag };
  };

  const applyInstantAcousticAnalysis = (plat: PlatformId = selectedPlatform) => {
    if (!analysis) return;
    const { preset, diagnosis: diag } = calculateLocalAcousticPreset(analysis, plat);
    setAiPreset(preset);
    setDiagnosis(diag);
    if (diag.recommendedBitDepth) {
      setSelectedBitDepth(diag.recommendedBitDepth as BitDepth);
    }
    if (preset.sampleRate) {
      setSelectedSampleRate(preset.sampleRate);
    }
    setIsAnalyzing(false);
    setCurrentStep("review_selection");
  };

  const handlePlatformChange = (plat: PlatformId) => {
    setSelectedPlatform(plat);
    localStorage.setItem("zfm_target_platform", plat);
    onPlatformChange?.(plat);
    const platSpec = getPlatformTarget(plat);
    if (platSpec.recommendedSampleRate) {
      setSelectedSampleRate(platSpec.recommendedSampleRate);
    }
    if (analysis) {
      const { preset, diagnosis: diag } = calculateLocalAcousticPreset(analysis, plat);
      setAiPreset(preset);
      setDiagnosis(diag);
    }
  };

  const runGeminiAnalysis = async () => {
    if (!analysis) return;
    setIsAnalyzing(true);
    setCurrentStep("analyzing");
    setErrorMsg(null);

    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, 25000); // Allow 25 seconds for full Gemini 3.8 Flash model generation

    const activeProvider = aiProvider || localStorage.getItem("active_ai_provider") || "bedrock";
    const activeBedrockKey = bedrockApiKey || localStorage.getItem("bedrock_api_key") || "";
    const activeBedrockModel = bedrockModel || localStorage.getItem("bedrock_model") || "deepseek.v3.2";

    try {
      let data: any = null;

      // 1. Direct AWS Bedrock Mantle Gateway (DeepSeek v3.2 / Qwen 480B / GPT-OSS 120B)
      // Works natively on both CloudFront SPA and localhost due to open CORS (*)
      if (activeProvider === "bedrock" && activeBedrockKey) {
        try {
          const sysPrompt = `You are a Senior Audio Mastering Engineer and DSP Architect. Calculate unrounded, bespoke DSP mastering parameters based on the track metrics. Return ONLY valid raw JSON with fields: inputGain (number), eq { lowCut { frequency }, lowShelf { frequency, gain }, midPeak { frequency, gain, Q }, highShelf { frequency, gain } }, compressor { threshold, ratio, attack, release, knee }, makeupGain (number), limiter { ceiling, threshold }, diagnosis { mixDeficiencies: string[], spectralHighlights: string[], dynamicStrategy: string, correctiveEqRationale: string, lufsTargetExplanation: string, masteringGrade: string, recommendedBitDepth: number, explanation: string }, explanation: string.`;
          
          const usrPrompt = `Analyze: Genre=${analysis.style}, RMS=${analysis.rms > 0 ? (20 * Math.log10(analysis.rms)).toFixed(1) : -18}dBFS, Peak=${analysis.peak > 0 ? (20 * Math.log10(analysis.peak)).toFixed(1) : -1}dBFS, CrestFactor=${analysis.crestFactor}dB, Energy=Bass:${analysis.spectralEnergy?.bass}% Mids:${analysis.spectralEnergy?.mids}% Highs:${analysis.spectralEnergy?.highs}%. Return exact JSON.`;

          const bRes = await fetch("https://bedrock-mantle.us-east-1.api.aws/v1/chat/completions", {
            method: "POST",
            signal: controller.signal,
            headers: {
              "Authorization": `Bearer ${activeBedrockKey}`,
              "OpenAI-Project": "default",
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              model: activeBedrockModel,
              messages: [
                { role: "system", content: sysPrompt },
                { role: "user", content: usrPrompt }
              ],
              temperature: 0.25,
              max_tokens: 1600
            })
          });

          if (bRes.ok) {
            const bJson = await bRes.json();
            const rawContent = bJson?.choices?.[0]?.message?.content;
            if (rawContent) {
              const cleaned = rawContent.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
              const firstBrace = cleaned.indexOf("{");
              const lastBrace = cleaned.lastIndexOf("}");
              if (firstBrace !== -1 && lastBrace !== -1) {
                data = JSON.parse(cleaned.substring(firstBrace, lastBrace + 1));
                if (data && (data.eq || data.compressor)) {
                  if (!data.diagnosis) data.diagnosis = {};
                  data.diagnosis.aiEngine = `AWS Bedrock (${activeBedrockModel})`;
                }
              }
            }
          }
        } catch (bErr) {
          console.warn("Direct Bedrock Mantle attempt failed, falling back:", bErr);
        }
      }

      // 2. Direct Google Gemini 3.8 Flash browser call if geminiApiKey is provided
      const activeGeminiKey = geminiApiKey || localStorage.getItem("gemini_api_key") || "";
      if (!data && (activeProvider === "gemini" || activeGeminiKey)) {
        try {
          if (activeGeminiKey) {
            const ai = new GoogleGenAI({ apiKey: activeGeminiKey });
            const sysPrompt = `You are a Senior Audio Mastering Engineer and DSP Architect. Calculate unrounded, bespoke DSP mastering parameters based on the track metrics. Return ONLY valid raw JSON with fields: inputGain (number), eq { lowCut { frequency }, lowShelf { frequency, gain }, midPeak { frequency, gain, Q }, highShelf { frequency, gain } }, compressor { threshold, ratio, attack, release, knee }, makeupGain (number), limiter { ceiling, threshold }, diagnosis { mixDeficiencies: string[], spectralHighlights: string[], dynamicStrategy: string, correctiveEqRationale: string, lufsTargetExplanation: string, masteringGrade: string, recommendedBitDepth: number, explanation: string }, explanation: string.`;
            const usrPrompt = `Analyze: Genre=${analysis.style}, RMS=${analysis.rms > 0 ? (20 * Math.log10(analysis.rms)).toFixed(1) : -18}dBFS, Peak=${analysis.peak > 0 ? (20 * Math.log10(analysis.peak)).toFixed(1) : -1}dBFS, CrestFactor=${analysis.crestFactor}dB, Energy=Bass:${analysis.spectralEnergy?.bass}% Mids:${analysis.spectralEnergy?.mids}% Highs:${analysis.spectralEnergy?.highs}%. Return exact JSON.`;

            const modelsToTry = [
              "gemini-3.8-flash",
              "gemini-3.5-flash",
              "gemini-3.0-flash",
              "gemini-2.5-flash",
              "gemini-2.5-pro",
            ];

            for (const model of modelsToTry) {
              try {
                const res = await ai.models.generateContent({
                  model,
                  contents: `${sysPrompt}\n\n${usrPrompt}`,
                  config: { responseMimeType: "application/json" },
                });
                const txt = res?.text;
                if (txt) {
                  const cleaned = txt.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
                  const firstBrace = cleaned.indexOf("{");
                  const lastBrace = cleaned.lastIndexOf("}");
                  if (firstBrace !== -1 && lastBrace !== -1) {
                    const parsed = JSON.parse(cleaned.substring(firstBrace, lastBrace + 1));
                    if (parsed && (parsed.eq || parsed.compressor)) {
                      data = parsed;
                      if (!data.diagnosis) data.diagnosis = {};
                      data.diagnosis.aiEngine = `Google Gemini (${model})`;
                      break;
                    }
                  }
                }
              } catch (gErr) {
                console.warn(`Browser Gemini (${model}) failed:`, gErr);
              }
            }
          }
        } catch (geminiDirectErr) {
          console.warn("Direct browser Gemini call error:", geminiDirectErr);
        }
      }

      // 3. Fallback to Local /api/gemini/analyze backend ONLY if running on localhost
      const isLocalhost =
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1";

      if (!data && isLocalhost) {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          "x-ai-provider": activeProvider,
          "x-bedrock-api-key": activeBedrockKey,
          "x-bedrock-model": activeBedrockModel
        };
        if (geminiApiKey) {
          headers["x-gemini-api-key"] = geminiApiKey;
        }

        const response = await fetch("/api/gemini/analyze", {
          method: "POST",
          signal: controller.signal,
          headers,
          body: JSON.stringify({
            style: analysis.style,
            rms: analysis.rms,
            peak: analysis.peak,
            crestFactor: analysis.crestFactor,
            spectralEnergy: analysis.spectralEnergy,
            duration: analysis.duration,
            sampleRate: analysis.sampleRate,
            channels: analysis.channels,
          }),
        });

        if (response.ok) {
          data = await response.json();
        }
      }

      clearTimeout(timer);

      if (!data || (!data.eq && !data.compressor)) {
        applyInstantAcousticAnalysis();
        return;
      }

      const engineName = data.diagnosis?.aiEngine || (activeProvider === "bedrock" ? `Bedrock ${activeBedrockModel}` : "Gemini AI");

      const platSpec = getPlatformTarget(selectedPlatform);

      // Build bespoke MasteringPreset from real AI computation
      const calculatedPreset: MasteringPreset = {
        name: `${engineName} - ${analysis.style} [${platSpec.short}]`,
        style: analysis.style,
        platform: selectedPlatform,
        targetLufs: platSpec.lufs,
        targetTruePeak: platSpec.truePeak,
        description: data.explanation || "การปรับแต่งไดนามิกและย่านความถี่เฉพาะตัวด้วย Multi-Model AI Engine",
        inputGain: typeof data.inputGain === "number" ? data.inputGain : 0,
        eq: {
          lowCut: {
            type: "highpass",
            frequency: data.eq?.lowCut?.frequency || 30,
            Q: 0.707,
            gain: 0,
          },
          lowShelf: {
            type: "lowshelf",
            frequency: data.eq?.lowShelf?.frequency || 80,
            Q: 0.707,
            gain: typeof data.eq?.lowShelf?.gain === "number" ? data.eq.lowShelf.gain : 1.0,
          },
          midPeak: {
            type: "peaking",
            frequency: data.eq?.midPeak?.frequency || 1200,
            Q: data.eq?.midPeak?.Q || 1.0,
            gain: typeof data.eq?.midPeak?.gain === "number" ? data.eq.midPeak.gain : 0.5,
          },
          highShelf: {
            type: "highshelf",
            frequency: data.eq?.highShelf?.frequency || 10000,
            Q: 0.707,
            gain: typeof data.eq?.highShelf?.gain === "number" ? data.eq.highShelf.gain : 1.4,
          },
        },
        compressor: {
          threshold: typeof data.compressor?.threshold === "number" ? data.compressor.threshold : -14,
          knee: data.compressor?.knee || 6,
          ratio: data.compressor?.ratio || 1.8,
          attack: data.compressor?.attack || 0.03,
          release: data.compressor?.release || 0.14,
        },
        limiter: {
          ceiling: data.limiter?.ceiling || -1.0,
          threshold: data.limiter?.threshold || -1.0,
          release: 0.1,
        },
        makeupGain: typeof data.makeupGain === "number" ? data.makeupGain : 1.6,
        diagnosis: data.diagnosis,
      };

      setAiPreset(calculatedPreset);
      if (data.diagnosis) {
        setDiagnosis(data.diagnosis);
        if (data.diagnosis.recommendedBitDepth) {
          setSelectedBitDepth(data.diagnosis.recommendedBitDepth as BitDepth);
        }
      }

      setCurrentStep("review_selection");
    } catch (err: any) {
      clearTimeout(timer);
      console.warn("Gemini analysis fallback to DSP Acoustic Engine:", err.message);
      // Fallback seamlessly to local bespoke acoustic DSP calculations
      applyInstantAcousticAnalysis();
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleConfirmAndRender = async () => {
    if (!audioBuffer || !aiPreset) return;
    setIsRendering(true);
    setCurrentStep("rendering");
    setRenderProgress(10);

    try {
      // 1. Render through Web Audio DSP pipeline using custom AI parameters and target sample rate (44.1 or 48.0 kHz)
      const mastered = await renderMasteredAudio(
        audioBuffer,
        aiPreset,
        (progress) => {
          setRenderProgress(Math.floor(progress * 0.7)); // 0 - 70%
        },
        selectedSampleRate
      );

      setRenderedBuffer(mastered);
      setRenderProgress(75);

      const baseName = file ? file.name.replace(/\.[^/.]+$/, "") : "ZeroDay_Master";
      const rateLabel = selectedSampleRate === 48000 ? "48k" : "44.1k";
      const platLabel = selectedPlatform.toUpperCase();
      let wavBlob: Blob;
      let wavUrl: string;
      let flacBlob: Blob | undefined;
      let flacUrl: string | undefined;
      let finalDownloadUrl = "";
      let finalDownloadName = "";

      if (selectedFormat === "flac") {
        // Encode Lossless FLAC at chosen sample rate
        flacBlob = await encodeFLAC(mastered, (p) => {
          setRenderProgress(75 + Math.floor(p * 0.25));
        });
        flacUrl = URL.createObjectURL(flacBlob);

        // Also generate 24-bit WAV for internal Web Audio playback
        wavBlob = encodeWAV(mastered, 24);
        wavUrl = URL.createObjectURL(wavBlob);

        finalDownloadUrl = flacUrl;
        finalDownloadName = `${baseName}_${platLabel}_Master_${rateLabel}.flac`;
      } else {
        // Encode WAV with specified Bit Depth (16, 24, or 32-bit Float) and exact sample rate
        wavBlob = encodeWAV(mastered, selectedBitDepth, (p) => {
          setRenderProgress(75 + Math.floor(p * 0.25));
        });
        wavUrl = URL.createObjectURL(wavBlob);

        finalDownloadUrl = wavUrl;
        finalDownloadName = `${baseName}_${platLabel}_Master_${selectedBitDepth}bit_${rateLabel}.wav`;
      }

      setDownloadUrl(finalDownloadUrl);
      setDownloadFileName(finalDownloadName);
      setRenderProgress(100);

      // Automatically trigger direct browser download to user's computer
      try {
        const a = document.createElement("a");
        a.href = finalDownloadUrl;
        a.download = finalDownloadName;
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          try {
            document.body.removeChild(a);
          } catch {}
        }, 300);
      } catch {}

      // Notify parent application
      onMasteringComplete(
        mastered,
        aiPreset,
        wavBlob,
        wavUrl,
        flacBlob,
        flacUrl,
        selectedBitDepth,
        selectedSampleRate
      );

      setCurrentStep("completed");
    } catch (err: any) {
      console.error("DSP Rendering error:", err);
      setErrorMsg(`เกิดข้อผิดพลาดในการ Render Audio: ${err.message}`);
      setCurrentStep("review_selection");
    } finally {
      setIsRendering(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl rounded-3xl border border-[#D4AF37]/35 bg-[#121215] shadow-[0_0_60px_rgba(0,0,0,0.9)] overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#18181C]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#D4AF37] to-[#AA820A] flex items-center justify-center shadow-[0_0_15px_rgba(212,175,55,0.4)]">
              <Zap className="w-4 h-4 text-black" />
            </div>
            <div>
              <h3 className="font-mono text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                MULTI-AI REAL-TIME MASTERING
                <span className="font-mono text-[9px] font-bold bg-[#F5D77F]/15 border border-[#D4AF37]/40 text-[#F5D77F] px-2 py-0.5 rounded-full">
                  AI DYNAMIC MIX
                </span>
              </h3>
              <p className="font-sans text-[11px] text-[#A1A1AA]">
                ประมวลผลและคำนวณค่า DSP จริงเฉพาะเพลงของคุณ ไม่ใช้ค่า Preset ล็อคตายตัว
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-[#A1A1AA] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* STEP 1: ANALYZING WITH GEMINI 3.8 */}
          {currentStep === "analyzing" && (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
              <div className="relative">
                <div className="w-20 h-20 rounded-full border-4 border-[#D4AF37]/20 border-t-[#F5D77F] animate-spin" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <Sparkles className="w-8 h-8 text-[#F5D77F] animate-pulse" />
                </div>
              </div>

              <div className="space-y-1">
                <h4 className="font-mono text-base font-extrabold text-white uppercase tracking-widest">
                  MULTI-MODEL AI IS ANALYZING ACOUSTICS...
                </h4>
                <p className="font-sans text-xs text-[#A1A1AA] max-w-md">
                  กำลังตรวจจับคลื่นความถี่ Spectral Energy (Sub-bass, Mids, Air), คำนวณ Crest Factor และประเมินจุดที่ควรปรับปรุงมิกซ์เสียง
                </p>
              </div>

              {analysis && (
                <div className="space-y-4 w-full max-w-sm pt-2">
                  <div className="grid grid-cols-3 gap-2 font-mono text-[10px]">
                    <div className="p-2 rounded-xl bg-[#09090B] border border-white/10">
                      <span className="text-[#A1A1AA] block">STYLE</span>
                      <span className="text-white font-bold">{analysis.style.split("/")[0]}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-[#09090B] border border-white/10">
                      <span className="text-[#A1A1AA] block">RMS LEVEL</span>
                      <span className="text-[#F5D77F] font-bold">{(20 * Math.log10(analysis.rms)).toFixed(1)} dBFS</span>
                    </div>
                    <div className="p-2 rounded-xl bg-[#09090B] border border-white/10">
                      <span className="text-[#A1A1AA] block">CREST FACTOR</span>
                      <span className="text-[#F5D77F] font-bold">{analysis.crestFactor.toFixed(1)} dB</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={applyInstantAcousticAnalysis}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#F5D77F]/10 hover:bg-[#F5D77F]/20 border border-[#D4AF37]/40 text-[#F5D77F] font-mono text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-[0_0_15px_rgba(212,175,55,0.15)]"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    ประมวลผล DSP ทันที (Instant Acoustic Results)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: REVIEW AI ANALYSIS & SELECT BIT DEPTH */}
          {currentStep === "review_selection" && (
            <div className="space-y-5">
              {/* AI Diagnosis Report Card */}
              <div className="p-4 rounded-2xl bg-[#18181C] border border-[#D4AF37]/30 space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#F5D77F]" />
                    <span className="font-mono text-xs font-black text-white uppercase tracking-wider">
                      ผลการวิเคราะห์เจาะลึกจาก MULTI-MODEL AI (BEDROCK/LLM)
                    </span>
                  </div>
                  {diagnosis?.masteringGrade && (
                    <span className="font-mono text-[10px] font-bold bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#F5D77F] px-2.5 py-0.5 rounded-full">
                      {diagnosis.masteringGrade}
                    </span>
                  )}
                </div>

                {/* Explanation text */}
                <p className="font-sans text-xs text-white/90 leading-relaxed">
                  {diagnosis?.explanation || aiPreset?.description || "ระบบได้คำนวณพารามิเตอร์ DSP และส่วนปรับแต่งความถี่เฉพาะสำหรับเพลงนี้เรียบร้อยแล้ว"}
                </p>

                {/* Grid of details: Deficiencies vs Recommendations */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  {/* Mix issues detected */}
                  <div className="p-3 rounded-xl bg-[#09090B] border border-white/5 space-y-1.5">
                    <span className="font-mono text-[9px] font-bold text-rose-400 uppercase flex items-center gap-1">
                      <AlertCircle className="w-3 h-3 text-rose-400" />
                      จุดที่ตรวจพบในมิกซ์ต้นฉบับ
                    </span>
                    <ul className="font-sans text-[11px] text-[#A1A1AA] space-y-1">
                      {diagnosis?.mixDeficiencies?.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="text-rose-400 font-bold">•</span>
                          <span>{item}</span>
                        </li>
                      )) || (
                        <li>• ย่านความถี่ต่ำและไดนามิกต้องการการควบคุมความสม่ำเสมอ</li>
                      )}
                    </ul>
                  </div>

                  {/* AI Corrective Strategy */}
                  <div className="p-3 rounded-xl bg-[#09090B] border border-white/5 space-y-1.5">
                    <span className="font-mono text-[9px] font-bold text-[#F5D77F] uppercase flex items-center gap-1">
                      <Sliders className="w-3 h-3 text-[#F5D77F]" />
                      แนวทางปรับแต่ง DSP ที่คำนวณให้
                    </span>
                    <ul className="font-sans text-[11px] text-[#A1A1AA] space-y-1">
                      <li className="flex items-start gap-1.5">
                        <span className="text-[#F5D77F] font-bold">•</span>
                        <span>
                          <strong>EQ:</strong> HPF {aiPreset?.eq.lowCut.frequency}Hz | Low-shelf {aiPreset?.eq.lowShelf.gain > 0 ? `+${aiPreset.eq.lowShelf.gain}` : aiPreset?.eq.lowShelf.gain}dB | Air {aiPreset?.eq.highShelf.gain > 0 ? `+${aiPreset.eq.highShelf.gain}` : aiPreset?.eq.highShelf.gain}dB
                        </span>
                      </li>
                      <li className="flex items-start gap-1.5">
                        <span className="text-[#F5D77F] font-bold">•</span>
                        <span>
                          <strong>Glue Comp:</strong> Thresh {aiPreset?.compressor.threshold}dB | Ratio {aiPreset?.compressor.ratio}:1 | Attack {Math.round((aiPreset?.compressor.attack || 0.03) * 1000)}ms
                        </span>
                      </li>
                      <li className="flex items-start gap-1.5">
                        <span className="text-[#F5D77F] font-bold">•</span>
                        <span>
                          <strong>True Peak:</strong> Ceiling {aiPreset?.limiter.ceiling} dBTP ป้องกันการคลิปบนสตรีมมิ่ง
                        </span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              {/* TARGET STREAMING PLATFORM SELECTION */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-[#F5D77F]" />
                    เลือกแพลตฟอร์มหลักปลายทาง (FB • TIKTOK • YOUTUBE • SPOTIFY)
                  </span>
                  <span className="font-mono text-[10px] text-[#A1A1AA]">
                    ITU-R BS.1770-5 • EBU 3342 LRA • 8x dBTP
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                  {PLATFORM_ORDER.map((id) => {
                    const p = PLATFORM_TARGETS[id];
                    const isSelected = selectedPlatform === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handlePlatformChange(id)}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer relative flex flex-col justify-between ${
                          isSelected
                            ? "bg-[#D4AF37]/15 border-[#D4AF37] shadow-[0_0_12px_rgba(212,175,55,0.25)]"
                            : p.isMajorPlatform
                              ? "bg-[#09090B] border-[#D4AF37]/30 hover:border-[#D4AF37]/60"
                              : "bg-[#09090B] border-white/10 hover:border-white/20"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className={`font-mono text-[10px] font-black flex items-center gap-1 ${isSelected ? "text-[#F5D77F]" : "text-white"}`}>
                            <span>{p.icon}</span>
                            <span>{p.short}</span>
                          </span>
                          {isSelected ? (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#F5D77F]" />
                          ) : p.isMajorPlatform ? (
                            <span className="text-[7px] font-mono font-bold text-[#F5D77F] bg-[#D4AF37]/15 px-1 rounded">
                              HOT
                            </span>
                          ) : null}
                        </div>
                        <div className="font-mono text-[9px] text-[#A1A1AA]">
                          {p.lufs} LUFS
                        </div>
                        <div className="font-mono text-[8px] text-zinc-500">
                          {p.truePeak} dBTP • {p.recommendedSampleRate === 48000 ? "48k" : "44.1k"}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="text-[11px] text-[#A1A1AA] flex items-center gap-1.5 px-1">
                  <span className="font-mono text-[#F5D77F] font-bold">
                    [{PLATFORM_TARGETS[selectedPlatform]?.icon} {PLATFORM_TARGETS[selectedPlatform]?.short}]
                  </span>
                  <span>{PLATFORM_TARGETS[selectedPlatform]?.note}</span>
                </div>
              </div>

              {/* Sample Rate Selection (44.1 kHz vs 48.0 kHz) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
                    <Radio className="w-4 h-4 text-[#F5D77F]" />
                    เลือกความถี่สุ่มตัวอย่าง (SELECT SAMPLE RATE)
                  </span>
                  <span className="font-mono text-[10px] text-[#A1A1AA]">
                    Sinc Anti-Aliased Resampling
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* 44.1 kHz */}
                  <button
                    type="button"
                    onClick={() => setSelectedSampleRate(44100)}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer relative flex flex-col justify-between space-y-1.5 ${
                      selectedSampleRate === 44100
                        ? "bg-[#D4AF37]/15 border-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.2)]"
                        : "bg-[#09090B] border-white/10 hover:border-white/20"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-black text-white">44.1 kHz (44,100 Hz)</span>
                      {selectedSampleRate === 44100 && (
                        <div className="w-4 h-4 rounded-full bg-[#D4AF37] text-black flex items-center justify-center">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      )}
                    </div>
                    <div>
                      <span className="font-mono text-[9px] text-[#F5D77F] font-bold block">STREAMING & SUNO NATIVE</span>
                      <p className="font-sans text-[10px] text-[#A1A1AA] mt-0.5 leading-tight">
                        มาตรฐาน Red Book CD, Spotify, Suno AI Output, ประหยัดขนาดไฟล์
                      </p>
                    </div>
                  </button>

                  {/* 48.0 kHz */}
                  <button
                    type="button"
                    onClick={() => setSelectedSampleRate(48000)}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer relative flex flex-col justify-between space-y-1.5 ${
                      selectedSampleRate === 48000
                        ? "bg-[#D4AF37]/15 border-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.2)]"
                        : "bg-[#09090B] border-white/10 hover:border-white/20"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-black text-white">48.0 kHz (48,000 Hz)</span>
                      <span className="font-mono text-[8px] font-black bg-[#F5D77F] text-black px-1.5 py-0.2 rounded font-mono">
                        HD VIDEO
                      </span>
                    </div>
                    <div>
                      <span className="font-mono text-[9px] text-[#F5D77F] font-bold block">BROADCAST & VIDEO MASTER</span>
                      <p className="font-sans text-[10px] text-[#A1A1AA] mt-0.5 leading-tight">
                        มาตรฐานสตูดิโอ YouTube, TikTok, Reels, Premiere Pro, DaVinci Resolve
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Bit Depth & Export Format Selection */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
                    <Disc3 className="w-4 h-4 text-[#F5D77F]" />
                    เลือกความละเอียดไฟล์เสียง (SELECT BIT DEPTH)
                  </span>
                  <span className="font-mono text-[10px] text-[#A1A1AA]">
                    มาตรฐานสตูดิโอระดับสากล
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* 16-bit WAV */}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBitDepth(16);
                      setSelectedFormat("wav");
                    }}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer relative flex flex-col justify-between space-y-2 ${
                      selectedBitDepth === 16 && selectedFormat === "wav"
                        ? "bg-[#D4AF37]/15 border-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.2)]"
                        : "bg-[#09090B] border-white/10 hover:border-white/20"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-black text-white">16-BIT WAV</span>
                      {selectedBitDepth === 16 && selectedFormat === "wav" && (
                        <div className="w-4 h-4 rounded-full bg-[#D4AF37] text-black flex items-center justify-center">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      )}
                    </div>
                    <div>
                      <span className="font-mono text-[9px] text-[#F5D77F] font-bold block">CD & STREAMING STANDARD</span>
                      <p className="font-sans text-[10px] text-[#A1A1AA] mt-0.5 leading-tight">
                        เหมาะสำหรับ Spotify, Apple Music, TikTok, Reels และ YouTube
                      </p>
                    </div>
                  </button>

                  {/* 24-bit WAV (Recommended) */}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBitDepth(24);
                      setSelectedFormat("wav");
                    }}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer relative flex flex-col justify-between space-y-2 ${
                      selectedBitDepth === 24 && selectedFormat === "wav"
                        ? "bg-[#D4AF37]/15 border-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.2)]"
                        : "bg-[#09090B] border-white/10 hover:border-white/20"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-black text-white">24-BIT WAV</span>
                      <span className="font-mono text-[8px] font-black bg-[#F5D77F] text-black px-1.5 py-0.2 rounded font-mono">
                        PRO
                      </span>
                    </div>
                    <div>
                      <span className="font-mono text-[9px] text-[#F5D77F] font-bold block">STUDIO MASTER LOSSLESS</span>
                      <p className="font-sans text-[10px] text-[#A1A1AA] mt-0.5 leading-tight">
                        ไดนามิกกว้าง 144dB เหมาะสำหรับ Hi-Res Audio, Apple Digital Masters, ตัดต่อวิดีโอ
                      </p>
                    </div>
                  </button>

                  {/* 32-bit Float WAV */}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBitDepth(32);
                      setSelectedFormat("wav");
                    }}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer relative flex flex-col justify-between space-y-2 ${
                      selectedBitDepth === 32 && selectedFormat === "wav"
                        ? "bg-[#D4AF37]/15 border-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.2)]"
                        : "bg-[#09090B] border-white/10 hover:border-white/20"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-black text-white">32-BIT FLOAT</span>
                      {selectedBitDepth === 32 && selectedFormat === "wav" && (
                        <div className="w-4 h-4 rounded-full bg-[#D4AF37] text-black flex items-center justify-center">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      )}
                    </div>
                    <div>
                      <span className="font-mono text-[9px] text-[#F5D77F] font-bold block">ULTIMATE HEADROOM</span>
                      <p className="font-sans text-[10px] text-[#A1A1AA] mt-0.5 leading-tight">
                        Floating-Point Headroom ไร้ขีดจำกัด ไม่เกิด Digital Clipping 100% สำหรับมืออาชีพ
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleConfirmAndRender}
                  disabled={isRendering}
                  className="flex-1 py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F5D77F] to-[#AA820A] hover:opacity-95 text-black font-mono font-black text-xs uppercase tracking-widest shadow-[0_0_25px_rgba(212,175,55,0.35)] flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98]"
                >
                  <Zap className="w-4 h-4 text-black fill-black" />
                  กดยืนยันและเริ่มประมวลผล DSP RENDERING ({selectedSampleRate === 48000 ? "48kHz" : "44.1kHz"} / {selectedBitDepth}-BIT {selectedFormat.toUpperCase()})
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: RENDERING IN PROGRESS */}
          {currentStep === "rendering" && (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-[#09090B] border border-[#D4AF37]/50 flex items-center justify-center shadow-[0_0_25px_rgba(212,175,55,0.2)]">
                <Zap className="w-8 h-8 text-[#F5D77F] animate-bounce" />
              </div>

              <div className="space-y-1">
                <h4 className="font-mono text-sm font-extrabold text-white uppercase tracking-wider">
                  RENDERING MASTERED AUDIO IN OFFLINE AUDIO CONTEXT...
                </h4>
                <p className="font-sans text-xs text-[#A1A1AA]">
                  กำลังประมวลผล 7-Stage DSP Chain และแปลงเป็น {selectedBitDepth}-bit {selectedFormat.toUpperCase()}
                </p>
              </div>

              {/* Progress Bar */}
              <div className="w-full max-w-md bg-[#09090B] rounded-full h-3 p-0.5 border border-white/10 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-[#D4AF37] to-[#F5D77F] h-full rounded-full transition-all duration-300 shadow-sm"
                  style={{ width: `${renderProgress}%` }}
                />
              </div>
              <span className="font-mono text-xs font-bold text-[#F5D77F]">{renderProgress}%</span>
            </div>
          )}

          {/* STEP 4: COMPLETED MASTER */}
          {currentStep === "completed" && (
            <div className="space-y-5">
              <div className="p-4 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/40 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#D4AF37] to-[#AA820A] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5 text-black" />
                </div>
                <div>
                  <h4 className="font-mono text-xs font-black text-white uppercase tracking-wider">
                    REMASTERING COMPLETED WITH MULTI-MODEL AI!
                  </h4>
                  <p className="font-sans text-[11px] text-[#F5D77F]">
                    ประมวลผลเสร็จสมบูรณ์ในระดับ {selectedBitDepth}-bit {selectedFormat.toUpperCase()} พร้อมใช้งานทั้งสำหรับสตรีมมิ่งและดาวน์โหลด
                  </p>
                </div>
              </div>

              {/* Summary Stats */}
              {(() => {
                const rep = getLastRenderReport();
                return (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[10px]">
                      <div className="p-2.5 rounded-xl bg-[#09090B] border border-white/10">
                        <span className="text-[#A1A1AA] block">TARGET FORMAT</span>
                        <span className="text-white font-bold">{selectedBitDepth}-Bit {selectedFormat.toUpperCase()}</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[#09090B] border border-white/10">
                        <span className="text-[#A1A1AA] block">8x TRUE PEAK</span>
                        <span className="text-[#F5D77F] font-bold">
                          {rep ? `${rep.outputTruePeak.toFixed(2)} dBTP` : `${aiPreset?.limiter.ceiling || -1.0} dBTP`}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[#09090B] border border-white/10">
                        <span className="text-[#A1A1AA] block">BS.1770-5 LOUDNESS</span>
                        <span className="text-[#F5D77F] font-bold">
                          {rep ? `${rep.outputLufs.toFixed(1)} LUFS` : `${aiPreset?.targetLufs ?? -14.0} LUFS`}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[#09090B] border border-white/10">
                        <span className="text-[#A1A1AA] block">EBU 3342 LRA / P99 GR</span>
                        <span className="text-[#F5D77F] font-bold">
                          {rep?.outputLra !== undefined
                            ? `${rep.outputLra.toFixed(1)} LU • ${(rep.limiterP99GrDb ?? 0).toFixed(1)} dB`
                            : "Compliant"}
                        </span>
                      </div>
                    </div>
                    {rep && (
                      <div className="p-2.5 rounded-xl bg-[#09090B] border border-[#D4AF37]/30 font-mono text-[10px] text-[#F5D77F]">
                        {formatRenderReport(rep)}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Download & Close Buttons */}
              <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                {downloadUrl && (
                  <a
                    href={downloadUrl}
                    download={downloadFileName}
                    className="w-full sm:flex-1 py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F5D77F] to-[#AA820A] hover:opacity-95 text-black font-mono font-black text-xs uppercase tracking-widest shadow-[0_0_20px_rgba(212,175,55,0.3)] flex items-center justify-center gap-2 cursor-pointer transition-all"
                  >
                    <Download className="w-4 h-4 text-black" />
                    DOWNLOAD {selectedBitDepth}-BIT {selectedFormat.toUpperCase()}
                  </a>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto py-3.5 px-6 rounded-2xl bg-[#18181C] border border-white/10 hover:border-white/20 text-white font-mono text-xs font-bold uppercase transition-all cursor-pointer"
                >
                  ฟังเปรียบเทียบ A/B บนแผงควบคุม
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
