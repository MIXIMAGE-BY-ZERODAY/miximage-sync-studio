/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { 
  Plus, 
  Home, 
  Sliders, 
  Layers, 
  Mic, 
  Wrench, 
  Activity, 
  Sparkles, 
  Copy, 
  Download, 
  FolderKanban, 
  Cpu, 
  Cloud, 
  BarChart3, 
  Settings,
  Video,
  FileText,
  Film
} from "lucide-react";
import { StudioTab } from "./HeaderNav";
import { ClayIcon } from "./ClayIcon";

interface LeftSidebarProps {
  activeTab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
  onNewSessionClick: () => void;
  onOpenBlueprint?: () => void;
  onOpenSettings?: () => void;
  activeFeatureItem?: string;
  onSelectFeatureItem?: (itemId: string) => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activeTab,
  onTabChange,
  onNewSessionClick,
  onOpenBlueprint,
  onOpenSettings,
  activeFeatureItem = "mastering",
  onSelectFeatureItem,
}) => {
  // Navigation items when on Home Dashboard
  const homeNavItems = [
    { id: "home", label: "Home", sub: "Dashboard", icon: Home, clayName: "home", action: () => onTabChange("home") },
    { id: "mastering", label: "Mastering", sub: "Audio Enhancement", icon: Sliders, clayName: "mastering", action: () => onTabChange("mastering") },
    { id: "media", label: "Media Studio", sub: "Image & Video", icon: Video, clayName: "video", action: () => onTabChange("art") },
    { id: "lyrics", label: "Lyrics Studio", sub: "Lyrics & Subtitles", icon: FileText, clayName: "lyrics", action: () => onTabChange("subtitles") },
    { id: "stems", label: "Stem Separation", sub: "4-Track Isolation", icon: Layers, clayName: "stems", action: () => onTabChange("stems") },
    { id: "projects", label: "Project", sub: "Your Workspaces", icon: FolderKanban, clayName: "projects", action: () => onTabChange("home") },
    { id: "models", label: "AI Models", sub: "Model & Prompts", icon: Cpu, clayName: "models", action: () => onOpenBlueprint?.() },
    { id: "cloud", label: "Cloud Storage", sub: "Files & Assets", icon: Cloud, clayName: "cloud", action: () => onTabChange("home") },
    { id: "analytics", label: "Analytics", sub: "Insights & Reports", icon: BarChart3, clayName: "analytics", action: () => onTabChange("home") },
    { id: "settings", label: "Settings", sub: "Preferences", icon: Settings, clayName: "settings", action: () => onOpenSettings?.() },
  ];

  // Navigation items when on Mastering Studio Desk
  const masteringNavItems = [
    { id: "mastering", label: "Mastering", sub: "Real-Time DSP", icon: Sliders, clayName: "mastering", action: () => onTabChange("mastering") },
    { id: "vocal", label: "Vocal Processing", sub: "De-Ess & De-Breath", icon: Mic, clayName: "mic", action: () => onSelectFeatureItem?.("vocal") },
    { id: "repair", label: "Audio Repair", sub: "Click & Pop Removal", icon: Wrench, clayName: "repair", action: () => onSelectFeatureItem?.("repair") },
    { id: "analysis", label: "Mix Analysis", sub: "Reference & Competitive", icon: Activity, clayName: "dsp", action: () => onSelectFeatureItem?.("analysis") },
    { id: "reference", label: "Reference Match", sub: "A/B Target Match", icon: Sparkles, clayName: "sparkles", action: () => onSelectFeatureItem?.("reference") },
    { id: "batch", label: "Batch Processing", sub: "Album Mastering", icon: Copy, clayName: "copy", action: () => onSelectFeatureItem?.("batch") },
    { id: "stems", label: "Stem Separation", sub: "4-Track Isolation", icon: Layers, clayName: "stems", action: () => onTabChange("stems") },
    { id: "export", label: "Export & Delivery", sub: "WAV / FLAC / Stems", icon: Download, clayName: "export", action: () => onSelectFeatureItem?.("export") },
  ];

  // Navigation items when on Media Studio Desk
  const mediaNavItems = [
    { id: "media", label: "Media Studio", sub: "Visual Creation", icon: Video, clayName: "video", action: () => onTabChange("art") },
    { id: "visualizer", label: "AI Visualizer", sub: "Audio to Visual", icon: Activity, clayName: "visualizer", action: () => onSelectFeatureItem?.("visualizer") },
    { id: "coverart", label: "Cover Art & Studio", sub: "Album & Release", icon: Cpu, clayName: "coverart", action: () => onSelectFeatureItem?.("coverart") },
    { id: "videoeditor", label: "Video Editor", sub: "Cut & Motion", icon: Film, clayName: "video", action: () => onSelectFeatureItem?.("videoeditor") },
    { id: "templates", label: "Motion Templates", sub: "Graphics & Presets", icon: FolderKanban, clayName: "projects", action: () => onSelectFeatureItem?.("templates") },
    { id: "assets", label: "Global AI Assets", sub: "Images / Videos / Fonts", icon: Sparkles, clayName: "sparkles", action: () => onSelectFeatureItem?.("assets") },
    { id: "export", label: "Export & Publish", sub: "Render & Delivery", icon: Download, clayName: "export", action: () => onSelectFeatureItem?.("export") },
  ];

  // Navigation items when on Lyrics Studio Desk
  const lyricsNavItems = [
    { id: "lyrics", label: "Lyrics Studio", sub: "Lyrics & Subtitles", icon: FileText, clayName: "lyrics", action: () => onTabChange("subtitles") },
    { id: "autolyrics", label: "Auto Lyrics", sub: "AI Transcription", icon: Sparkles, clayName: "sparkles", action: () => onSelectFeatureItem?.("autolyrics") },
    { id: "translation", label: "Translation", sub: "Multi-Language", icon: Cpu, clayName: "translation", action: () => onSelectFeatureItem?.("translation") },
    { id: "subtitles", label: "Subtitle Editor", sub: "Timing & Styling", icon: Sliders, clayName: "subtitle", action: () => onSelectFeatureItem?.("subtitles") },
    { id: "karaoke", label: "Karaoke Generator", sub: "Karaoke & LRC", icon: Mic, clayName: "mic", action: () => onSelectFeatureItem?.("karaoke") },
    { id: "metadata", label: "Metadata & Tags", sub: "Song Info & Release", icon: Activity, clayName: "history", action: () => onSelectFeatureItem?.("metadata") },
    { id: "distribute", label: "Export & Distribution", sub: "SRT / LRC / ASS / TXT", icon: Download, clayName: "export", action: () => onSelectFeatureItem?.("distribute") },
  ];

  const currentNavItems = 
    activeTab === "home" ? homeNavItems :
    activeTab === "art" ? mediaNavItems :
    activeTab === "subtitles" ? lyricsNavItems :
    masteringNavItems;

  const buttonTheme =
    activeTab === "art"
      ? "bg-[#A995DE] hover:bg-[#8A73CC] text-white shadow-md"
      : activeTab === "subtitles"
      ? "bg-[#79AD91] hover:bg-[#5E9478] text-white shadow-md"
      : "bg-[#F28C35] hover:bg-[#C96B32] text-white shadow-md";

  return (
    <aside className="w-full lg:w-60 xl:w-64 shrink-0 flex flex-col justify-between p-4 rounded-3xl bg-[#FFFCF6] border border-[#DED3C3] shadow-md clay-card">
      <div className="space-y-4">
        
        {/* + New Project / New Session Button */}
        <button
          type="button"
          onClick={onNewSessionClick}
          className={`w-full py-2.5 px-4 rounded-2xl font-sans text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer ${buttonTheme}`}
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>{activeTab === "home" ? "NEW PROJECT" : "NEW SESSION"}</span>
        </button>

        {/* Feature Navigation List */}
        <div className="space-y-1">
          {currentNavItems.map((item) => {
            const Icon = item.icon;
            const isSelected = 
              (activeTab === "home" && item.id === "home") ||
              (activeTab === "mastering" && item.id === "mastering") ||
              (activeTab === "stems" && item.id === "stems") ||
              (activeTab === "art" && item.id === "media") ||
              (activeTab === "subtitles" && item.id === "lyrics") ||
              activeFeatureItem === item.id;

            const selectedBg = 
              activeTab === "art"
                ? "bg-[#F7F4FD] border-[#DDD3F5] text-slate-900 shadow-xs"
                : activeTab === "subtitles"
                ? "bg-[#F2F8F4] border-[#C6E1D2] text-slate-900 shadow-xs"
                : "bg-[#FFF5EA] border-[#FBD0A6] text-slate-900 shadow-xs";

            const selectedIconBg = 
              activeTab === "art"
                ? "bg-[#A995DE] text-white"
                : activeTab === "subtitles"
                ? "bg-[#79AD91] text-white"
                : "bg-[#F28C35] text-white";

            return (
              <button
                key={item.id}
                type="button"
                onClick={item.action}
                className={`w-full p-2.5 rounded-2xl flex items-center gap-3 transition-all cursor-pointer text-left border ${
                  isSelected
                    ? selectedBg
                    : "border-transparent hover:border-[#DED3C3] hover:bg-[#FAF5EC] text-slate-700 hover:text-slate-900"
                }`}
              >
                <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0">
                  <ClayIcon name={item.clayName || "mastering"} size={22} fallbackIcon={Icon} />
                </div>
                <div className="flex-1 min-w-0">
                  <span className={`block font-sans text-xs font-bold truncate ${isSelected ? "text-slate-900 font-extrabold" : "text-slate-700"}`}>
                    {item.label}
                  </span>
                  <span className="block font-sans text-[11px] text-slate-500 truncate leading-tight">
                    {item.sub}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

      </div>

      {/* Bottom AI Credits Card */}
      <div className="pt-4 mt-4 border-t border-[#EAE1D3] space-y-2.5">
        <div className="p-3.5 rounded-2xl bg-[#FAF5EC] border border-[#DED3C3] space-y-2.5 shadow-2xs">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-sans font-bold text-slate-800 text-xs">
              <ClayIcon name="sparkles" size={14} tone={activeTab === "art" ? "lavender" : activeTab === "subtitles" ? "sage" : "orange"} />
              {activeTab === "art" ? "Storage & Credits" : activeTab === "subtitles" ? "Usage & Credits" : "AI Credits"}
            </span>
            <span className={`font-mono text-xs font-bold ${activeTab === "art" ? "text-[#8A73CC]" : activeTab === "subtitles" ? "text-[#4A7A61]" : "text-[#C96B32]"}`}>
              {activeTab === "art" ? "284 / 500" : activeTab === "subtitles" ? "420 / 1,000" : "842 / 1,000"}
            </span>
          </div>

          {/* Progress bar */}
          <div className="w-full bg-[#EAE1D3] rounded-full h-2 overflow-hidden shadow-inner">
            <div 
              className={`h-full rounded-full transition-all duration-300 ${
                activeTab === "art"
                  ? "bg-[#A995DE]"
                  : activeTab === "subtitles"
                  ? "bg-[#79AD91]"
                  : "bg-[#F28C35]"
              }`} 
              style={{ 
                width: activeTab === "art" ? "56.8%" : activeTab === "subtitles" ? "42.0%" : "84.2%" 
              }}
            />
          </div>

          <button
            type="button"
            onClick={onOpenBlueprint}
            className="w-full py-2 rounded-xl bg-white hover:bg-[#FFF9EF] border border-[#DED3C3] text-slate-800 hover:text-slate-900 font-sans text-xs font-bold transition-all cursor-pointer text-center shadow-xs"
          >
            Upgrade Plan
          </button>
        </div>
      </div>
    </aside>
  );
};
