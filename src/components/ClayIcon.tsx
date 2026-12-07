/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import {
  Home,
  Sliders,
  Video,
  FileText,
  Search,
  Bell,
  Lock,
  Unlock,
  Key,
  Layers,
  Image as ImageIcon,
  Download,
  Upload,
  Sparkles,
  FolderKanban,
  Cpu,
  Cloud,
  BarChart3,
  Settings,
  Mic,
  Activity,
  Copy,
  Wrench,
  Film,
  Music,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  LucideIcon
} from "lucide-react";

export type ClayTone =
  | "orange"
  | "amber"
  | "terracotta"
  | "sage"
  | "mint"
  | "lavender"
  | "sky"
  | "coral"
  | "cream";

export interface IconDefinition {
  path: string;
  fallback: LucideIcon;
  defaultTone: ClayTone;
  label: string;
}

export const CLAY_ICONS: Record<string, IconDefinition> = {
  // Global
  home: { path: "./assets/icons/global/home.png", fallback: Home, defaultTone: "orange", label: "Home" },
  search: { path: "./assets/icons/global/search.png", fallback: Search, defaultTone: "amber", label: "Search" },
  analytics: { path: "./assets/icons/global/analytics.png", fallback: BarChart3, defaultTone: "sage", label: "Analytics" },
  cloud: { path: "./assets/icons/global/cloud.png", fallback: Cloud, defaultTone: "sky", label: "Cloud Storage" },
  history: { path: "./assets/icons/global/history.png", fallback: Activity, defaultTone: "terracotta", label: "History" },
  settings: { path: "./assets/icons/global/settings.png", fallback: Settings, defaultTone: "cream", label: "Settings" },
  projects: { path: "./assets/icons/global/projects.png", fallback: FolderKanban, defaultTone: "terracotta", label: "Projects" },
  models: { path: "./assets/icons/global/models.png", fallback: Cpu, defaultTone: "lavender", label: "AI Models" },
  sparkles: { path: "./assets/icons/global/sparkles.png", fallback: Sparkles, defaultTone: "amber", label: "AI Magic" },
  star: { path: "./assets/icons/global/star.png", fallback: Sparkles, defaultTone: "amber", label: "Favorite" },
  copy: { path: "./assets/icons/global/copy.png", fallback: Copy, defaultTone: "cream", label: "Copy" },
  export: { path: "./assets/icons/global/export.png", fallback: Download, defaultTone: "orange", label: "Export" },
  filter: { path: "./assets/icons/global/filter.png", fallback: Sliders, defaultTone: "sage", label: "Filter" },

  // Mastering Studio
  mastering: { path: "./assets/icons/mastering/mastering.png", fallback: Sliders, defaultTone: "orange", label: "Mastering" },
  dsp: { path: "./assets/icons/mastering/dsp.png", fallback: Activity, defaultTone: "orange", label: "DSP Engine" },
  audio: { path: "./assets/icons/mastering/audio.png", fallback: Music, defaultTone: "terracotta", label: "Audio" },
  music: { path: "./assets/icons/mastering/music.png", fallback: Music, defaultTone: "amber", label: "Music" },
  stems: { path: "./assets/icons/mastering/stems.png", fallback: Layers, defaultTone: "sage", label: "Stems" },
  mic: { path: "./assets/icons/mastering/mic.png", fallback: Mic, defaultTone: "coral", label: "Vocal / Mic" },
  repair: { path: "./assets/icons/mastering/dsp.png", fallback: Wrench, defaultTone: "cream", label: "Audio Repair" },

  // Media Studio
  video: { path: "./assets/icons/media-studio/video.png", fallback: Video, defaultTone: "lavender", label: "Video Editor" },
  coverart: { path: "./assets/icons/media-studio/coverart.png", fallback: ImageIcon, defaultTone: "lavender", label: "Cover Art" },
  image: { path: "./assets/icons/media-studio/image.png", fallback: ImageIcon, defaultTone: "lavender", label: "Image" },
  visualizer: { path: "./assets/icons/media-studio/visualizer.png", fallback: Film, defaultTone: "lavender", label: "Visualizer" },

  // Lyrics Studio
  lyrics: { path: "./assets/icons/lyrics-studio/lyrics.png", fallback: FileText, defaultTone: "sage", label: "Lyrics" },
  translation: { path: "./assets/icons/lyrics-studio/translation.png", fallback: Cpu, defaultTone: "mint", label: "Translation" },
  writing: { path: "./assets/icons/lyrics-studio/writing.png", fallback: FileText, defaultTone: "sage", label: "Writing" },

  // Subtitle
  subtitle: { path: "./assets/icons/subtitle/subtitle.png", fallback: FileText, defaultTone: "mint", label: "Subtitle" },
  timeline: { path: "./assets/icons/subtitle/timeline.png", fallback: Activity, defaultTone: "mint", label: "Timeline" },

  // Downloader
  download: { path: "./assets/icons/downloader/download.png", fallback: Download, defaultTone: "orange", label: "Download" },
  import: { path: "./assets/icons/downloader/import.png", fallback: Upload, defaultTone: "amber", label: "Import" },

  // System
  bell: { path: "./assets/icons/system/bell.png", fallback: Bell, defaultTone: "amber", label: "Notification" },
  key: { path: "./assets/icons/system/key.png", fallback: Key, defaultTone: "mint", label: "API Key" },
  lock: { path: "./assets/icons/system/lock.png", fallback: Lock, defaultTone: "cream", label: "Locked" },
  unlock: { path: "./assets/icons/system/lock.png", fallback: Unlock, defaultTone: "cream", label: "Unlocked" },
  success: { path: "./assets/icons/system/success.png", fallback: CheckCircle2, defaultTone: "mint", label: "Success" },
  warning: { path: "./assets/icons/system/warning.png", fallback: AlertTriangle, defaultTone: "amber", label: "Warning" },
  error: { path: "./assets/icons/system/error.png", fallback: XCircle, defaultTone: "coral", label: "Error" },
};

