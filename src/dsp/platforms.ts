/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { PlatformId, SampleRate } from "../types";

/**
 * Delivery platform loudness & psychoacoustic specs (2024–2026 SOTA Specification).
 * Integrated loudness is measured per ITU-R BS.1770-5 (LUFS), Loudness Range per EBU Tech 3342 (LU),
 * and peaks as 8x Oversampled Polyphase FIR True Peak (dBTP).
 */
export interface PlatformTarget {
  id: PlatformId;
  label: string;
  short: string;
  icon: string;
  lufs: number;
  truePeak: number;
  /** Target EBU Tech 3342 Loudness Range [min, max] in LU */
  lraRange: [number, number];
  /** Target Short-Term Loudness SD sigma(L_ST) ceiling in LU */
  targetShortTermSdLu: number;
  /** Recommended output sample rate (48 kHz for video platforms FB/TikTok/YouTube, 44.1 kHz for audio) */
  recommendedSampleRate: SampleRate;
  /** Mobile-first platforms: tighten sub-bass that phone speakers cannot reproduce and lift upper-bass harmonics + vocal presence */
  phoneOptimized: boolean;
  /** Highlighted as a major social/video/streaming platform in the Mastering UI */
  isMajorPlatform?: boolean;
  badgeText?: string;
  note: string;
}

export const PLATFORM_TARGETS: Record<PlatformId, PlatformTarget> = {
  facebook: {
    id: "facebook",
    label: "Facebook / IG Reels",
    short: "FACEBOOK",
    icon: "🔵",
    lufs: -14,
    truePeak: -1.0,
    lraRange: [4.5, 7.5],
    targetShortTermSdLu: 2.2,
    recommendedSampleRate: 48000,
    phoneOptimized: true,
    isMajorPlatform: true,
    badgeText: "FB / REELS",
    note: "Meta (Facebook / IG Reels) 48kHz • -14 LUFS / -1.0 dBTP • จูนฮาร์มอนิกเบส 95Hz และเปิดเสียงร้อง 2.7kHz ให้ชัดบนลำโพงมือถือ",
  },
  tiktok: {
    id: "tiktok",
    label: "TikTok",
    short: "TIKTOK",
    icon: "⚫",
    lufs: -13,
    truePeak: -1.0,
    lraRange: [4.0, 6.8],
    targetShortTermSdLu: 2.0,
    recommendedSampleRate: 48000,
    phoneOptimized: true,
    isMajorPlatform: true,
    badgeText: "TIKTOK",
    note: "TikTok 48kHz • -13 LUFS / -1.0 dBTP • ดัน Hook และเสียงร้อง 2.9kHz ให้พุ่งตั้งแต่วินาทีแรก เบสกระชับไม่แตกบนมือถือ",
  },
  youtube: {
    id: "youtube",
    label: "YouTube / Shorts",
    short: "YOUTUBE",
    icon: "🔴",
    lufs: -14,
    truePeak: -1.0,
    lraRange: [5.0, 9.0],
    targetShortTermSdLu: 2.6,
    recommendedSampleRate: 48000,
    phoneOptimized: false,
    isMajorPlatform: true,
    badgeText: "YOUTUBE",
    note: "YouTube 48kHz • -14 LUFS / -1.0 dBTP • มาตรฐาน Normalization ของ YouTube (ดังเกิน -14 LUFS จะถูกลดเสียงอัตโนมัติ)",
  },
  spotify: {
    id: "spotify",
    label: "Spotify",
    short: "SPOTIFY",
    icon: "🟢",
    lufs: -14,
    truePeak: -1.0,
    lraRange: [5.0, 9.0],
    targetShortTermSdLu: 2.5,
    recommendedSampleRate: 44100,
    phoneOptimized: false,
    isMajorPlatform: true,
    badgeText: "SPOTIFY",
    note: "Spotify Normal = -14 LUFS • เผื่อ 8x True Peak -1.0 dBTP ป้องกันอาการคลิปเมื่อแปลงเป็น Ogg Vorbis / AAC",
  },
  apple: {
    id: "apple",
    label: "Apple Music",
    short: "APPLE",
    icon: "🍎",
    lufs: -16,
    truePeak: -1.0,
    lraRange: [6.0, 11.5],
    targetShortTermSdLu: 3.0,
    recommendedSampleRate: 48000,
    phoneOptimized: false,
    isMajorPlatform: false,
    note: "Apple Digital Masters / Sound Check = -16 LUFS • รักษาไดนามิก LRA กว้างและรายละเอียดหัวโน้ต",
  },
  soundcloud: {
    id: "soundcloud",
    label: "SoundCloud",
    short: "SOUNDCLOUD",
    icon: "🟠",
    lufs: -13,
    truePeak: -1.0,
    lraRange: [4.5, 8.0],
    targetShortTermSdLu: 2.3,
    recommendedSampleRate: 44100,
    phoneOptimized: false,
    isMajorPlatform: false,
    note: "SoundCloud • -13 LUFS / -1.0 dBTP • ให้ความดังแข่งขันได้โดยไม่บี้ Transient จนแตก",
  },
  club: {
    id: "club",
    label: "Club / DJ (Loud)",
    short: "CLUB",
    icon: "🔊",
    lufs: -9,
    truePeak: -1.0,
    lraRange: [3.5, 6.5],
    targetShortTermSdLu: 1.8,
    recommendedSampleRate: 48000,
    phoneOptimized: false,
    isMajorPlatform: false,
    note: "สำหรับเปิดในผับ/DJ PA System • -9 LUFS พลังงานสูงสุดพร้อมควบคุม P99 Limiter GR",
  },
};

/**
 * Ordered list of platforms with Facebook, TikTok, YouTube, and Spotify featured first as major platforms.
 */
export const PLATFORM_ORDER: PlatformId[] = [
  "facebook",
  "tiktok",
  "youtube",
  "spotify",
  "apple",
  "soundcloud",
  "club",
];

export const MAJOR_PLATFORMS: PlatformId[] = [
  "facebook",
  "tiktok",
  "youtube",
  "spotify",
];

export const DEFAULT_PLATFORM: PlatformId = "youtube";

export function getPlatformTarget(id?: PlatformId | null): PlatformTarget {
  return (id && PLATFORM_TARGETS[id]) || PLATFORM_TARGETS[DEFAULT_PLATFORM];
}
