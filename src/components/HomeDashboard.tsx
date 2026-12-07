/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { 
  Sparkles, 
  ArrowRight, 
  Sliders, 
  Video, 
  FileText, 
  Upload, 
  Image as ImageIcon, 
  Languages, 
  Film, 
  Share2, 
  Cloud, 
  CheckCircle2, 
  Zap, 
  ChevronRight,
  Music,
  BarChart3,
  Download
} from "lucide-react";
import { StudioTab } from "./HeaderNav";
import { ClayIcon } from "./ClayIcon";

interface HomeDashboardProps {
  onNavigate: (tab: StudioTab) => void;
  onNewSessionClick: () => void;
  onLoadDemoTrack: (title: string) => void;
  onOpenSunoImporter?: () => void;
  onOpenBlueprint?: () => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  onNavigate,
  onNewSessionClick,
  onLoadDemoTrack,
  onOpenSunoImporter,
  onOpenBlueprint,
}) => {
  const [analyticsFilter, setAnalyticsFilter] = useState<"overview" | "audio" | "visuals" | "lyrics">("overview");

  const recentProjects = [
    {
      id: "p1",
      title: "Twilight (Fly High)",
      studio: "Mastering",
      type: "mastering",
      duration: "03:28",
      timeAgo: "2 hours ago",
      status: "Mastered",
      statusColor: "text-emerald-700 bg-emerald-50 border-emerald-200",
      iconBg: "bg-sky-100 text-sky-600 border-sky-200",
      targetTab: "mastering" as StudioTab,
    },
    {
      id: "p2",
      title: "Neon Dreams",
      studio: "Media Studio",
      type: "video",
      duration: "Video • 4K",
      timeAgo: "1 day ago",
      status: "Video Ready",
      statusColor: "text-purple-700 bg-purple-50 border-purple-200",
      iconBg: "bg-purple-100 text-purple-600 border-purple-200",
      targetTab: "art" as StudioTab,
    },
    {
      id: "p3",
      title: "Last Goodbye",
      studio: "Lyrics Studio",
      type: "subtitles",
      duration: "5 Lang • SRT",
      timeAgo: "2 days ago",
      status: "Subtitles Ready",
      statusColor: "text-teal-700 bg-teal-50 border-teal-200",
      iconBg: "bg-teal-100 text-teal-600 border-teal-200",
      targetTab: "subtitles" as StudioTab,
    },
    {
      id: "p4",
      title: "Midnight Rain",
      studio: "Mastering",
      type: "mastering",
      duration: "04:01",
      timeAgo: "3 days ago",
      status: "Processing",
      statusColor: "text-sky-700 bg-sky-50 border-sky-200",
      iconBg: "bg-sky-100 text-sky-600 border-sky-200",
      targetTab: "mastering" as StudioTab,
    },
    {
      id: "p5",
      title: "Sunrise Horizon",
      studio: "Media Studio",
      type: "art",
      duration: "Cover Art • 3000px",
      timeAgo: "5 days ago",
      status: "Draft",
      statusColor: "text-slate-600 bg-slate-100 border-slate-200",
      iconBg: "bg-slate-100 text-slate-600 border-slate-200",
      targetTab: "art" as StudioTab,
    },
  ];

  const chartBars = [28, 35, 31, 45, 42, 54, 49, 63, 59, 72, 68, 84, 79, 95];

  return (
    <div className="space-y-6 pb-8">
      
      {/* 1. HERO BANNER: 3D Plasticine / Claymorphism Studio Portal */}
      <section className="relative overflow-hidden rounded-3xl border border-[#DED3C3] bg-gradient-to-br from-[#FFFDF8] via-[#FFF9EF] to-[#FAF5EC] p-6 sm:p-8 lg:p-10 shadow-md clay-card">
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          
          {/* Left Column: Headline & Single Primary CTA */}
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFF5EA] border border-[#FBD0A6] text-[#C96B32] font-mono text-[11px] font-bold tracking-wider uppercase shadow-2xs">
              <ClayIcon name="sparkles" size={14} tone="orange" />
              <span>WELCOME TO ZERODAY STUDIO</span>
            </div>

            <h1 className="font-sans font-black text-3xl sm:text-4xl lg:text-5xl tracking-tight leading-[1.1] text-slate-900">
              ONE PLATFORM.<br />
              <span className="text-[#F28C35]">INFINITE CREATIVE</span><br />
              POSSIBILITIES.
            </h1>

            <p className="font-sans text-slate-600 text-sm sm:text-base max-w-xl leading-relaxed">
              Mastering. Visuals. Lyrics. Powered by Autonomous Neural AI & Commercial DSP Architecture. Built for modern sound engineers and global creators.
            </p>

            {/* 1 Primary CTA + 2 Subtle Secondary Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onNewSessionClick}
                className="px-6 py-3.5 rounded-2xl bg-[#F28C35] hover:bg-[#C96B32] text-white font-sans font-bold text-sm shadow-md flex items-center gap-2 cursor-pointer transition-all active:scale-[0.98]"
              >
                <span>Create New Project</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate("mastering")}
                className="px-5 py-3 rounded-2xl bg-white hover:bg-[#FFF9EF] border border-[#DED3C3] text-slate-800 hover:text-slate-900 font-sans font-semibold text-sm flex items-center gap-2.5 cursor-pointer transition-all shadow-xs"
              >
                <ClayIcon name="mastering" size={18} />
                <span>Open Mastering Desk</span>
              </button>

              {onOpenSunoImporter && (
                <button
                  type="button"
                  onClick={onOpenSunoImporter}
                  className="px-5 py-3 rounded-2xl bg-white hover:bg-[#FFF9EF] border border-[#DED3C3] text-slate-800 hover:text-slate-900 font-sans font-semibold text-sm flex items-center gap-2.5 cursor-pointer transition-all shadow-xs"
                >
                  <ClayIcon name="download" size={18} tone="lavender" />
                  <span>Suno AI Pipeline</span>
                </button>
              )}
            </div>
          </div>

          {/* Right Column: 3 Studio Quick Cards */}
          <div className="lg:col-span-5 space-y-3">
            <div
              onClick={() => onNavigate("mastering")}
              className="p-4 rounded-2xl bg-white hover:bg-[#FFF9EF] border border-[#DED3C3] hover:border-[#FBD0A6] shadow-xs flex items-center justify-between gap-4 cursor-pointer transition-all group clay-card-hover"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-[#FFF5EA] border border-[#FBD0A6] flex items-center justify-center shrink-0 shadow-2xs">
                  <ClayIcon name="mastering" size={26} />
                </div>
                <div>
                  <h3 className="font-sans font-extrabold text-sm text-slate-900 group-hover:text-[#F28C35] transition-colors">
                    MASTERING STUDIO
                  </h3>
                  <p className="text-xs text-slate-500">
                    AI-Powered Neural DSP & LUFS Metering
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#F28C35] group-hover:translate-x-0.5 transition-all" />
            </div>

            <div
              onClick={() => onNavigate("art")}
              className="p-4 rounded-2xl bg-white hover:bg-[#FFF9EF] border border-[#DED3C3] hover:border-[#DDD3F5] shadow-xs flex items-center justify-between gap-4 cursor-pointer transition-all group clay-card-hover"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-[#F7F4FD] border border-[#DDD3F5] flex items-center justify-center shrink-0 shadow-2xs">
                  <ClayIcon name="video" size={26} tone="lavender" />
                </div>
                <div>
                  <h3 className="font-sans font-extrabold text-sm text-slate-900 group-hover:text-[#8A73CC] transition-colors">
                    MEDIA STUDIO
                  </h3>
                  <p className="text-xs text-slate-500">
                    Cover Art & 4K Audio Visualizer
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#8A73CC] group-hover:translate-x-0.5 transition-all" />
            </div>

            <div
              onClick={() => onNavigate("subtitles")}
              className="p-4 rounded-2xl bg-white hover:bg-[#FFF9EF] border border-[#DED3C3] hover:border-[#C6E1D2] shadow-xs flex items-center justify-between gap-4 cursor-pointer transition-all group clay-card-hover"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-[#F2F8F4] border border-[#C6E1D2] flex items-center justify-center shrink-0 shadow-2xs">
                  <ClayIcon name="lyrics" size={26} tone="sage" />
                </div>
                <div>
                  <h3 className="font-sans font-extrabold text-sm text-slate-900 group-hover:text-[#5E9478] transition-colors">
                    LYRICS STUDIO
                  </h3>
                  <p className="text-xs text-slate-500">
                    Global Subtitles & Time-Lang Sync
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#5E9478] group-hover:translate-x-0.5 transition-all" />
            </div>
          </div>

        </div>
      </section>

      {/* 2. PLATFORM METRICS BAR */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white border border-[#DED3C3] shadow-xs clay-card flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#FFF5EA] border border-[#FBD0A6] flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
            <ClayIcon name="analytics" size={24} tone="orange" />
          </div>
          <div>
            <div className="font-sans font-black text-2xl sm:text-3xl text-slate-900 tracking-tight">12.4M+</div>
            <div className="font-mono text-xs font-bold text-slate-700 uppercase tracking-wider mt-0.5">AUDIO FILES PROCESSED</div>
            <div className="text-xs text-slate-500 mt-0.5">Across Pro & Team Plans</div>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-[#DED3C3] shadow-xs clay-card flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#F7F4FD] border border-[#DDD3F5] flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
            <ClayIcon name="dsp" size={24} tone="lavender" />
          </div>
          <div>
            <div className="font-sans font-black text-2xl sm:text-3xl text-slate-900 tracking-tight">3.2×</div>
            <div className="font-mono text-xs font-bold text-slate-700 uppercase tracking-wider mt-0.5">AVERAGE CREATIVE UPLIFT</div>
            <div className="text-xs text-slate-500 mt-0.5">Smarter ideas, stronger results</div>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-[#DED3C3] shadow-xs clay-card flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#F2F8F4] border border-[#C6E1D2] flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
            <ClayIcon name="sparkles" size={24} tone="sage" />
          </div>
          <div>
            <div className="font-sans font-black text-2xl sm:text-3xl text-slate-900 tracking-tight">68%</div>
            <div className="font-mono text-xs font-bold text-slate-700 uppercase tracking-wider mt-0.5">FASTER RELEASE TIME</div>
            <div className="text-xs text-slate-500 mt-0.5">From draft to master</div>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-[#DED3C3] shadow-xs clay-card flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#F0F8F3] border border-[#BCE2CA] flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
            <ClayIcon name="success" size={24} tone="mint" />
          </div>
          <div>
            <div className="font-sans font-black text-2xl sm:text-3xl text-slate-900 tracking-tight">99.9%</div>
            <div className="font-mono text-xs font-bold text-slate-700 uppercase tracking-wider mt-0.5">PLATFORM UPTIME</div>
            <div className="text-xs text-slate-500 mt-0.5">Always on, always mastering</div>
          </div>
        </div>
      </section>

      {/* 3. CHOOSE YOUR CREATIVE WORKFLOW (3 Studio Color-Coded Cards) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
              Choose Your Creative Workflow
            </h2>
            <p className="text-xs text-slate-500">
              Pick a specialized studio or run an end-to-end multi-format production pipeline.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("mastering")}
            className="text-xs font-bold text-[#F28C35] hover:text-[#C96B32] flex items-center gap-1 cursor-pointer"
          >
            <span>Explore all studios</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          
          {/* Card 1: AI Mastering (Warm Orange Accent) */}
          <div 
            onClick={() => onNavigate("mastering")}
            className="group cursor-pointer rounded-2xl bg-white border border-[#DED3C3] hover:border-[#FBD0A6] p-6 shadow-xs hover:shadow-md transition-all flex flex-col justify-between clay-card-hover"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-xl bg-[#FFF5EA] border border-[#FBD0A6] flex items-center justify-center shrink-0 shadow-2xs">
                  <ClayIcon name="mastering" size={28} />
                </div>
                <div className="w-8 h-8 rounded-full bg-[#FAF5EC] group-hover:bg-[#F28C35] flex items-center justify-center text-slate-500 group-hover:text-white transition-all shadow-2xs">
                  <ArrowRight className="w-4 h-4" />
                </div>
              </div>

              <h3 className="text-base font-extrabold text-slate-900 group-hover:text-[#F28C35] transition-colors">
                AI Mastering
              </h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Professional audio mastering powered by ITU-R BS.1770-5, True-Peak Oversampling, Tube RMS & Multi-Platform Loudness targets.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-5">
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#FFF5EA] text-[#C96B32] border border-[#FBD0A6]">Mastering Desk</span>
              <span className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-[#FAF5EC] text-slate-700">Batch Processing</span>
            </div>
          </div>

          {/* Card 2: Media Studio (Lavender Accent) */}
          <div 
            onClick={() => onNavigate("art")}
            className="group cursor-pointer rounded-2xl bg-white border border-[#DED3C3] hover:border-[#DDD3F5] p-6 shadow-xs hover:shadow-md transition-all flex flex-col justify-between clay-card-hover"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-xl bg-[#F7F4FD] border border-[#DDD3F5] flex items-center justify-center shrink-0 shadow-2xs">
                  <ClayIcon name="video" size={28} tone="lavender" />
                </div>
                <div className="w-8 h-8 rounded-full bg-[#FAF5EC] group-hover:bg-[#A995DE] flex items-center justify-center text-slate-500 group-hover:text-white transition-all shadow-2xs">
                  <ArrowRight className="w-4 h-4" />
                </div>
              </div>

              <h3 className="text-base font-extrabold text-slate-900 group-hover:text-[#8A73CC] transition-colors">
                Media Studio
              </h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Create stunning music visuals, album cover art, motion & AI video visualizers, with presets tuned for TikTok, YouTube and more.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-5">
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#F7F4FD] text-[#6F58B0] border border-[#DDD3F5]">Cover Art</span>
              <span className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-[#FAF5EC] text-slate-700">AI Visualizer</span>
              <span className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-[#FAF5EC] text-slate-700">Video Editor</span>
            </div>
          </div>

          {/* Card 3: Lyrics Studio (Sage Green Accent) */}
          <div 
            onClick={() => onNavigate("subtitles")}
            className="group cursor-pointer rounded-2xl bg-white border border-[#DED3C3] hover:border-[#C6E1D2] p-6 shadow-xs hover:shadow-md transition-all flex flex-col justify-between clay-card-hover"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-xl bg-[#F2F8F4] border border-[#C6E1D2] flex items-center justify-center shrink-0 shadow-2xs">
                  <ClayIcon name="lyrics" size={28} tone="sage" />
                </div>
                <div className="w-8 h-8 rounded-full bg-[#FAF5EC] group-hover:bg-[#79AD91] flex items-center justify-center text-slate-500 group-hover:text-white transition-all shadow-2xs">
                  <ArrowRight className="w-4 h-4" />
                </div>
              </div>

              <h3 className="text-base font-extrabold text-slate-900 group-hover:text-[#5E9478] transition-colors">
                Lyrics Studio
              </h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Generate & edit lyrics, translate 100+ language neural translation, syllable sync & subtitle export (SRT / LRC / ASS).
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-5">
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#F2F8F4] text-[#4A7A61] border border-[#C6E1D2]">Lyrics Editor</span>
              <span className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-[#FAF5EC] text-slate-700">Translate & Sync</span>
            </div>
          </div>

        </div>
      </section>

      {/* 4. MAIN HUB: RECENT PROJECTS + CREATIVE ANALYTICS + QUICK ACTIONS */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        {/* Col 1: Recent Projects (4 cols) */}
        <div className="lg:col-span-4 p-5 rounded-2xl bg-white border border-[#DED3C3] shadow-xs clay-card flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-extrabold text-slate-900 text-sm">Recent Projects</h3>
              <button 
                type="button"
                onClick={() => onNavigate("mastering")}
                className="text-xs text-[#F28C35] hover:underline font-semibold cursor-pointer"
              >
                View All →
              </button>
            </div>

            <div className="space-y-2.5">
              {recentProjects.map((p) => {
                const iconName = 
                  p.type === "video" ? "video" :
                  p.type === "subtitles" ? "lyrics" :
                  p.type === "art" ? "coverart" : "mastering";
                const tone =
                  p.type === "video" || p.type === "art" ? "lavender" :
                  p.type === "subtitles" ? "sage" : "orange";

                return (
                  <div
                    key={p.id}
                    onClick={() => {
                      onLoadDemoTrack(p.title);
                      onNavigate(p.targetTab);
                    }}
                    className="group flex items-center justify-between p-3 rounded-xl bg-[#FAF5EC] hover:bg-[#FFF5EA] border border-[#DED3C3] hover:border-[#FBD0A6] transition-all cursor-pointer shadow-2xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-white border border-[#DED3C3] flex items-center justify-center shrink-0 shadow-2xs">
                        <ClayIcon name={iconName} size={20} tone={tone} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate group-hover:text-[#F28C35] transition-colors">
                          {p.title}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono truncate">
                          {p.studio} • {p.duration} • {p.timeAgo}
                        </div>
                      </div>
                    </div>

                    <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 ${p.statusColor}`}>
                      {p.status}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-[#EAE1D3] mt-4">
            <button
              type="button"
              onClick={onNewSessionClick}
              className="w-full py-2.5 rounded-xl bg-[#FAF5EC] hover:bg-[#FFF9EF] border border-[#DED3C3] text-xs font-bold text-slate-800 hover:text-slate-900 flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs"
            >
              <ClayIcon name="import" size={16} />
              <span>Import Audio File...</span>
            </button>
          </div>
        </div>

        {/* Col 2: Creative Analytics Chart (4 cols) */}
        <div className="lg:col-span-4 p-5 rounded-2xl bg-white border border-[#DED3C3] shadow-xs clay-card flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-extrabold text-slate-900 text-sm">Creative Analytics</h3>
              <span className="text-[11px] font-mono text-slate-700 bg-[#FAF5EC] px-2.5 py-0.5 rounded-md border border-[#DED3C3]">
                Last 30 Days
              </span>
            </div>

            {/* Filter Pills (Recessed Clay Tray) */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F1EADF] border border-[#DED3C3]/80 mb-5 shadow-inner">
              {(["overview", "audio", "visuals", "lyrics"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setAnalyticsFilter(tab)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold capitalize transition-all cursor-pointer ${
                    analyticsFilter === tab
                      ? "bg-white text-[#C96B32] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Bar Chart Visualization */}
            <div className="relative h-40 pt-6 pb-2 px-2 flex items-end justify-between gap-1.5 border-b border-[#DED3C3]">
              <div className="absolute top-1 right-2 px-2.5 py-1 rounded-lg bg-[#FFF5EA] border border-[#FBD0A6] text-[11px] font-mono text-[#C96B32] font-bold shadow-2xs">
                +68% Creative Output
              </div>

              {chartBars.map((height, idx) => (
                <div key={idx} className="flex-1 flex flex-col items-center gap-1 h-full justify-end group">
                  <div
                    style={{ height: `${height}%` }}
                    className={`w-full rounded-t-md transition-all duration-300 ${
                      idx >= chartBars.length - 3
                        ? "bg-[#F28C35] shadow-xs"
                        : "bg-[#FBD0A6] group-hover:bg-[#F8B577]"
                    }`}
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 pt-2 px-1">
              <span>Oct 1</span>
              <span>Oct 14</span>
              <span>Oct 24</span>
              <span>Nov 1</span>
            </div>
          </div>

          {/* Bottom Summary Stats */}
          <div className="grid grid-cols-3 gap-2 pt-4 border-t border-[#EAE1D3] mt-4 text-center">
            <div className="p-2.5 rounded-xl bg-[#FAF5EC] border border-[#DED3C3] shadow-2xs">
              <div className="font-sans font-black text-base text-slate-900">48</div>
              <div className="text-[11px] text-slate-500">Projects Created</div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#FAF5EC] border border-[#DED3C3] shadow-2xs">
              <div className="font-sans font-black text-base text-slate-900">12.6K</div>
              <div className="text-[11px] text-slate-500">Total Minutes</div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F0F8F3] border border-[#BCE2CA] shadow-2xs">
              <div className="font-sans font-black text-base text-[#31704C]">+68%</div>
              <div className="text-[11px] text-[#31704C]">Audience Reach</div>
            </div>
          </div>
        </div>

        {/* Col 3: Quick Actions (4 cols) */}
        <div className="lg:col-span-4 p-5 rounded-2xl bg-white border border-[#DED3C3] shadow-xs clay-card flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-extrabold text-slate-900 text-sm">Quick Actions</h3>
              <span className="text-xs font-mono text-slate-500">Shortcuts</span>
            </div>

            <div className="space-y-2.5">
              
              <button
                type="button"
                onClick={onNewSessionClick}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#FAF5EC] hover:bg-[#FFF5EA] border border-[#DED3C3] hover:border-[#FBD0A6] text-left transition-all group cursor-pointer shadow-2xs"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-white border border-[#DED3C3] flex items-center justify-center shrink-0 shadow-2xs">
                    <ClayIcon name="import" size={20} tone="orange" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 group-hover:text-[#F28C35] transition-colors">
                      Upload Audio File
                    </div>
                    <div className="text-[11px] text-slate-500">Start with a new track</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#F28C35] group-hover:translate-x-0.5 transition-all" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate("art")}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#FAF5EC] hover:bg-[#F7F4FD] border border-[#DED3C3] hover:border-[#DDD3F5] text-left transition-all group cursor-pointer shadow-2xs"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-white border border-[#DED3C3] flex items-center justify-center shrink-0 shadow-2xs">
                    <ClayIcon name="coverart" size={20} tone="lavender" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 group-hover:text-[#8A73CC] transition-colors">
                      Generate Cover Art
                    </div>
                    <div className="text-[11px] text-slate-500">One-click AI cover & templates</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#8A73CC] group-hover:translate-x-0.5 transition-all" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate("subtitles")}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#FAF5EC] hover:bg-[#F2F8F4] border border-[#DED3C3] hover:border-[#C6E1D2] text-left transition-all group cursor-pointer shadow-2xs"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-white border border-[#DED3C3] flex items-center justify-center shrink-0 shadow-2xs">
                    <ClayIcon name="translation" size={20} tone="sage" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 group-hover:text-[#5E9478] transition-colors">
                      Transcribe & Translate Lyrics
                    </div>
                    <div className="text-[11px] text-slate-500">Auto-sync + multilingual</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#5E9478] group-hover:translate-x-0.5 transition-all" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate("art")}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#FAF5EC] hover:bg-[#F7F4FD] border border-[#DED3C3] hover:border-[#DDD3F5] text-left transition-all group cursor-pointer shadow-2xs"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-white border border-[#DED3C3] flex items-center justify-center shrink-0 shadow-2xs">
                    <ClayIcon name="video" size={20} tone="lavender" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 group-hover:text-[#8A73CC] transition-colors">
                      Create Music Video
                    </div>
                    <div className="text-[11px] text-slate-500">Visualizer, lyric video, or motion</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#8A73CC] group-hover:translate-x-0.5 transition-all" />
              </button>

            </div>
          </div>

          <div className="pt-4 border-t border-[#EAE1D3] mt-4">
            <button
              type="button"
              onClick={() => onNavigate("mastering")}
              className="w-full py-2.5 rounded-2xl bg-[#F28C35] hover:bg-[#C96B32] text-xs font-bold text-white flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer"
            >
              <ClayIcon name="export" size={16} />
              <span>Export & Publish Release</span>
            </button>
          </div>
        </div>

      </section>

      {/* 5. ZERODAY CLOUD & DIRECT IMPORTER BANNERS */}
      <section className="space-y-3">
        <div className="rounded-2xl border border-[#DED3C3] bg-white p-5 shadow-xs clay-card flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-13 h-13 rounded-2xl bg-[#F1F8FD] border border-[#C4E3F5] flex items-center justify-center shrink-0 shadow-2xs">
              <ClayIcon name="cloud" size={32} tone="sky" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                ZeroDay Cloud
              </h3>
              <p className="text-xs text-slate-500">
                A unified workspace: sync projects across devices, access from any device, and collaborate seamlessly with your team.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span className="flex items-center gap-1.5 font-medium">
              <ClayIcon name="success" size={16} tone="mint" /> 100 GB Cloud Storage
            </span>
            <span className="flex items-center gap-1.5 font-medium">
              <ClayIcon name="success" size={16} tone="mint" /> Version History
            </span>
            <span className="flex items-center gap-1.5 font-medium">
              <ClayIcon name="success" size={16} tone="mint" /> Secure & Private
            </span>
            <button
              type="button"
              onClick={onOpenBlueprint}
              className="px-4 py-2 rounded-xl bg-[#FFF5EA] hover:bg-[#FEE8D1] border border-[#FBD0A6] text-xs font-bold text-[#C96B32] flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
            >
              <span>Go to Cloud</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {onOpenSunoImporter && (
          <div className="rounded-2xl border border-[#DED3C3] bg-white p-5 shadow-xs clay-card flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-13 h-13 rounded-2xl bg-[#FFF5EA] border border-[#FBD0A6] flex items-center justify-center shrink-0 shadow-2xs">
                <ClayIcon name="download" size={32} tone="orange" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Direct Media Downloader & Importer
                </h3>
                <p className="text-xs text-slate-500">
                  Download from Suno URL or local file (WAV / FLAC / MP3 / M4A) and import with auto-format detection & user mastering confirmation.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenSunoImporter}
              className="px-4 py-2 rounded-xl bg-[#FFF5EA] hover:bg-[#FEE8D1] border border-[#FBD0A6] text-xs font-bold text-[#C96B32] flex items-center gap-1.5 transition-all cursor-pointer shrink-0 shadow-2xs"
            >
              <span>Open Importer</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>

    </div>
  );
};