// Centralized aliases into the supplied ZERO DAY transparent PNG library.
// Keep this separate from component markup so new generated assets can be
// added without touching the studios that consume these icons.
const ICON_ASSETS: Record<string, string> = {
  home: "global/home.png",
  search: "global/search.png",
  analytics: "global/analytics.png",
  cloud: "global/cloud.png",
  history: "global/history.png",
  settings: "global/settings.png",
  projects: "global/projects.png",
  models: "global/models.png",
  sparkles: "global/sparkles.png",
  star: "global/star.png",
  copy: "global/copy.png",
  export: "global/export.png",
  filter: "global/filter.png",
  mastering: "mastering/mastering.png",
  dsp: "mastering/dsp.png",
  audio: "mastering/audio.png",
  music: "mastering/music.png",
  stems: "mastering/stems.png",
  mic: "mastering/mic.png",
  repair: "mastering/repair.png",
  video: "media-studio/video.png",
  coverart: "media-studio/coverart.png",
  image: "media-studio/image.png",
  visualizer: "media-studio/visualizer.png",
  lyrics: "lyrics-studio/lyrics.png",
  translation: "lyrics-studio/translation.png",
  writing: "lyrics-studio/writing.png",
  subtitle: "subtitle/subtitle.png",
  timeline: "subtitle/timeline.png",
  download: "downloader/download.png",
  import: "downloader/import.png",
  bell: "system/bell.png",
  key: "system/key.png",
  lock: "system/lock.png",
  unlock: "system/lock.png",
  success: "system/success.png",
  warning: "system/warning.png",
  error: "system/error.png",
};

interface ClayIconProps {
  name: string;
  size?: number;
  className?: string;
  alt?: string;
  tone?: ClayTone;
  fallbackIcon?: LucideIcon;
}

export const ClayIcon: React.FC<ClayIconProps> = ({
  name,
  size = 24,
  className = "",
  alt,
  tone,
  fallbackIcon,
}) => {
  const [imgError, setImgError] = useState(false);
  const def = CLAY_ICONS[name];
  const suppliedAsset = ICON_ASSETS[name];
  const imagePath = suppliedAsset
    ? `./assets/icons/${suppliedAsset}`
    : def?.path;
  const finalTone = tone || def?.defaultTone || "orange";
  const FallbackComponent = fallbackIcon || def?.fallback || HelpCircle;

  if (!def || imgError || !imagePath) {
    return (
      <span
        className={`clay-icon clay-icon-fallback clay-tone-${finalTone} ${className}`}
        style={{ width: `${size}px`, height: `${size}px` }}
        title={alt || def?.label || name}
      >
        <FallbackComponent />
      </span>
    );
  }

  return (
    <span
      className={`clay-icon ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      <img
        src={imagePath}
        alt={alt || def.label}
        width={size}
        height={size}
        loading="lazy"
        onError={() => setImgError(true)}
        className="w-full h-full object-contain pointer-events-none"
      />
    </span>
  );
};
