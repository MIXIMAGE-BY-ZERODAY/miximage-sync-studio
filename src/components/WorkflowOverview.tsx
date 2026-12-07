/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { 
  Upload, 
  Cpu, 
  BarChart3, 
  Activity, 
  Sparkles, 
  Sliders, 
  Repeat, 
  Layers, 
  Download,
  Image as ImageIcon,
  FileText
} from "lucide-react";

interface WorkflowOverviewProps {
  currentStep?: number;
}

export const WorkflowOverview: React.FC<WorkflowOverviewProps> = ({ currentStep = 1 }) => {
  const steps = [
    { num: 1, title: "Upload Audio File", desc: "WAV, MP3, FLAC, M4A", icon: Upload },
    { num: 2, title: "Decode & Prepare", desc: "PCM AudioBuffer", icon: Cpu },
    { num: 3, title: "DSP Feature Extraction", desc: "30+ Audio Metrics", icon: BarChart3 },
    { num: 4, title: "FFT Spectrum Analysis", desc: "4096-pt Real-Time", icon: Activity },
    { num: 5, title: "AI Multi-Engine Intelligence", desc: "Deep Audio Understanding (Bedrock / Multi-LLM)", icon: Sparkles, highlight: true },
    { num: 6, title: "4-Stem Separation & Pan", desc: "Vocals, Drums, Bass, FX", icon: Layers, highlight: true },
    { num: 7, title: "Auto DSP Configuration", desc: "Set Optimal Parameters", icon: Sliders },
    { num: 8, title: "Preview & A/B Compare", desc: "Dry vs Wet Real-Time", icon: Repeat },
    { num: 9, title: "Offline Master Rendering", desc: "High Quality Processing", icon: Layers },
    { num: 10, title: "Export Lossless FLAC / WAV", desc: "16-bit / 44.1kHz / TPDF Dither", icon: Download },
    { num: 11, title: "Mix Image Art & Audiogram", desc: "AI Cover & Video Canvas", icon: ImageIcon, highlight: true },
    { num: 12, title: "AI Subtitle & Lyrics Studio", desc: "AI Multi-Model Transcribe .SRT/.SBV", icon: FileText, highlight: true },
  ];

  return (
    <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#141417]/80 backdrop-blur-xl p-4 space-y-3 shadow-xl">
      <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-2.5">
        <span className="font-mono text-[10px] font-extrabold tracking-widest text-white uppercase flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#F5D77F]"></span>
          1. WORKFLOW OVERVIEW
        </span>
        <span className="text-[9px] font-mono text-[#D4AF37] font-bold">12 STEPS</span>
      </div>

      <div className="space-y-1.5 font-mono text-[10px]">
        {steps.map((step) => {
          const Icon = step.icon;
          const isActive = step.num === currentStep;

          return (
            <div
              key={step.num}
              className={`flex items-center gap-2.5 p-2 rounded-xl transition-all ${
                isActive
                  ? "bg-[#09090B] border border-[#D4AF37] text-[#F5D77F] shadow-[0_0_15px_rgba(212,175,55,0.25)]"
                  : step.highlight
                  ? "bg-[#18181B]/80 border border-[#D4AF37]/35 text-white hover:border-[#D4AF37]/60"
                  : "bg-[#09090B]/60 border border-white/5 text-[#A1A1AA] hover:border-white/20"
              }`}
            >
              <div
                className={`w-4.5 h-4.5 rounded-lg flex items-center justify-center font-extrabold text-[9px] shrink-0 ${
                  isActive || step.highlight
                    ? "bg-[#D4AF37] text-black font-black"
                    : "bg-[#27272A] text-[#A1A1AA]"
                }`}
              >
                {step.num}
              </div>

              <Icon className={`w-3.5 h-3.5 shrink-0 ${step.highlight || isActive ? "text-[#F5D77F]" : "text-[#71717A]"}`} />

              <div className="flex flex-col min-w-0 flex-1">
                <span className={`font-sans text-[10px] font-bold truncate leading-tight ${step.highlight || isActive ? "text-[#F5D77F]" : "text-white"}`}>
                  {step.title}
                </span>
                <span className="text-[8px] text-[#A1A1AA] truncate">{step.desc}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
