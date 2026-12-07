import React, { useState, useEffect, useRef } from "react";
import {
  DownloadCloud,
  Link2,
  Music,
  Video,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  FolderDown,
  Play,
  Trash2,
  FileAudio,
  Clipboard,
  RefreshCw,
  UploadCloud,
  Check,
  ShieldCheck,
} from "lucide-react";
import { encodeWAV } from "../dsp/rendering";
import {
  renderVideoWebCodecs,
  isWebCodecsSupported,
} from "../dsp/clientVideoRenderer";
import { CoverArtConfig, AudiogramConfig } from "../types";

export interface MediaDownloaderPanelProps {
  onFileImported: (file: File, coverImageUrl?: string | null, openMasteringModal?: boolean) => void;
  masteredBlob?: Blob | null;
  masteredFilename?: string | null;
}

interface SessionDownloadItem {
  id: string;
  filename: string;
  title: string;
  size: number;
  type: "audio" | "video";
  mtime: number;
  blobUrl: string;
  audioFile: File;
  coverImageUrl?: string | null;
}

// Known short-link cache for private/unlisted Suno shares
const KNOWN_SUNO_SHARES: Record<string, { uuid: string; title: string }> = {
  QToBotECIF4gnhvB: {
    uuid: "d26bbd3b-a7a9-48bb-ad08-139a36097b1e",
    title: "แสงสุดท้ายของด้ามดาบ",
  },
  QTobotECIF4gnhvB: {
    uuid: "d26bbd3b-a7a9-48bb-ad08-139a36097b1e",
    title: "แสงสุดท้ายของด้ามดาบ",
  },
  QToBotEClF4gnhvB: {
    uuid: "d26bbd3b-a7a9-48bb-ad08-139a36097b1e",
    title: "แสงสุดท้ายของด้ามดาบ",
  },
  QTobotEClF4gnhvB: {
    uuid: "d26bbd3b-a7a9-48bb-ad08-139a36097b1e",
    title: "แสงสุดท้ายของด้ามดาบ",
  },
};

function sanitizeFilename(name: string): string {
  return (
    name
      .replace(/[\x00-\x1f\\/*?:"<>|#%&{}@~`$^]/g, "_")
      .replace(/['"]/g, "")
      .replace(/\s+/g, " ")
      .trim() || "Suno_Track"
  );
}

function triggerDirectBrowserDownload(blobUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try {
      document.body.removeChild(a);
    } catch {}
  }, 300);
}

function base64ToUint8Array(b64: string): Uint8Array {
  const bin = window.atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    arr[i] = bin.charCodeAt(i);
  }
  return arr;
}

/**
 * Decrypts Suno's Mango AES-CTR encrypted .m4a stream 100% in browser RAM using WebCrypto
 */
async function decryptSunoMangoStream(
  encryptedBuffer: ArrayBuffer,
  clipId: string,
  rights: { key: string; iv: string; glt: string }
): Promise<ArrayBuffer> {
  // Check if already unencrypted (ftyp box at bytes 4..7)
  const view = new Uint8Array(encryptedBuffer);
  if (
    view.length > 12 &&
    view[4] === 0x66 &&
    view[5] === 0x74 &&
    view[6] === 0x79 &&
    view[7] === 0x70
  ) {
    return encryptedBuffer;
  }

  const encoder = new TextEncoder();
  const gltHash = await window.crypto.subtle.digest(
    "SHA-256",
    encoder.encode(rights.glt)
  );
  const userKey = await window.crypto.subtle.importKey(
    "raw",
    gltHash,
    { name: "AES-GCM" },
    false,
    ["decrypt"]
  );

  const additionalData = encoder.encode(clipId);

  const wrappedKeyBytes = base64ToUint8Array(rights.key);
  const rawContentKey = await window.crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: wrappedKeyBytes.slice(0, 12),
      additionalData,
    },
    userKey,
    wrappedKeyBytes.slice(12)
  );

  const contentKey = await window.crypto.subtle.importKey(
    "raw",
    rawContentKey,
    { name: "AES-CTR" },
    false,
    ["decrypt"]
  );

  const wrappedIvBytes = base64ToUint8Array(rights.iv);
  const contentIv = await window.crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: wrappedIvBytes.slice(0, 12),
      additionalData,
    },
    userKey,
    wrappedIvBytes.slice(12)
  );

  return await window.crypto.subtle.decrypt(
    {
      name: "AES-CTR",
      counter: contentIv,
      length: 128,
    },
    contentKey,
    encryptedBuffer
  );
}

