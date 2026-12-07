/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { jsPDF } from "jspdf";
import { 
  FileText, 
  Download, 
  X, 
  GitBranch, 
  Cpu, 
  Sliders, 
  ShieldAlert, 
  Network, 
  CheckCircle,
  Sparkles,
  Layers,
  ArrowRight,
  Clock,
  UserCheck,
  Palette,
  Radio,
  Image as ImageIcon,
  Scissors
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface SystemBlueprintProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SystemBlueprint({ isOpen, onClose }: SystemBlueprintProps) {
  const [isExporting, setIsExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState(false);

  // Generate a highly detailed, professional multi-page PDF of the System Blueprint
  const generatePDF = () => {
    setIsExporting(true);
    setExportSuccess(false);

    try {
      const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      let y = 20;

      // Helper for drawing a header & footer on each page
      const drawHeaderFooter = (pageNum: number, totalPages: number) => {
        // Top banner
        doc.setFillColor(9, 9, 11); // Obsidian
        doc.rect(0, 0, pageWidth, 15, "F");
        
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(212, 175, 55); // Primary Gold
        doc.text("ZERODAY (ZFM) AUDIO MASTERING SYSTEM SPECIFICATION & BLUEPRINT", 15, 10);
        
        doc.setFont("Helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(161, 161, 170);
        doc.text("CONFIDENTIAL - FOR REVIEW ONLY", pageWidth - 70, 10);

        // Bottom footer
        doc.setFillColor(9, 9, 11);
        doc.rect(0, pageHeight - 12, pageWidth, 12, "F");
        doc.setFontSize(7);
        doc.setTextColor(212, 175, 55);
        doc.text("ZERODAY (ZFM) AUDIO MASTERING STUDIO © 2026 | CERTIFIED BY MIX ZERODAY", 15, pageHeight - 5);
        doc.setTextColor(161, 161, 170);
        doc.text(`Page ${pageNum} of ${totalPages}`, pageWidth - 30, pageHeight - 5);
      };

      const addHeading = (text: string, level: 1 | 2 | 3 = 1) => {
        if (level === 1) {
          y += 6;
          doc.setFont("Helvetica", "bold");
          doc.setFontSize(13);
          doc.setTextColor(212, 175, 55); // Gold
          doc.text(text.toUpperCase(), 15, y);
          y += 3;
          // Accent line
          doc.setDrawColor(212, 175, 55);
          doc.setLineWidth(0.4);
          doc.line(15, y, pageWidth - 15, y);
          y += 6;
        } else if (level === 2) {
          y += 4;
          doc.setFont("Helvetica", "bold");
          doc.setFontSize(10.5);
          doc.setTextColor(230, 230, 230);
          doc.text(text, 15, y);
          y += 5;
        } else {
          y += 2;
          doc.setFont("Helvetica", "oblique");
          doc.setFontSize(9);
          doc.setTextColor(180, 180, 180);
          doc.text(text, 15, y);
          y += 4;
        }
      };

      const addParagraph = (text: string) => {
        doc.setFont("Helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(50, 50, 50); // High contrast dark text for print
        
        const splitText = doc.splitTextToSize(text, pageWidth - 30);
        for (let i = 0; i < splitText.length; i++) {
          if (y > pageHeight - 22) {
            doc.addPage();
            drawHeaderFooter(doc.getNumberOfPages(), 4);
            y = 25;
            doc.setFont("Helvetica", "normal");
            doc.setFontSize(9);
            doc.setTextColor(50, 50, 50);
          }
          doc.text(splitText[i], 15, y);
          y += 4.2;
        }
        y += 2;
      };

      // PAGE 1: TITLE & EXECUTIVE SUMMARY & PIPELINE FLOW
      doc.setFillColor(20, 20, 23);
      doc.rect(0, 0, pageWidth, 55, "F");

      doc.setFont("Helvetica", "bold");
      doc.setFontSize(20);
      doc.setTextColor(255, 255, 255);
      doc.text("AI AUDIO MASTERING STUDIO", 15, 26);
      
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(212, 175, 55);
      doc.text("TECHNICAL ARCHITECTURE BLUEPRINT & DIGITAL SIGNAL PROCESSING ROADMAP", 15, 33);
      
      doc.setFont("Helvetica", "oblique");
      doc.setFontSize(8);
      doc.setTextColor(161, 161, 170);
      doc.text("Document Ref: ZFM-BP-2026-V1.3 | Lead Engineer: MIX ZERODAY | Date: 2026-08-25", 15, 40);

      y = 65;

      addHeading("1. Executive Summary", 1);
      addParagraph(
        "AI Audio Mastering Studio is an interactive, local-first, full-stack web application designed to execute professional studio-grade audio mastering completely in the browser. By combining high-performance client-side digital signal processing (DSP) via the Web Audio API, parallel client-side Fast Fourier Transform (FFT) analysis, and advanced server-side Gemini AI model orchestration with Intelligent Acoustic Fallbacks, the application matches imported audio signals with pristine acoustic master curves. This local-first paradigm ensures absolute privacy and zero latency."
      );

      addHeading("2. High-Level System Architecture Flow", 1);
      
      doc.setFillColor(245, 245, 247);
      doc.setDrawColor(220, 220, 225);
      doc.setLineWidth(0.3);
      doc.roundedRect(15, y, pageWidth - 30, 30, 2, 2, "FD");
      
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(212, 175, 55);
      doc.text("CORE PIPELINE PIPES & STREAM ROUTING", 18, y + 5.5);
      
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(30, 30, 30);
      doc.text("[1. Input Signal Ingestion] -> WAV/MP3 Decompression into PCM Float32 AudioBuffer Matrix", 22, y + 11);
      doc.text("[2. FFT Scanner & DSP Extraction] -> Dynamic Range (Crest Factor), Bass Energy, Spectral Flux calculation", 22, y + 16);
      doc.text("[3. AI Optimization Loop] -> Gemini AI (with Intelligent DSP Local Fallback) generates precise EQ/Dynamics JSON", 22, y + 21);
      doc.text("[4. Dual Signal Routing] -> Live Real-time Node Monitoring / Offline Render Audio Context WAV/MP4 compilation", 22, y + 26);
      y += 36;

      addHeading("3. Intelligent Signal Analysis & Genre Classifier", 1);
      addParagraph(
        "1. Dynamic Range (Crest Factor in dB): The ratio of peak amplitude to root-mean-square (RMS) level. Values >= 11dB indicate highly dynamic acoustic tracks, while values < 10.5dB indicate high-density compressed genres like Pop, Electronic, or EDM.\n" +
        "2. Sub-Bass & Low End Energy Ratio: Integrates power levels between 20Hz and 120Hz to detect electronic kick or sub-bass foundations.\n" +
        "3. Spectral Flux / Mid-High Centroid: Captures vocal presence and sibilance structures to distinguish voice recordings from full band instruments."
      );

      drawHeaderFooter(1, 4);

      // PAGE 2: DSP SIGNAL CHAIN & MATHEMATICAL MODEL
      doc.addPage();
      y = 25;

      addHeading("4. Detailed Web Audio API DSP Signal Chain Pipeline", 1);
      addParagraph(
        "Mastering requires exact sequential DSP node patching. The application structures a multi-stage physical signal routing mapped as follows:"
      );

      doc.setFillColor(245, 245, 247);
      doc.roundedRect(15, y, pageWidth - 30, 48, 2, 2, "FD");
      
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(212, 175, 55);
      doc.text("DSP ROUTING MAP (WEB AUDIO API NODE GRAPH)", 18, y + 5.5);
      
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(40, 40, 40);
      let graphY = y + 11.5;
      doc.text("[AudioBuffer Source] ---> [Input Gain Staging (-3dB leveling headroom)]", 22, graphY); graphY += 4.5;
      doc.text("        | ---> [Low Cut Filter (Highpass Filter 25-80Hz)]", 22, graphY); graphY += 4.5;
      doc.text("        v", 22, graphY); graphY += 4.5;
      doc.text("[3-Band Parametric EQ (LowShelf, Peaking Mid, HighShelf)] ---> [Dynamics Compressor Node]", 22, graphY); graphY += 4.5;
      doc.text("        | ---> [Makeup Gain Node (+dB)]", 22, graphY); graphY += 4.5;
      doc.text("        v", 22, graphY); graphY += 4.5;
      doc.text("[Brickwall Peak Limiter (Threshold -3dB to 0dB)] ---> [Ceiling Gain Node (-1dB Max Peak)] ---> [Output]", 22, graphY);
      
      y += 54;

      addHeading("Node Processing Specifications", 2);
      addParagraph(
        "- Low Cut Highpass Filter: Cuts subsonic mud (25Hz to 75Hz) using Butterworth 2nd-order response configuration (Q = 0.707).\n" +
        "- 3-Band Parametric EQ: Multi-stage biquad filtering with Low Shelf warmth, Mid Peaking vocal presence, and High Shelf air above 10kHz.\n" +
        "- Dynamics Compressor: Glues elements with soft-knee ratios (1.8 to 2.4), slow attacks (15-40ms), and fast releases (80-150ms).\n" +
        "- Brickwall True-Peak Limiter: Hard-knee infinite-ratio ceiling limiter to strictly secure -1.0dB headroom matching Spotify and Apple Music."
      );

      addHeading("5. Gemini AI Audio Tuning Engine Integration & Fallback Core", 1);
      addParagraph(
        "The server-side proxy endpoint (/api/gemini/analyze) analyzes spectral audio metrics in real time. In the event of network connectivity interruptions or missing cloud credentials, the system automatically engages the Intelligent Acoustic DSP Fallback Engine to guarantee uninterrupted mastering and stem balancing with zero latency."
      );

      drawHeaderFooter(2, 4);

      // PAGE 3: CLOUD INFRASTRUCTURE & AUDIO RENDERING
      doc.addPage();
      y = 25;

      addHeading("6. Cloud Infrastructure & Privacy Design (Firebase & Drive)", 1);
      addParagraph(
        "1. Firebase Firestore: Keeps structured user logs, historic session presets, and mastering statistics securely partitioned per user.\n" +
        "2. Google Drive / Picker Integration: Allows professional producers to load audio stems directly from Google Drive folders and export finalized WAV master files straight back to the cloud."
      );

      addHeading("7. Audio Rendering & MP4 Video Export Engine", 1);
      addParagraph(
        "For distribution, real-time node configurations are compiled into an OfflineAudioContext that renders high-speed 16-bit 44.1kHz Stereo WAV files. For visual promotion, the Canvas Stream MediaRecorder synthesizes 30 FPS video with frame-accurate audio sync to export MP4 and WebM audiogram clips tailored for social media."
      );

      drawHeaderFooter(3, 4);

      // PAGE 4: DAILY ENGINEERING CHANGELOG & SPECIFICATION V1.3
      doc.addPage();
      y = 25;

      addHeading("8. Daily Engineering Changelog & System Updates (Version 1.3)", 1);

      // Metadata box
      doc.setFillColor(245, 245, 247);
      doc.setDrawColor(212, 175, 55);
      doc.setLineWidth(0.4);
      doc.roundedRect(15, y, pageWidth - 30, 22, 2, 2, "FD");

      doc.setFont("Helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(212, 175, 55);
      doc.text("ENGINEERING REPORT METADATA & CERTIFICATION", 18, y + 5.5);

      doc.setFont("Helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(30, 30, 30);
      doc.text("Date & Timestamp: 2026-08-25 09:36:40 (Local Engine Time) / 25 August 2026", 22, y + 11);
      doc.text("Lead Engineer / Architect: MIX ZERODAY (ZERODAY RECORDS / ZFM)", 22, y + 16);
      y += 28;

      addHeading("Comprehensive Summary of Today's System Updates & Fixes", 2);
      addParagraph(
        "1. MP4 Video Crop & Duration Timeline Free Color Customizer:\n" +
        "   - Added interactive real-time color pickers (<input type='color'>, hex input, and 8 quick presets) to freely customize waveform timeline colors, crop highlight selection windows, video canvas gradients, and typography accents.\n" +
        "   - Implemented precise preset cutting intervals (15s Shorts/Stories, 30s TikTok/Reels, 60s Standard, Full Song, and Custom Sliders) with instant audition previewing.\n\n" +
        "2. Harmonized 4-Mode Dynamic Bar Audio Visualizers:\n" +
        "   - Standardized all 4 audiogram visualizer styles into distinct dynamic vertical bar architectures:\n" +
        "     * Style 1: Dynamic Equalizer Bars (แท่งอีควอไลเซอร์ไดนามิกมาตรฐานพร้อมเงาสะท้อน)\n" +
        "     * Style 2: Mirror Symmetrical Double Bars (แท่งคู่สะท้อนสมมาตรขยายบน-ล่าง)\n" +
        "     * Style 3: Dense Harmonic Spectrum Bars + Floating Peak Dots (แท่งสเปกตรัมละเอียด 84 ช่องพร้อมจุดยอดลอย)\n" +
        "     * Style 4: Digital Segmented LED VU-Meter Bars (แท่งไฟแอลอีดีดิจิทัลบล็อก 16 ระดับพร้อมโซนเตือนสีส้ม-แดง)\n\n" +
        "3. User Photo Upload Studio (Removed AI Image Generation):\n" +
        "   - Replaced AI prompt image generation with a dedicated user photo uploader supporting drag-and-drop, PNG/JPG/WEBP/GIF formats, fit modes (Cover, Contain with blur, and 3D Framed Card), and background darkness dimming sliders for optimum typography readability.\n\n" +
        "4. Server API Architecture & Google Gemini 3.8 Flash AI Engine:\n" +
        "   - Pure Google Gemini 3.8 Flash integration across auto-tuning EQ, 4-stem balancing, and lyric transcription with intelligent acoustic DSP fallbacks.\n" +
        "   - Zero external third-party dependencies, providing high-precision and privacy-focused studio mastering.\n\n" +
        "5. Official System Blueprint Specification Version 1.3 Certified by MIX ZERODAY."
      );

      drawHeaderFooter(4, 4);

      // Save PDF
      doc.save("ZERODAY_Audio_Mastering_System_Blueprint_V1.3.pdf");
      setExportSuccess(true);
    } catch (error) {
      console.error("PDF generation failed:", error);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          {/* Backdrop dismiss click */}
          <div className="absolute inset-0 cursor-default" onClick={onClose} />

          {/* Modal Container */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="relative w-full max-w-4xl max-h-[88vh] rounded-2xl border border-[#D4AF37]/30 bg-[#141417]/95 backdrop-blur-2xl shadow-2xl flex flex-col overflow-hidden z-10"
          >
            {/* Header */}
            <div className="p-5 border-b border-[#D4AF37]/20 flex items-center justify-between bg-[#09090B]/90 relative z-10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#09090B] flex items-center justify-center border border-[#D4AF37]/40 shadow-xs">
                  <FileText className="w-5 h-5 text-[#F5D77F] animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-sans text-sm font-bold tracking-widest text-white uppercase">
                      SYSTEM BLUEPRINT SPECIFICATION
                    </h2>
                    <span className="font-mono text-[9px] bg-[#D4AF37]/20 text-[#F5D77F] border border-[#D4AF37]/50 px-2 py-0.5 rounded-full font-bold">
                      VERSION 1.3 UPDATED
                    </span>
                  </div>
                  <p className="font-mono text-[9px] text-[#A1A1AA] uppercase mt-0.5">
                    พิมพ์เขียวทางสถาปัตยกรรมและวิศวกรรมการประมวลผลสัญญาณ • CERTIFIED BY MIX ZERODAY
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={generatePDF}
                  disabled={isExporting}
                  className="px-3 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#F5D77F] text-black font-mono text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer transition-all shadow-xs"
                >
                  <Download className="w-4 h-4" />
                  {isExporting ? "EXPORTING PDF..." : "EXPORT PDF (4 PAGES)"}
                </button>

                <button
                  onClick={onClose}
                  className="p-1.5 rounded-xl bg-[#18181B] border border-white/10 text-[#A1A1AA] hover:text-white hover:bg-[#27272A] cursor-pointer transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Content Body */}
            <div className="p-6 overflow-y-auto space-y-6 text-sm text-[#E4E4E7]">
              
              {/* ─────────────────────────────────────────────────────────────
                  SECTION 8: TODAY'S ENGINEERING CHANGELOG & UPDATES
              ───────────────────────────────────────────────────────────── */}
              <div className="p-5 rounded-2xl border-2 border-[#D4AF37]/60 bg-gradient-to-br from-[#1c1914] via-[#0e0e11] to-[#09090b] shadow-[0_0_25px_rgba(212,175,55,0.15)] space-y-4">
                
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#D4AF37]/30 pb-3">
                  <div className="flex items-center gap-2 text-[#F5D77F] font-bold text-xs uppercase tracking-wider">
                    <CheckCircle className="w-4 h-4 text-[#F5D77F]" />
                    8. สรุปบันทึกการอัปเดตและแก้ทั้งหมดประจำวัน (DAILY CHANGELOG SPECIFICATION V1.3)
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[10px]">
                    <span className="flex items-center gap-1 text-[#A1A1AA]">
                      <Clock className="w-3 h-3 text-[#F5D77F]" />
                      2026-08-25 09:36:40
                    </span>
                    <span className="flex items-center gap-1 text-[#F5D77F] font-black bg-[#09090B] px-2 py-0.5 rounded border border-[#D4AF37]/40">
                      <UserCheck className="w-3 h-3" />
                      MIX ZERODAY
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs">
                  
                  {/* Item 1: MP4 Crop & Color */}
                  <div className="p-3.5 rounded-xl bg-[#141417] border border-white/10 space-y-1.5">
                    <div className="flex items-center gap-2 text-[#F5D77F] font-bold text-[11px]">
                      <Palette className="w-3.5 h-3.5" />
                      1. MP4 VIDEO CROP & DURATION TIMELINE (เลือกสีได้อย่างอิสระ)
                    </div>
                    <p className="text-[11px] text-[#A1A1AA] leading-relaxed font-sans">
                      เพิ่มพาเนล Free Color Customizer พร้อมช่องเลือกสี Native Color Picker, ช่องกรอก Hex Code และชุด Preset 8 เฉดสี สามารถเปลี่ยนสีเส้นไทม์ไลน์, สีกรอบตัดช่วงคลิป, สีพื้นหลัง Gradient และสีตัวหนังสือได้อย่างอิสระ แสดงผลสดบน Canvas ทันที
                    </p>
                  </div>

                  {/* Item 2: 4 Bar Waveforms */}
                  <div className="p-3.5 rounded-xl bg-[#141417] border border-white/10 space-y-1.5">
                    <div className="flex items-center gap-2 text-[#F5D77F] font-bold text-[11px]">
                      <Radio className="w-3.5 h-3.5" />
                      2. คลื่นเสียงแท่งทั้ง 4 แบบ (HARMONIZED BAR VISUALIZERS)
                    </div>
                    <p className="text-[11px] text-[#A1A1AA] leading-relaxed font-sans">
                      ปรับเปลี่ยนคลื่นเสียงทั้ง 4 สไตล์ให้เป็นโครงสร้าง Dynamic Bars ทั้งหมด ประกอบด้วย: 1. Dynamic Equalizer Bars, 2. Mirror Symmetrical Double Bars, 3. Dense Harmonic Spectrum Bars + Floating Peak Dots และ 4. Digital Segmented LED VU-Meter Bars
                    </p>
                  </div>

                  {/* Item 3: User Photo Upload */}
                  <div className="p-3.5 rounded-xl bg-[#141417] border border-white/10 space-y-1.5">
                    <div className="flex items-center gap-2 text-[#F5D77F] font-bold text-[11px]">
                      <ImageIcon className="w-3.5 h-3.5" />
                      3. อัปโหลดรูปตัวเองใส่แทนการเจนภาพ (CUSTOM PHOTO STUDIO)
                    </div>
                    <p className="text-[11px] text-[#A1A1AA] leading-relaxed font-sans">
                      นำโหมด AI Image Generation ออก และพัฒนาพื้นที่ Drag-and-Drop Uploader สำหรับอัปโหลดรูปภาพของผู้ใช้โดยตรง รองรับ PNG, JPG, WEBP พร้อมโหมดจัดสัดส่วนภาพ (Cover, Contain, Framed) และแถบปรับความมืดพื้นหลังเพื่อให้อ่านคลื่นเสียงและตัวหนังสือได้ชัดเจน
                    </p>
                  </div>

                  {/* Item 4: API Key & DSP Fallback */}
                  <div className="p-3.5 rounded-xl bg-[#141417] border border-white/10 space-y-1.5">
                    <div className="flex items-center gap-2 text-[#F5D77F] font-bold text-[11px]">
                      <Cpu className="w-3.5 h-3.5" />
                      4. API KEY DISAMBIGUATION & DSP FALLBACK ENGINE
                    </div>
                    <p className="text-[11px] text-[#A1A1AA] leading-relaxed font-sans">
                      แก้ไขปัญหาการดึงคีย์ API แยกแยะระหว่าง Environment Variable และ Request Headers และอัปเดตโมเดลสู่ gemini-3.8-flash พร้อมระบบสำรอง Intelligent Acoustic DSP Core ทำงานอัตโนมัติเมื่อออฟไลน์
                    </p>
                  </div>

                </div>

                <div className="p-3 rounded-xl bg-[#09090B] border border-[#D4AF37]/30 flex items-center justify-between font-mono text-[10px]">
                  <span className="text-[#A1A1AA]">การลงนามรับรองพิมพ์เขียว (ENGINEERING CERTIFICATION):</span>
                  <span className="text-[#F5D77F] font-black tracking-wider uppercase">APPROVED BY: MIX ZERODAY (CHIEF AUDIO & DSP ARCHITECT)</span>
                </div>

              </div>

              {/* Sections 1 to 4 Original Content */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* Audio Engine block */}
                <div className="p-5 rounded-xl border border-white/10 bg-[#09090B] space-y-4">
                  <div className="flex items-center gap-2 text-[#F5D77F] font-semibold text-xs uppercase tracking-wider">
                    <Sliders className="w-4 h-4" />
                    1. Web Audio API Client-Side Processing
                  </div>
                  <p className="text-xs text-[#A1A1AA] leading-relaxed">
                    ระบบประมวลผลเสียงภายในเบราว์เซอร์ 100% ผ่านโครงสร้าง Web Audio API Node Graph:
                  </p>
                  <ul className="text-xs space-y-2 text-[#A1A1AA] list-disc pl-4 leading-relaxed">
                    <li><strong className="text-white">Low Cut Highpass Filter (25-80Hz):</strong> กรองย่านความถี่ต่ำส่วนเกินและ Sub-bass rumble ที่ทำให้เสียงมัว</li>
                    <li><strong className="text-white">3-Band Parametric EQ:</strong> ปรับแต่งสมดุลย่าน Low Shelf, Mid Peaking และ High Shelf (Air) ได้อย่างอิสระ</li>
                    <li><strong className="text-white">Dynamics Compressor:</strong> ควบคุมช่วงไดนามิกและเพิ่มความกระชับของสัญญาณเสียง</li>
                    <li><strong className="text-white">Brickwall Peak Limiter:</strong> ป้องกันการเกิด Digital Clipping ที่ -1.0dB True Peak</li>
                  </ul>
                </div>

                {/* FFT & Signal Scanning block */}
                <div className="p-5 rounded-xl border border-white/10 bg-[#09090B] space-y-4">
                  <div className="flex items-center gap-2 text-[#F5D77F] font-semibold text-xs uppercase tracking-wider">
                    <GitBranch className="w-4 h-4" />
                    2. FFT Fast Fourier Transform Analysis
                  </div>
                  <p className="text-xs text-[#A1A1AA] leading-relaxed">
                    ระบบสแกนสเปกตรัมและจำแนกลักษณะเสียงเชิงลึก:
                  </p>
                  <ul className="text-xs space-y-2 text-[#A1A1AA] list-disc pl-4 leading-relaxed">
                    <li><strong className="text-white">Crest Factor (Dynamic Range):</strong> คำนวณอัตราส่วนระหว่าง Peak ต่อ RMS เพื่อประเมินความหนาแน่นของเสียง</li>
                    <li><strong className="text-white">Bass Energy Ratio:</strong> วัดระดับพลังงานย่าน Sub-Bass (20-120Hz)</li>
                    <li><strong className="text-white">Spectral Flux & Centroid:</strong> วิเคราะห์ความสว่างของเสียงและเสียงร้อง</li>
                  </ul>
                </div>

                {/* AI Tuning Engine block */}
                <div className="p-5 rounded-xl border border-white/10 bg-[#09090B] space-y-4">
                  <div className="flex items-center gap-2 text-[#F5D77F] font-semibold text-xs uppercase tracking-wider">
                    <Cpu className="w-4 h-4" />
                    3. AI Audio Tuning Engine (Gemini 3.8 Flash)
                  </div>
                  <p className="text-xs text-[#A1A1AA] leading-relaxed">
                    แอปพลิเคชันกำหนดโครงสร้าง prompt เชิงสถิติบวกค่าสเปกตรัมที่สแกนสดจากไฟล์เสียงของผู้ใช้ ส่งผ่านระบบ API ไปยัง Gemini เพื่อวิเคราะห์และคำนวณพารามิเตอร์แต่งเสียง DSP ได้อย่างแม่นยำและรวดเร็วสูงสุด และแปลงผลลัพธ์ผ่านโครงสร้าง JSON Schema เพื่อนำมาเชื่อมเข้ากับคีย์บอร์ดมิกเซอร์สดในทันที
                  </p>
                </div>

                {/* Security and Storage block */}
                <div className="p-5 rounded-xl border border-white/10 bg-[#09090B] space-y-4">
                  <div className="flex items-center gap-2 text-[#F5D77F] font-semibold text-xs uppercase tracking-wider">
                    <Network className="w-4 h-4" />
                    4. Cloud Sync & Security Model
                  </div>
                  <ul className="text-xs space-y-2 text-[#A1A1AA] list-disc pl-4 leading-relaxed">
                    <li><strong className="text-white">Local-First Isolation:</strong> ประมวลผลคลื่นเสียงทั้งหมดบนคอมพิวเตอร์ของคุณเท่านั้น ไม่มีการอัปโหลดไฟล์วิดีโอ/เสียงเข้าเซิร์ฟเวอร์โดยไม่ได้รับอนุญาต</li>
                    <li><strong className="text-white">Firebase Security Rules:</strong> ปกป้องบันทึกประวัติการมิกซ์เสียงและ Presets ของผู้ใช้รายบุคคลผ่านระบบ Identity Token</li>
                    <li><strong className="text-white">Google Workspace & Drive Integration:</strong> นำเข้าเสียงสดและส่งออกผ่าน Google Drive API ภายใต้สิทธิ์ความปลอดภัย OAuth 2.0 ครบวงจร</li>
                  </ul>
                </div>

              </div>

              {/* Complete pipeline block diagram */}
              <div className="p-5 rounded-xl border border-white/10 bg-[#09090B] space-y-3">
                <div className="flex items-center gap-2 text-[#F5D77F] font-semibold text-xs uppercase tracking-wider">
                  <Layers className="w-4 h-4" />
                  Technical Visual Pipeline Diagram (สถาปัตยกรรมการประมวลผลข้อมูล)
                </div>
                <div className="p-4 rounded-lg bg-[#18181B] border border-white/10 overflow-x-auto">
                  <div className="min-w-[650px] font-mono text-[10px] space-y-1.5 text-[#A1A1AA]">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-1 rounded bg-[#D4AF37] text-black border border-[#D4AF37] font-black">WAV / MP3 Input</span>
                      <ArrowRight className="w-3 h-3 text-[#F5D77F]" />
                      <span className="px-2 py-1 rounded bg-[#09090B] text-white border border-white/10">Float32 AudioBuffer Decoding</span>
                      <ArrowRight className="w-3 h-3 text-[#F5D77F]" />
                      <span className="px-2 py-1 rounded bg-[#09090B] text-white border border-white/10">FFT Scanner (Crest, Bass, Mids)</span>
                    </div>
                    <div className="h-6 w-0.5 bg-white/10 ml-16" />
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-1 rounded bg-[#09090B] text-[#F5D77F] border border-[#D4AF37]/40 font-bold">Gemini AI / Acoustic DSP Fallback</span>
                      <span className="text-[#A1A1AA] font-sans italic">&larr; Receives Audio Metrics & returns optimal DSP parameters in JSON</span>
                    </div>
                    <div className="h-6 w-0.5 bg-white/10 ml-16" />
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-1 rounded bg-[#D4AF37] text-black border border-[#D4AF37] font-black">Mastering Preset Match</span>
                      <ArrowRight className="w-3 h-3 text-[#F5D77F]" />
                      <span className="px-2 py-1 rounded bg-[#09090B] text-white border border-white/10">Web Audio Live DSP Graph / Offline Audio Context</span>
                      <ArrowRight className="w-3 h-3 text-[#F5D77F]" />
                      <span className="px-2 py-1 rounded bg-[#09090B] text-white border border-white/10">WAV PCM & MP4 Video Encoder</span>
                    </div>
                  </div>
                </div>
              </div>

            </div>

            {/* Footer / Download Bar */}
            <div className="p-4 border-t border-[#D4AF37]/20 bg-[#09090B] flex flex-col sm:flex-row items-center justify-between gap-4 relative z-10">
              <div className="flex items-center gap-2 font-mono text-[9px] text-[#A1A1AA]">
                <CheckCircle className="w-3 h-3 text-[#F5D77F] animate-pulse" />
                <span>CONFIDENTIAL SYSTEM BLUEPRINT SPECIFICATION - VERSION 1.3 • CERTIFIED BY MIX ZERODAY</span>
              </div>
              <button
                onClick={generatePDF}
                disabled={isExporting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 py-2 px-4 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-xs font-sans font-bold uppercase tracking-wider text-white border border-white/10 hover:border-[#D4AF37]/50 cursor-pointer transition-all"
              >
                <Download className="w-3.5 h-3.5 text-[#F5D77F]" />
                Download Blueprint PDF (4 Pages)
              </button>
            </div>

          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
