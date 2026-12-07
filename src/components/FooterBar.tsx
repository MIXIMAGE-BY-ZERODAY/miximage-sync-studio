/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Sparkles, Award, Zap, ShieldCheck, Monitor } from "lucide-react";
import { ClayIcon } from "./ClayIcon";

interface FooterBarProps {
  onOpenBlueprint?: () => void;
  onOpenSettings?: () => void;
}

export const FooterBar: React.FC<FooterBarProps> = ({
  onOpenBlueprint,
  onOpenSettings,
}) => {
  const pillars = [
    {
      title: "AI POWERED MASTERING",
      sub: "ITU-R BS.1770-5 & True-Peak DSP",
      clayName: "mastering",
      tone: "orange" as const,
      color: "text-[#F28C35] bg-[#FFF5EA] border-[#FBD0A6]",
    },
    {
      title: "STUDIO GRADE LOSSLESS",
      sub: "24-bit / 48kHz High Precision",
      clayName: "audio",
      tone: "terracotta" as const,
      color: "text-[#C96B32] bg-[#FAF5EC] border-[#DED3C3]",
    },
    {
      title: "ZERO-LATENCY DSP",
      sub: "Instant 0ms Web Audio Rendering",
      clayName: "dsp",
      tone: "amber" as const,
      color: "text-[#EFA937] bg-[#FFF9EB] border-[#FCE09B]",
    },
    {
      title: "100% PRIVATE CLIENT-SIDE",
      sub: "Audio processed locally in browser",
      clayName: "success",
      tone: "mint" as const,
      color: "text-[#3D8A5D] bg-[#F0F8F3] border-[#BCE2CA]",
    },
    {
      title: "CROSS-PLATFORM READY",
      sub: "WAV • FLAC • MP4 • SRT • LRC",
      clayName: "video",
      tone: "lavender" as const,
      color: "text-[#8A73CC] bg-[#F7F4FD] border-[#DDD3F5]",
    },
  ];

  return (
    <footer className="border-t border-[#DED3C3] bg-[#FFFCF6] py-7 px-4 lg:px-6 mt-10 text-slate-700">
      <div className="max-w-[1850px] mx-auto space-y-6">
        {/* Quality Pillars Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {pillars.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center gap-3 p-3 rounded-2xl border border-[#DED3C3] bg-[#FAF5EC] hover:bg-white hover:border-[#FBD0A6] transition-all shadow-2xs clay-card-hover"
            >
              <div
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 shadow-2xs ${item.color}`}
              >
                <ClayIcon name={item.clayName} size={20} tone={item.tone} />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-mono text-[10px] font-extrabold text-slate-900 truncate leading-tight uppercase tracking-wider">
                  {item.title}
                </span>
                <span className="font-sans text-[11px] text-slate-500 truncate">
                  {item.sub}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Brand & Links Bar */}
        <div className="pt-5 border-t border-[#EAE1D3] flex flex-col md:flex-row items-center justify-between gap-4 text-xs">
          {/* Left: Brand Logo */}
          <div className="flex items-center gap-3">
            <img
              src="./mix-logo.png"
              alt="MIX ART & AUDIO"
              className="h-9 w-auto object-contain drop-shadow-xs"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-sans font-black text-sm text-slate-900 tracking-tight">
                  MIX ART & AUDIO
                </span>
                <span className="font-mono text-[9px] bg-[#FFF5EA] border border-[#FBD0A6] text-[#C96B32] px-1.5 py-0.5 rounded-md font-bold">
                  ZERO DAY PLATFORM
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Engineered for Creators. Powered by Autonomous AI & Commercial DSP.
              </p>
            </div>
          </div>

          {/* Center Links */}
          <div className="flex items-center gap-6 text-slate-600 font-semibold text-xs">
            <button
              type="button"
              onClick={() => {
                if (onOpenBlueprint) onOpenBlueprint();
                else window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="hover:text-[#F28C35] transition-colors cursor-pointer"
            >
              System Blueprint
            </button>
            <button
              type="button"
              onClick={() => {
                if (onOpenBlueprint) onOpenBlueprint();
              }}
              className="hover:text-[#F28C35] transition-colors cursor-pointer"
            >
              DSP Documentation
            </button>
            <button
              type="button"
              onClick={() => {
                if (onOpenSettings) onOpenSettings();
              }}
              className="hover:text-[#F28C35] transition-colors cursor-pointer"
            >
              AI Engine & API Settings
            </button>
          </div>

          {/* Right Copyright */}
          <div className="text-[11px] text-slate-500 font-mono">
            ZeroDay Studio • Autonomous AI Audio Platform.
          </div>
        </div>
      </div>
    </footer>
  );
};