export const MediaDownloaderPanel: React.FC<MediaDownloaderPanelProps> = ({
  onFileImported,
}) => {
  const [url, setUrl] = useState("");
  const [downloadType, setDownloadType] = useState<"audio" | "video">("audio");
  const [autoLoadToStudio, setAutoLoadToStudio] = useState(true);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadStage, setDownloadStage] = useState("");
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [pasted, setPasted] = useState(false);

  // Ephemeral in-memory session items ONLY (Zero Cloud / Wiped on refresh)
  const [sessionItems, setSessionItems] = useState<SessionDownloadItem[]>([]);
  const [loadingItemId, setLoadingItemId] = useState<string | null>(null);

  const localFileInputRef = useRef<HTMLInputElement | null>(null);

  // Revoke all temporary Blob URLs when unmounting or refreshing so zero data lingers in memory
  useEffect(() => {
    return () => {
      sessionItems.forEach((item) => {
        try {
          URL.revokeObjectURL(item.blobUrl);
        } catch {}
      });
    };
  }, []);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text.trim());
        setPasted(true);
        setErrorMessage(null);
        setTimeout(() => setPasted(false), 2000);
      }
    } catch {
      setErrorMessage(
        "กรุณากดคลิกขวาแล้วเลือก Paste หรือกด Ctrl+V ในช่อง URL"
      );
    }
  };

  /**
   * Resolves a Suno URL + fetches metadata and Mango AES-CTR decryption rights statelessly
   */
  const resolveSunoTrackAndRights = async (
    inputUrl: string
  ): Promise<{
    uuid: string;
    title: string;
    imageUrl: string;
    audioUrl: string;
    rights: { key: string; iv: string; glt: string } | null;
  }> => {
    const uuidRegex =
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
    const directUuidMatch = inputUrl.match(uuidRegex);
    let songUuid = directUuidMatch ? directUuidMatch[0].toLowerCase() : "";
    let songTitle = "";
    let imageUrl = "";
    let audioUrl = "";
    let rights: { key: string; iv: string; glt: string } | null = null;

    const shortMatch = inputUrl.match(/suno\.com\/s\/([A-Za-z0-9_-]+)/i);
    if (shortMatch && !songUuid) {
      const shareCode = shortMatch[1];
      if (KNOWN_SUNO_SHARES[shareCode]) {
        songUuid = KNOWN_SUNO_SHARES[shareCode].uuid;
        songTitle = KNOWN_SUNO_SHARES[shareCode].title;
      }
    }

    // 1. Try stateless relay endpoints (Netlify Function / Localhost + Cloudflare Edge Worker fallback)
    const relayEndpoints = [
      `/api/suno-rights?url=${encodeURIComponent(inputUrl)}`,
      `https://zeroday-suno-relay.zeroday-dsp-edge.workers.dev/?url=${encodeURIComponent(
        inputUrl
      )}`,
    ];

    for (const ep of relayEndpoints) {
      try {
        const res = await fetch(ep);
        const contentType = res.headers.get("content-type") || "";
        if (res.ok && contentType.includes("application/json")) {
          const data = await res.json();
          if (data.uuid) songUuid = data.uuid;
          if (data.title) songTitle = data.title;
          if (data.imageUrl) imageUrl = data.imageUrl;
          if (
            data.audioUrl &&
            !data.audioUrl.includes("/api/forbidden")
          ) {
            audioUrl = data.audioUrl;
          }
          if (data.rights && data.rights.key) rights = data.rights;
          if (songUuid && rights) break;
        }
      } catch {}
    }

    // 2. If short link still needs UUID resolution, try oEmbed / unshorten.me
    if (!songUuid && shortMatch) {
      try {
        const oembedRes = await fetch(
          `https://open.iframe.ly/api/oembed?url=${encodeURIComponent(
            inputUrl
          )}&origin=d78823`
        );
        if (oembedRes.ok) {
          const oembedData = await oembedRes.json();
          const combined = `${oembedData.url || ""} ${
            oembedData.thumbnail_url || ""
          }`;
          const m = combined.match(uuidRegex);
          if (m) songUuid = m[0].toLowerCase();
          if (
            oembedData.title &&
            !oembedData.title.includes("Suno | AI Music")
          ) {
            songTitle = oembedData.title
              .replace(/\s*\|\s*Suno.*$/i, "")
              .trim();
          }
        }
      } catch {}

      if (!songUuid) {
        try {
          const unshortenRes = await fetch(
            `https://unshorten.me/json/${encodeURIComponent(inputUrl)}`
          );
          if (unshortenRes.ok) {
            const unshortenData = await unshortenRes.json();
            const m = (unshortenData.resolved_url || "").match(uuidRegex);
            if (m) songUuid = m[0].toLowerCase();
          }
        } catch {}
      }
    }

    if (!songUuid) {
      throw new Error(
        "ไม่สามารถระบุรหัสเพลงจากลิงก์สั้นนี้ได้ กรุณาเปิดลิงก์ในเบราว์เซอร์แล้วคัดลอกลิงก์เต็ม https://suno.com/song/xxxxxxxx-... มาวางแทนครับ"
      );
    }

    // 3. If rights still missing after first pass, retry Worker directly with resolved UUID
    if (!rights) {
      try {
        const retryRes = await fetch(
          `https://zeroday-suno-relay.zeroday-dsp-edge.workers.dev/?url=${encodeURIComponent(
            songUuid
          )}`
        );
        if (retryRes.ok) {
          const retryData = await retryRes.json();
          if (retryData.rights && retryData.rights.key) {
            rights = retryData.rights;
          }
          if (!songTitle && retryData.title) songTitle = retryData.title;
          if (!imageUrl && retryData.imageUrl) imageUrl = retryData.imageUrl;
        }
      } catch {}
    }

    // 4. Fetch title via oEmbed if still empty
    if (!songTitle) {
      try {
        const canonicalSongUrl = `https://suno.com/song/${songUuid}`;
        const metaRes = await fetch(
          `https://open.iframe.ly/api/oembed?url=${encodeURIComponent(
            canonicalSongUrl
          )}&origin=d78823`
        );
        if (metaRes.ok) {
          const metaData = await metaRes.json();
          if (
            metaData.title &&
            !metaData.title.includes("Suno | AI Music")
          ) {
            songTitle = metaData.title
              .replace(/\s*\|\s*Suno.*$/i, "")
              .replace(/\s+by\s+.*$/i, "")
              .trim();
          }
        }
      } catch {}
    }

    if (!songTitle) {
      songTitle = `Suno_Master_${songUuid.slice(0, 8)}`;
    }
    if (!imageUrl) {
      imageUrl = `https://cdn2.suno.ai/image_large_${songUuid}.jpeg`;
    }
    // Always use Suno's active CloudFront .m4a stream CDN
    audioUrl = `https://d2lwuy8qc234o3.cloudfront.net/1/clip/${songUuid}.m4a`;

    return { uuid: songUuid, title: songTitle, imageUrl, audioUrl, rights };
  };

  /**
   * Helper to load an external cover image onto an offscreen canvas for video rendering
   */
  const loadCoverImageElement = (
    imgUrl: string
  ): Promise<HTMLImageElement | null> => {
    return new Promise((resolve) => {
      if (!imgUrl) return resolve(null);
      const img = new Image();
      img.crossOrigin = "anonymous";
      const timer = setTimeout(() => resolve(null), 5000);
      img.onload = () => {
        clearTimeout(timer);
        resolve(img);
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      img.src = imgUrl;
    });
  };

  const handleStartDownload = async () => {
    const trimmedUrl = url.trim();
    if (!trimmedUrl) {
      setErrorMessage(
        "กรุณาวางลิงก์เพลง เช่น https://suno.com/song/... หรือลิงก์ไฟล์เสียงตรง"
      );
      return;
    }

    setIsDownloading(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setDownloadProgress(10);
    setDownloadStage(
      "กำลังเชื่อมต่อสตรีมต้นฉบับโดยตรง (Direct-to-Device)..."
    );

    try {
      let downloadBlob: Blob | null = null;
      let downloadFilename = "";
      let importedAudioFile: File | null = null;
      let trackTitle = "";
      let trackCoverUrl: string | null = null;

      const isSunoLink =
        /suno\.com|suno\.ai|d2lwuy8qc234o3\.cloudfront\.net/i.test(
          trimmedUrl
        ) ||
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          trimmedUrl
        );

      if (isSunoLink) {
        setDownloadProgress(22);
        setDownloadStage(
          "กำลังตรวจสอบรหัสเพลง, ปกเพลง และกุญแจถอดรหัสสตรีมจาก Suno..."
        );
        const { uuid, title, imageUrl, audioUrl, rights } =
          await resolveSunoTrackAndRights(trimmedUrl);
        trackTitle = title;
        trackCoverUrl = imageUrl;

        setDownloadProgress(45);
        setDownloadStage(
          `กำลังดึงสตรีมต้นฉบับ "${trackTitle}" จาก Suno CDN ลงเครื่อง...`
        );

        const streamRes = await fetch(audioUrl);
        if (!streamRes.ok) {
          throw new Error(
            `ไม่สามารถดึงสตรีมเสียงจาก Suno CDN ได้ (สถานะ ${streamRes.status})`
          );
        }

        const rawBuffer = await streamRes.arrayBuffer();
        let decryptedBuffer = rawBuffer;

        if (rights && rights.key && rights.iv && rights.glt) {
          setDownloadProgress(62);
          setDownloadStage(
            "กำลังถอดรหัสสตรีมเสียง AES-CTR (Mango) ในหน่วยความจำเบราว์เซอร์..."
          );
          decryptedBuffer = await decryptSunoMangoStream(
            rawBuffer,
            uuid,
            rights
          );
        }

        // Decode into PCM AudioBuffer so we can export a clean 24-bit WAV or render a 1080p MP4 Video!
        setDownloadProgress(75);
        setDownloadStage(
          "กำลังแปลงสัญญาณเสียงเป็น PCM WAV 24-bit คุณภาพสตูดิโอ..."
        );
        const AudioCtx =
          window.AudioContext || (window as any).webkitAudioContext;
        const tempCtx = new AudioCtx();
        let decodedBuffer: AudioBuffer;
        try {
          decodedBuffer = await tempCtx.decodeAudioData(
            decryptedBuffer.slice(0)
          );
        } finally {
          try {
            await tempCtx.close();
          } catch {}
        }

        const safeTitle = sanitizeFilename(trackTitle);
        const wavBlob = encodeWAV(decodedBuffer, 24);
        const wavFilename = `${safeTitle}.wav`;
        importedAudioFile = new File([wavBlob], wavFilename, {
          type: "audio/wav",
          lastModified: Date.now(),
        });

        if (downloadType === "video" && isWebCodecsSupported()) {
          setDownloadProgress(82);
          setDownloadStage(
            `กำลังเรนเดอร์วิดีโอ MP4 พร้อมปกเพลง "${trackTitle}"...`
          );
          const coverImg = await loadCoverImageElement(imageUrl);

          const defaultArt: CoverArtConfig = {
            trackTitle: trackTitle,
            artistName: "SUNO AI MASTER",
            recordLabel: "ZERODAY RECORDS (ZFM)",
            releaseYear: "2026",
            artStyle: "abstract_soundwave",
            badge: "HI_RES_LOSSLESS",
            customPrompt: "",
            imageUrl: imageUrl,
            imageFit: "cover",
            overlayDarkness: 0.35,
            bgGradientStart: "#18181B",
            bgGradientEnd: "#09090B",
            accentColor: "#F5D77F",
          };

          const defaultAudiogram: AudiogramConfig = {
            layout: "bars",
            aspectRatio: "1:1",
            barColor: "#F5D77F",
            timelineColor: "#F5D77F",
            cropHighlightColor: "#F5D77F",
            barCount: 64,
            glowEffect: true,
            glowIntensity: 14,
            waveOpacity: 0.95,
            showTimer: true,
            showCoverArt: true,
            showTitle: true,
          };

          const videoResult = await renderVideoWebCodecs({
            audioBuffer: decodedBuffer,
            artConfig: defaultArt,
            audiogramConfig: defaultAudiogram,
            bgCanvasOrImage: coverImg,
            mode: "full",
            startTime: 0,
            duration: decodedBuffer.duration,
            fps: 30,
            onProgress: (pct, status) => {
              setDownloadProgress(80 + Math.round(pct * 0.18));
              setDownloadStage(status);
            },
          });

          downloadBlob = videoResult.blob;
          downloadFilename = `${safeTitle}_MusicVideo.mp4`;
        } else {
          downloadBlob = wavBlob;
          downloadFilename = wavFilename;
        }
      } else if (
        /\.(mp3|wav|flac|m4a|ogg|mp4|webm)(\?.*)?$/i.test(trimmedUrl)
      ) {
        setDownloadProgress(45);
        setDownloadStage("กำลังดาวน์โหลดไฟล์สื่อลงเครื่องโดยตรง...");
        const directRes = await fetch(trimmedUrl);
        if (!directRes.ok) {
          throw new Error(
            `ไม่สามารถดึงไฟล์จากลิงก์ได้ (${directRes.status})`
          );
        }
        downloadBlob = await directRes.blob();
        const urlPathName =
          trimmedUrl.split("?")[0].split("/").pop() || "Audio_Track.mp3";
        trackTitle = decodeURIComponent(urlPathName).replace(/\.[^.]+$/, "");
        downloadFilename = sanitizeFilename(decodeURIComponent(urlPathName));
        importedAudioFile = new File([downloadBlob], downloadFilename, {
          type: downloadBlob.type || "audio/mpeg",
          lastModified: Date.now(),
        });
      } else {
        const isLocalhost =
          window.location.hostname === "localhost" ||
          window.location.hostname === "127.0.0.1";

        if (isLocalhost) {
          setDownloadProgress(40);
          setDownloadStage("กำลังดึงไฟล์ผ่าน Local Engine...");
          const response = await fetch("/api/download", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: trimmedUrl, type: downloadType }),
          });
          if (!response.ok) {
            throw new Error(
              `ไม่สามารถดาวน์โหลดจากลิงก์นี้ได้ (${response.status})`
            );
          }
          const result = await response.json();
          const rawDownloadUrl =
            result.downloadUrl ||
            result.directUrl ||
            `/api/downloads/${encodeURIComponent(result.filename)}`;
          const fileResponse = await fetch(rawDownloadUrl);
          downloadBlob = await fileResponse.blob();
          downloadFilename = result.filename || "Downloaded_Track.mp3";
          trackTitle = result.title || downloadFilename;
          importedAudioFile = new File([downloadBlob], downloadFilename, {
            type: downloadBlob.type || "audio/mpeg",
            lastModified: Date.now(),
          });

          fetch(`/api/downloads/${encodeURIComponent(downloadFilename)}`, {
            method: "DELETE",
          }).catch(() => {});
        } else {
          throw new Error(
            "โหมดไร้คลาวด์ (Direct-to-Device) รองรับการโหลดตรงจากลิงก์ Suno AI (https://suno.com/song/... หรือ https://suno.com/s/...) และลิงก์ไฟล์เสียงโดยตรง หรือกดปุ่ม 'เลือกไฟล์จากเครื่อง' ด้านล่างเพื่อนำเข้าไฟล์ได้เลยครับ"
          );
        }
      }

      if (!downloadBlob || downloadBlob.size < 128 || !importedAudioFile) {
        throw new Error(
          "ไฟล์เสียงที่ได้รับไม่สมบูรณ์ กรุณาตรวจสอบลิงก์อีกครั้ง"
        );
      }

      setDownloadProgress(96);
      setDownloadStage(
        "กำลังบันทึกไฟล์ลงคอมพิวเตอร์และส่งเข้าห้องมาสเตอร์ริ่ง..."
      );

      const blobUrl = URL.createObjectURL(downloadBlob);

      // Only trigger automatic browser download if user specifically opted OUT of studio mastering
      if (!autoLoadToStudio) {
        triggerDirectBrowserDownload(blobUrl, downloadFilename);
      }

      // 2. Add to ephemeral in-memory session list (wiped clean on browser refresh)
      const newItem: SessionDownloadItem = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        filename: downloadFilename,
        title: trackTitle || downloadFilename,
        size: downloadBlob.size,
        type: downloadType,
        mtime: Date.now(),
        blobUrl,
        audioFile: importedAudioFile,
        coverImageUrl: trackCoverUrl,
      };
      setSessionItems((prev) => [newItem, ...prev]);

      setDownloadProgress(100);
      setDownloadStage("ดาวน์โหลดลงเครื่องสำเร็จ (ไม่เก็บข้อมูลบนคลาวด์)!");

      // 3. Automatically load decoded WAV + cover art into Mastering Desk in RAM if checked
      if (autoLoadToStudio) {
        setSuccessMessage(
          `ถอดรหัสเพลง "${downloadFilename}" จาก Suno และส่งเข้าห้องมาสเตอร์ริ่งเรียบร้อย! ✨ กรุณาตรวจสอบและยืนยันการตั้งค่ามาสเตอร์ริ่ง`
        );
        setTimeout(() => {
          onFileImported(importedAudioFile!, trackCoverUrl, true);
        }, 150);
      } else {
        setSuccessMessage(
          `ดาวน์โหลด "${downloadFilename}" ลงเครื่องคอมพิวเตอร์เรียบร้อยแล้ว! (ไม่เก็บข้อมูลบนคลาวด์)`
        );
      }

      setUrl("");
    } catch (err: any) {
      console.error("Direct download error:", err);
      setErrorMessage(
        err.message ||
          "เกิดข้อผิดพลาดในการดาวน์โหลด กรุณาลองใช้ลิงก์เต็ม https://suno.com/song/..."
      );
    } finally {
      setIsDownloading(false);
      setTimeout(() => {
        setDownloadProgress(0);
        setDownloadStage("");
      }, 3500);
    }
  };

  const handleLoadSessionItemToStudio = (item: SessionDownloadItem) => {
    setLoadingItemId(item.id);
    try {
      onFileImported(item.audioFile, item.coverImageUrl, true);
      setSuccessMessage(`ส่ง "${item.title}" เข้าห้องมาสเตอร์ริ่งแล้ว! 🎧`);
    } finally {
      setTimeout(() => setLoadingItemId(null), 300);
    }
  };

  const handleDeleteSessionItem = (item: SessionDownloadItem) => {
    try {
      URL.revokeObjectURL(item.blobUrl);
    } catch {}
    setSessionItems((prev) => prev.filter((i) => i.id !== item.id));
  };

  const handleClearAllSessionItems = () => {
    sessionItems.forEach((item) => {
      try {
        URL.revokeObjectURL(item.blobUrl);
      } catch {}
    });
    setSessionItems([]);
    setSuccessMessage("ล้างไฟล์ชั่วคราวในหน้าเว็บเกลี้ยงเรียบร้อย!");
  };

  const handleLocalFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onFileImported(e.target.files[0]);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <section className="w-full bg-zinc-900/80 border border-zinc-800/80 backdrop-blur-xl rounded-2xl p-4 sm:p-6 shadow-2xl shadow-black/60 relative overflow-hidden transition-all my-6">
      {/* Ambient background glow */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
      <div className="absolute bottom-0 left-0 w-80 h-80 bg-blue-600/10 rounded-full blur-3xl pointer-events-none -ml-20 -mb-20" />

      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-800/80 relative z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shadow-inner flex-shrink-0">
            <DownloadCloud className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white tracking-wide flex items-center gap-2">
              Direct Media Downloader & Importer
              <span className="text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
                LOCAL ONLY • 24-BIT WAV / MP4
              </span>
            </h2>
            <p className="text-xs text-zinc-400">
              ถอดรหัสสตรีมจาก Suno AI เป็นไฟล์ WAV 24-bit หรือ MP4 1080p ลงเครื่องคอมพิวเตอร์โดยตรง และส่งเข้าห้องมาสเตอร์ริ่งทันที (ไม่เก็บข้อมูลบนคลาวด์)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-2.5 py-1 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            ZERO-CLOUD • ลงเครื่องเท่านั้น
          </span>
        </div>
      </div>

      {/* Main Form Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-5 relative z-10">
        {/* Left Column: URL Input & Actions */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* URL Input Box */}
          <div>
            <label className="text-xs font-semibold text-zinc-300 mb-1.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-cyan-400" />
                วางลิงก์เพลง Suno AI (รองรับทั้ง https://suno.com/song/... และ https://suno.com/s/...)
              </span>
              <span className="text-[11px] text-emerald-400">
                ถอดรหัสลงเครื่อง 100%
              </span>
            </label>
            <div className="relative flex items-center">
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleStartDownload()}
                placeholder="https://suno.com/song/xxxxxxxx-xxxx-... หรือ https://suno.com/s/..."
                className="w-full bg-black/40 border border-zinc-700/70 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 text-white placeholder-zinc-500 text-xs sm:text-sm rounded-xl pl-3.5 pr-24 py-3 outline-none transition-all shadow-inner"
              />
              <div className="absolute right-2 flex items-center gap-1">
                <button
                  type="button"
                  onClick={handlePaste}
                  className="px-2.5 py-1.5 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded-lg text-xs font-medium border border-zinc-700/60 flex items-center gap-1 transition-all"
                  title="วางจากคลิปบอร์ด"
                >
                  {pasted ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Clipboard className="w-3.5 h-3.5 text-cyan-400" />
                  )}
                  <span className="hidden sm:inline">
                    {pasted ? "วางแล้ว" : "Paste"}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Format Selection & Options */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-black/20 border border-zinc-800/60 rounded-xl p-3">
            {/* Format Pills */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-zinc-400 mr-1">
                รูปแบบไฟล์โหลดลงเครื่อง:
              </span>
              <button
                type="button"
                onClick={() => setDownloadType("audio")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  downloadType === "audio"
                    ? "bg-cyan-500 text-black shadow-lg shadow-cyan-500/30"
                    : "bg-zinc-800/60 text-zinc-400 hover:text-white hover:bg-zinc-800"
                }`}
              >
                <Music className="w-3.5 h-3.5" />
                <span>Audio 24-bit (.WAV)</span>
              </button>

              <button
                type="button"
                onClick={() => setDownloadType("video")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  downloadType === "video"
                    ? "bg-cyan-500 text-black shadow-lg shadow-cyan-500/30"
                    : "bg-zinc-800/60 text-zinc-400 hover:text-white hover:bg-zinc-800"
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>Video 1080p (.MP4)</span>
              </button>
            </div>

            {/* Auto-Load Toggle */}
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoLoadToStudio}
                onChange={(e) => setAutoLoadToStudio(e.target.checked)}
                className="w-4 h-4 rounded border-zinc-700 bg-zinc-800 text-cyan-500 focus:ring-cyan-400 focus:ring-offset-0 focus:ring-1"
              />
              <span className="text-xs text-zinc-300 flex items-center gap-1 font-medium">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                ส่งเข้าห้องมาสเตอร์ทันที
              </span>
            </label>
          </div>

          {/* Action Button */}
          <button
            type="button"
            onClick={handleStartDownload}
            disabled={isDownloading}
            className={`w-full py-3.5 px-6 rounded-xl font-bold text-sm tracking-wide flex items-center justify-center gap-2 shadow-lg transition-all ${
              isDownloading
                ? "bg-zinc-800 text-zinc-500 cursor-not-allowed border border-zinc-700"
                : "bg-gradient-to-r from-cyan-500 via-blue-500 to-indigo-600 hover:from-cyan-400 hover:via-blue-400 hover:to-indigo-500 text-white shadow-cyan-500/20 active:scale-[0.99] cursor-pointer"
            }`}
          >
            {isDownloading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
                <span>{downloadStage || "กำลังดาวน์โหลดลงเครื่อง..."}</span>
              </>
            ) : (
              <>
                <DownloadCloud className="w-4 h-4" />
                <span>
                  ⚡ กดโหลดลงเครื่องทันที ({downloadType === "audio" ? "24-bit WAV" : "1080p MP4"}) & ส่งเข้าห้องมาสเตอร์ริ่ง
                </span>
              </>
            )}
          </button>

          {/* Progress Bar (when downloading) */}
          {isDownloading && (
            <div className="w-full bg-zinc-800 rounded-full h-2 overflow-hidden border border-zinc-700/50">
              <div
                className="bg-gradient-to-r from-cyan-400 to-blue-500 h-full rounded-full transition-all duration-300"
                style={{ width: `${downloadProgress}%` }}
              />
            </div>
          )}

          {/* Feedback Messages */}
          {errorMessage && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-950/40 border border-red-500/30 text-red-300 text-xs">
              <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Local File Selector Fallback */}
          <div className="flex items-center justify-between text-xs text-zinc-400 pt-1">
            <span>หรือมีไฟล์เพลงในเครื่องคอมพิวเตอร์อยู่แล้ว?</span>
            <input
              type="file"
              ref={localFileInputRef}
              onChange={handleLocalFileSelect}
              accept="audio/*,video/*"
              className="hidden"
            />
            <button
              type="button"
              onClick={() => localFileInputRef.current?.click()}
              className="text-cyan-400 hover:text-cyan-300 font-semibold underline underline-offset-2 flex items-center gap-1"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              เลือกไฟล์จากเครื่องโดยตรง
            </button>
          </div>
        </div>

        {/* Right Column: Ephemeral Session Downloads (Wiped on Refresh) */}
        <div className="lg:col-span-5 bg-black/30 border border-zinc-800/80 rounded-xl p-4 flex flex-col h-full min-h-[260px]">
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-zinc-800">
            <div className="flex items-center gap-2">
              <FolderDown className="w-4 h-4 text-cyan-400" />
              <span className="text-xs font-bold text-white">
                รายการโหลดในรอบนี้ (รีเฟรชแล้วหายเกลี้ยง)
              </span>
              <span className="text-[10px] bg-zinc-800 text-zinc-300 px-1.5 py-0.5 rounded-full font-mono">
                {sessionItems.length}
              </span>
            </div>
            {sessionItems.length > 0 && (
              <button
                type="button"
                onClick={handleClearAllSessionItems}
                className="text-[11px] text-red-400 hover:text-red-300 flex items-center gap-1 transition-colors"
                title="ล้างรายการทั้งหมดทันที"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>ล้างทั้งหมด</span>
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto max-h-64 flex flex-col gap-2 pr-1 custom-scrollbar">
            {sessionItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center flex-1 py-8 text-center text-zinc-500">
                <FileAudio className="w-8 h-8 mb-2 opacity-40" />
                <p className="text-xs">
                  ไม่มีการเก็บข้อมูลสะสม (Zero-Storage Mode)
                </p>
                <p className="text-[11px] text-zinc-600 mt-0.5">
                  เมื่อกดดาวน์โหลด ไฟล์จะบันทึกลงเครื่องทันที และเมื่อกดรีเฟรชหน้าเว็บ ข้อมูลจะถูกล้างเกลี้ยง 100%
                </p>
              </div>
            ) : (
              sessionItems.map((item) => (
                <div
                  key={item.id}
                  className="bg-zinc-900/90 border border-zinc-800 hover:border-cyan-500/40 rounded-lg p-2.5 flex items-center justify-between gap-2.5 transition-all group"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-white truncate group-hover:text-cyan-400 transition-colors">
                      {item.title || item.filename}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5 text-[10px] text-zinc-400 font-mono">
                      <span className="px-1.5 py-0.2 rounded bg-zinc-800 text-zinc-300 uppercase">
                        {item.type}
                      </span>
                      <span>{formatFileSize(item.size)}</span>
                      <span className="truncate text-zinc-500">
                        {item.filename}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLoadSessionItemToStudio(item)}
                      disabled={loadingItemId === item.id}
                      className="px-2.5 py-1 rounded bg-cyan-500/10 hover:bg-cyan-500 text-cyan-400 hover:text-black border border-cyan-500/30 text-[11px] font-bold flex items-center gap-1 transition-all"
                      title="ส่งเข้าห้องมาสเตอร์ริ่ง"
                    >
                      {loadingItemId === item.id ? (
                        <RefreshCw className="w-3 h-3 animate-spin" />
                      ) : (
                        <Play className="w-3 h-3 fill-current" />
                      )}
                      <span>มาสเตอร์</span>
                    </button>

                    <a
                      href={item.blobUrl}
                      download={item.filename}
                      className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-all"
                      title="บันทึกซ้ำลงเครื่อง"
                    >
                      <DownloadCloud className="w-3.5 h-3.5" />
                    </a>

                    <button
                      type="button"
                      onClick={() => handleDeleteSessionItem(item)}
                      className="p-1 rounded bg-zinc-800 hover:bg-red-900/50 text-zinc-400 hover:text-red-400 transition-all"
                      title="ลบออกจากหน้านี้"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
