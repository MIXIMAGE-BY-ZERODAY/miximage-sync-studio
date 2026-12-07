/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { 
  Home, 
  Sliders, 
  Video, 
  FileText, 
  Search, 
  Bell, 
  Lock, 
  Key,
  Layers,
  Image as ImageIcon,
  Download,
  Sparkles,
  X
} from "lucide-react";
import { ClayIcon } from "./ClayIcon";

export type StudioTab = "home" | "mastering" | "stems" | "art" | "subtitles";

interface HeaderNavProps {
  activeTab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
  onOpenApiKeyModal: () => void;
  onOpenBlueprint: () => void;
  onLockStudio: () => void;
  isApiKeyActive: boolean;
  currentUserTitle?: string;
  onSearchClick?: () => void;
  onOpenCoverArtStudio?: () => void;
  onOpenSunoImporter?: () => void;
}

export const HeaderNav: React.FC<HeaderNavProps> = ({
  activeTab,
  onTabChange,
  onOpenApiKeyModal,
  onOpenBlueprint,
  onLockStudio,
  isApiKeyActive,
  currentUserTitle = "Personal Studio Admin",
  onOpenCoverArtStudio,
  onOpenSunoImporter,
}) => {
  const [notificationCount, setNotificationCount] = useState(2);
  const [showNotifications, setShowNotifications] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setIsSearchOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const searchItems = [
    {
      id: "mastering",
      title: "AI Mastering Studio",
      sub: "ITU-R BS.1770-5 LUFS, True-Peak 8x, Adaptive EQ & Maximizer",
      icon: Sliders,
      clayName: "mastering",
      badge: "Mastering",
      action: () => onTabChange("mastering"),
    },
    {
      id: "cover-art-pro",
      title: "Mix Image Art & Audio Studio (Cover Art & 7 Ratios + Bass Sync)",
      sub: "อัปโหลดรูปปก, สัดส่วนภาพ 7 แบบ (1:1, 4:5, 9:16, 16:9, 2:3, 3:2, 5:4) & ซิงก์เบสกระตุก",
      icon: ImageIcon,
      clayName: "coverart",
      badge: "Cover Art Pro",
      action: () => {
        onTabChange("art");
        if (onOpenCoverArtStudio) onOpenCoverArtStudio();
      },
    },
    {
      id: "media-studio",
      title: "Media Studio & AI Video Visualizer",
      sub: "สร้างวิดีโอ Visualizer, Multitrack Timeline & ส่งออก MP4",
      icon: Video,
      clayName: "video",
      badge: "Media Studio",
      action: () => onTabChange("art"),
    },
    {
      id: "lyrics-studio",
      title: "Lyrics & Subtitle Studio",
      sub: "ซิงก์เนื้อร้อง, แปลภาษา 90+ ภาษา, ส่งออก SRT / LRC / VTT / ASS (.zip)",
      icon: FileText,
      clayName: "lyrics",
      badge: "Lyrics Studio",
      action: () => onTabChange("subtitles"),
    },
    {
      id: "stems",
      title: "AI Stem Separation (4-Track Isolation)",
      sub: "แยกเสียงร้อง กลอง เบส และดนตรีประกอบอัตโนมัติ",
      icon: Layers,
      clayName: "stems",
      badge: "Stems",
      action: () => onTabChange("stems"),
    },
    {
      id: "downloader",
      title: "Direct Media Downloader & Suno Importer",
      sub: "ดึงเพลงจากลิงก์ Suno หรือนำเข้าไฟล์เสียงพร้อมตรวจจับฟอร์แมต",
      icon: Download,
      clayName: "download",
      badge: "Importer",
      action: () => {
        if (onOpenSunoImporter) onOpenSunoImporter();
        else onTabChange("mastering");
      },
    },
    {
      id: "api-key",
      title: "AI Models & API Key Settings",
      sub: "ตั้งค่า AWS Bedrock (DeepSeek v3.2) และ Google Gemini API Key",
      icon: Key,
      clayName: "key",
      badge: "Settings",
      action: () => onOpenApiKeyModal(),
    },
    {
      id: "blueprint",
      title: "System Architecture & Cloud Blueprint",
      sub: "ดูโครงสร้างระบบ DSP Engine และ ZeroDay Cloud",
      icon: Sparkles,
      clayName: "models",
      badge: "System",
      action: () => onOpenBlueprint(),
    },
  ];

  const filteredItems = searchItems.filter(
    (item) =>
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.sub.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.badge.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/90 bg-white/95 backdrop-blur-md shadow-2xs">
      <div className="max-w-[1850px] mx-auto px-4 lg:px-6 py-2.5 flex flex-col md:flex-row items-center justify-between gap-3">
        
        {/* Left: Brand Identity (Consistent across all 4 pages) */}
        <div
          className="flex items-center gap-3 shrink-0 cursor-pointer select-none group"
          onClick={() => onTabChange("home")}
        >
          <div className="relative">
            <img
              src="./mix-logo.png"
              alt="MIX ART & AUDIO"
              className="h-10 sm:h-11 w-auto object-contain transition-transform group-hover:scale-105 drop-shadow-xs"
            />
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white shadow-xs" />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className="font-sans font-black text-lg tracking-tight text-slate-900 group-hover:text-amber-700 transition-colors">
                MIX ART & AUDIO
              </span>
              <span className="text-[10px] font-mono font-bold bg-[#FFF5EA] border border-[#FBD0A6] text-[#C96B32] px-1.5 py-0.5 rounded-md">
                PRO v5.0
              </span>
            </div>
            <p className="font-mono text-[9px] font-bold tracking-wider text-slate-500 uppercase">
              ZERO DAY • AI AUDIO PLATFORM
            </p>
          </div>
        </div>

        {/* Center: Consistent 4-Studio Navigation Bar */}
        <nav
          aria-label="Main Studio Navigation"
          className="flex items-center bg-[#F1EADF] border border-[#DED3C3]/80 p-1.5 rounded-2xl shrink-0 shadow-inner"
        >
          <button
            type="button"
            onClick={() => onTabChange("home")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-sans text-xs font-bold transition-all cursor-pointer ${
              activeTab === "home"
                ? "bg-[#F28C35] text-white shadow-xs"
                : "text-slate-700 hover:text-slate-900 hover:bg-[#FFF9EF]/80"
            }`}
          >
            <ClayIcon name="home" size={18} />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange("mastering")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-sans text-xs font-bold transition-all cursor-pointer ${
              activeTab === "mastering" || activeTab === "stems"
                ? "bg-[#F28C35] text-white shadow-xs"
                : "text-slate-700 hover:text-slate-900 hover:bg-[#FFF9EF]/80"
            }`}
          >
            <ClayIcon name="mastering" size={18} />
            <span>Mastering</span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange("art")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-sans text-xs font-bold transition-all cursor-pointer ${
              activeTab === "art"
                ? "bg-[#A995DE] text-white shadow-xs"
                : "text-slate-700 hover:text-slate-900 hover:bg-[#FFF9EF]/80"
            }`}
          >
            <ClayIcon name="video" size={18} tone="lavender" />
            <span>Media Studio</span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange("subtitles")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-sans text-xs font-bold transition-all cursor-pointer ${
              activeTab === "subtitles"
                ? "bg-[#79AD91] text-white shadow-xs"
                : "text-slate-700 hover:text-slate-900 hover:bg-[#FFF9EF]/80"
            }`}
          >
            <ClayIcon name="lyrics" size={18} tone="sage" />
            <span>Lyrics Studio</span>
          </button>
        </nav>

        {/* Right: Search, Notifications, API Key & User Badge */}
        <div className="flex items-center gap-2.5 shrink-0">
          
          {/* Global Search Box */}
          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            className="hidden xl:flex items-center justify-between gap-3 px-3.5 py-1.5 rounded-xl bg-[#FAF5EC] border border-[#DED3C3] hover:border-[#F28C35] text-slate-600 hover:text-slate-900 text-xs font-sans transition-all cursor-pointer w-52 shadow-2xs"
          >
            <span className="flex items-center gap-2 text-slate-600 text-xs truncate">
              <ClayIcon name="search" size={16} />
              <span>Search anything...</span>
            </span>
            <kbd className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-white text-slate-500 border border-[#DED3C3]">
              ⌘ K
            </kbd>
          </button>

          {/* Notifications Bell */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowNotifications(!showNotifications)}
              className="relative p-2 rounded-xl bg-[#FAF5EC] border border-[#DED3C3] hover:bg-[#FFF9EF] text-slate-700 hover:text-slate-900 transition-all cursor-pointer shadow-2xs"
              title="การแจ้งเตือนระบบ"
            >
              <ClayIcon name="bell" size={18} />
              {notificationCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[#F28C35] border-2 border-white shadow-xs" />
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-[#FFFCF6] border border-[#DED3C3] p-3.5 shadow-xl z-50 space-y-2">
                <div className="flex items-center justify-between border-b border-[#EAE1D3] pb-2">
                  <span className="font-sans text-xs font-bold text-slate-800">การแจ้งเตือนระบบ</span>
                  <button
                    type="button"
                    onClick={() => setNotificationCount(0)}
                    className="text-[11px] text-[#C96B32] hover:underline font-bold cursor-pointer"
                  >
                    ล้างทั้งหมด
                  </button>
                </div>
                <div className="text-xs text-slate-600 space-y-2">
                  <p className="p-2.5 rounded-xl bg-[#FFF5EA] border border-[#FBD0A6] text-slate-800">
                    <strong className="text-[#C96B32]">DSP Engine:</strong> ระบบวัดความดัง ITU-R BS.1770-5 & True-Peak 8x พร้อมทำงาน
                  </p>
                  <p className="p-2.5 rounded-xl bg-[#F7F4FD] border border-[#DDD3F5] text-slate-800">
                    <strong className="text-[#8A73CC]">Media & Lyrics:</strong> บันทึกงานอัตโนมัติ (Auto-Save) เปิดใช้งานอยู่
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* API Key Modal Button */}
          <button
            type="button"
            onClick={onOpenApiKeyModal}
            className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs ${
              isApiKeyActive
                ? "bg-[#F0F8F3] border-[#BCE2CA] text-[#31704C] hover:bg-[#DCF0E3]"
                : "bg-[#FAF5EC] border-[#DED3C3] text-slate-700 hover:text-slate-900 hover:bg-[#FFF9EF]"
            }`}
            title={isApiKeyActive ? "เชื่อมต่อ AI API Key แล้ว" : "ตั้งค่า AI API Key"}
          >
            <ClayIcon name="key" size={16} tone={isApiKeyActive ? "mint" : "cream"} />
            <span className="hidden sm:inline text-[11px]">{isApiKeyActive ? "API ACTIVE" : "API KEY"}</span>
          </button>

          {/* User Profile Pill */}
          <div className="flex items-center gap-2 pl-2 border-l border-[#DED3C3]">
            <div className="w-8 h-8 rounded-full bg-[#FFF5EA] border border-[#FBD0A6] flex items-center justify-center font-mono font-black text-xs text-[#C96B32] shrink-0 shadow-2xs">
              ZD
            </div>
            <div className="hidden sm:flex flex-col text-left">
              <span className="font-sans text-xs font-bold text-slate-800 leading-tight">
                {currentUserTitle}
              </span>
              <span className="font-mono text-[10px] text-[#C96B32] font-semibold">
                Pro Plan
              </span>
            </div>
          </div>

          {/* Studio PIN Lock */}
          <button
            type="button"
            onClick={onLockStudio}
            className="p-2 rounded-xl bg-[#FAF5EC] hover:bg-[#FFF9EF] border border-[#DED3C3] text-slate-600 hover:text-slate-900 transition-all cursor-pointer shadow-2xs"
            title="ล็อกสตูดิโอ (PIN 144990)"
          >
            <ClayIcon name="lock" size={16} />
          </button>
        </div>

      </div>

      {/* Interactive Command Palette / Search Modal (⌘K / Ctrl+K) */}
      {isSearchOpen && (
        <div
          className="fixed inset-0 z-[100] bg-slate-900/40 backdrop-blur-xs flex items-start justify-center pt-20 px-4"
          onClick={() => setIsSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <Search className="w-4 h-4 text-sky-600 shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาเครื่องมือ เช่น Mastering, Cover Art, 7 Ratios, Bass Sync, Lyrics, Stems..."
                className="w-full bg-transparent text-xs font-sans text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setIsSearchOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {filteredItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      item.action();
                      setIsSearchOpen(false);
                      setSearchQuery("");
                    }}
                    className="w-full flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-[#FFF5EA] border border-transparent hover:border-[#FBD0A6] text-left transition-all cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#FAF5EC] group-hover:bg-[#FFF5EA] border border-[#DED3C3] group-hover:border-[#FBD0A6] flex items-center justify-center shrink-0 shadow-2xs">
                        <ClayIcon name={item.clayName || "mastering"} size={22} fallbackIcon={Icon} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-sans text-xs font-bold text-slate-900 group-hover:text-[#C96B32] truncate">
                          {item.title}
                        </div>
                        <div className="font-sans text-[11px] text-slate-500 truncate">
                          {item.sub}
                        </div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-[#FAF5EC] border border-[#DED3C3] font-mono text-[10px] font-bold text-slate-700 shrink-0">
                      {item.badge}
                    </span>
                  </button>
                );
              })}
              {filteredItems.length === 0 && (
                <div className="py-8 text-center text-xs text-slate-500">
                  ไม่พบเครื่องมือที่ตรงกับ "{searchQuery}"
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
