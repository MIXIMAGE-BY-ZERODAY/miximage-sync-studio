/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Cpu, Sparkles } from "lucide-react";

export const GeminiEngineChip: React.FC = () => {
  const leftNodes = [
    "Genre Detection",
    "Problem Detection",
    "Spectral Analysis",
    "Dynamic Analysis",
  ];

  const rightNodes = [
    "EQ Recommendation",
    "Compression Strategy",
    "Loudness Targeting",
    "DSP Auto-Configuration",
  ];

  return (
    <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#141417]/80 backdrop-blur-xl p-4 space-y-3 shadow-xl relative overflow-hidden">
      <div className="absolute top-0 right-0 w-32 h-32 bg-[#D4AF37]/5 rounded-full blur-2xl pointer-events-none"></div>

      <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-[#F5D77F]" />
          <span className="font-mono text-[10px] font-extrabold tracking-widest text-white uppercase">
            3. MULTI-MODEL AI ENGINE
          </span>
        </div>
        <span className="text-[9px] font-mono font-bold text-[#F5D77F] bg-[#D4AF37]/10 px-2 py-0.5 rounded-full border border-[#D4AF37]/30">
          BEDROCK / MULTI-LLM
        </span>
      </div>

      {/* Chip Circuit Diagram */}
      <div className="grid grid-cols-3 gap-2 items-center my-2">
        {/* Left Nodes */}
        <div className="space-y-1.5">
          {leftNodes.map((node, i) => (
            <div
              key={i}
              className="bg-[#09090B]/90 border border-white/10 rounded-lg p-1.5 text-[8px] font-mono text-[#D4D4D8] text-center truncate shadow-sm hover:border-[#D4AF37]/40 transition-all"
            >
              {node}
            </div>
          ))}
        </div>

        {/* Central Chip */}
        <div className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-gradient-to-b from-[#2A2312] to-[#09090B] border border-[#D4AF37]/50 shadow-[0_0_20px_rgba(212,175,55,0.2)] text-center relative group">
          <div className="w-8 h-8 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/50 flex items-center justify-center mb-1">
            <Cpu className="w-5 h-5 text-[#F5D77F] animate-pulse" />
          </div>
          <span className="font-mono text-[10px] font-extrabold text-white leading-tight">
            Hybrid AI
          </span>
          <span className="font-mono text-[9px] font-black text-[#F5D77F]">
            Multi-Model
          </span>
        </div>

        {/* Right Nodes */}
        <div className="space-y-1.5">
          {rightNodes.map((node, i) => (
            <div
              key={i}
              className="bg-[#09090B]/90 border border-white/10 rounded-lg p-1.5 text-[8px] font-mono text-[#D4D4D8] text-center truncate shadow-sm hover:border-[#D4AF37]/40 transition-all"
            >
              {node}
            </div>
          ))}
        </div>
      </div>

      {/* Footer Tags */}
      <div className="border-t border-[#D4AF37]/15 pt-2 flex flex-wrap items-center justify-center gap-1 font-mono text-[8px] text-[#A1A1AA] text-center">
        <span>Deep Learning</span>
        <span className="text-[#D4AF37]">•</span>
        <span>Audio Understanding</span>
        <span className="text-[#D4AF37]">•</span>
        <span>Context-Aware</span>
        <span className="text-[#D4AF37]">•</span>
        <span className="text-[#F5D77F] font-bold">Zero Day DSP Core</span>
      </div>
    </div>
  );
};
