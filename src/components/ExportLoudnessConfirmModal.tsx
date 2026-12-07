/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Sliders, AlertTriangle, CheckCircle2, X, Download, ShieldCheck, ArrowRight, Volume2 } from "lucide-react";
import { PlatformId, SampleRate, BitDepth } from "../types";
import { getPlatformTarget } from "../dsp/platforms";

export interface ExportLoudnessConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Fired when user selects "ตกลง" to tune audio according to standard */
  onConfirmTune: () => void;
  /** Fired when user selects to export without tuning (keep original level) */
  onExportAsIs: () => void;
  platformId: PlatformId;
  currentLufs: number;
  currentTruePeak: number;
  selectedBitDepth: BitDepth;
  selectedSampleRate: SampleRate;
  exportFormat: "wav" | "flac";
  fileName?: string;
  isMastering?: boolean;
}

export const ExportLoudnessConfirmModal: React.FC<ExportLoudnessConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirmTune,
  onExportAsIs,
  platformId,
  currentLufs,
  currentTruePeak,
  selectedBitDepth,
  selectedSampleRate,
  exportFormat,
  fileName,
  isMastering = false,
}) => {
  if (!isOpen) return null;

  const spec = getPlatformTarget(platformId);
  const targetLufs = spec.lufs;
  const targetTruePeak = spec.truePeak;

  // Calculate delta: positive means louder than standard
  const delta = Number((currentLufs - targetLufs).toFixed(1));
  const isOver = delta > 0.15;
  const isUnder = delta < -0.15;
  const isCompliant = !isOver && !isUnder;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="relative w-full max-w-lg bg-[#FAF5EC] border-2 border-[#EAE1D3] rounded-3xl shadow-2xl overflow-hidden clay-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        {/* Header Bar */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-[#FFFDF8] via-[#FFF9EF] to-[#FAF5EC] border-b border-[#EAE1D3] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shadow-inner ${
              isOver 
                ? "bg-amber-100 border border-amber-300 text-amber-700" 
                : isUnder 
                ? "bg-sky-100 border border-sky-300 text-sky-700" 
                : "bg-emerald-100 border border-emerald-300 text-emerald-700"
            }`}>
              {isOver ? <AlertTriangle className="w-5 h-5" /> : isUnder ? <Volume2 className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
            </div>
            <div>
              <h3 id="modal-title" className="font-sans text-sm sm:text-base font-black text-[#252A27]">
                ยืนยันการปรับจูนระดับเสียงมาตรฐานก่อนส่งออก
              </h3>
              <p className="text-xs font-semibold text-[#81796E]">
                เป้าหมายแพลตฟอร์ม: {spec.icon} {spec.label} ({spec.short})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#EAE1D3]/50 hover:bg-[#EAE1D3] flex items-center justify-center text-[#51483E] transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-4">
          
          {/* Target vs Measured Comparison Box */}
          <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl bg-[#FFF9EF] border border-[#EAE1D3] clay-sunken">
            <div>
              <div className="text-[11px] font-bold text-[#81796E] uppercase tracking-wider">
                ค่ามาตรฐาน ({spec.short})
              </div>
              <div className="font-mono text-base font-black text-[#252A27] mt-1">
                {targetLufs.toFixed(1)} LUFS
              </div>
              <div className="font-mono text-[11px] font-bold text-[#81796E]">
                True-Peak: {targetTruePeak.toFixed(1)} dBTP
              </div>
            </div>

            <div className="border-l border-[#EAE1D3] pl-3">
              <div className="text-[11px] font-bold text-[#C96B32] uppercase tracking-wider flex items-center justify-between">
                <span>ระดับเสียงปัจจุบัน</span>
                {isOver && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-black">
                    +{delta} dB
                  </span>
                )}
                {isUnder && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-sky-100 text-sky-800 font-black">
                    {delta} dB
                  </span>
                )}
              </div>
              <div className={`font-mono text-base font-black mt-1 ${isOver ? "text-amber-700" : isUnder ? "text-sky-700" : "text-emerald-700"}`}>
                {currentLufs.toFixed(1)} LUFS
              </div>
              <div className="font-mono text-[11px] font-bold text-[#81796E]">
                True-Peak: {currentTruePeak.toFixed(1)} dBTP
              </div>
            </div>
          </div>

          {/* Diagnostic Message */}
          <div className={`p-3.5 rounded-2xl border text-xs leading-relaxed ${
            isOver
              ? "bg-amber-50/90 border-amber-200 text-amber-900"
              : isUnder
              ? "bg-sky-50/90 border-sky-200 text-sky-900"
              : "bg-emerald-50/90 border-emerald-200 text-emerald-900"
          }`}>
            {isOver ? (
              <div className="space-y-1">
                <div className="font-black flex items-center gap-1.5 text-amber-800">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>ตรวจพบระดับเสียงดังเกินมาตรฐาน (+{delta} dB)</span>
                </div>
                <p>
                  เพลงของคุณดังกว่าเกณฑ์มาตรฐานของ {spec.label} อยู่ <strong>{delta} dB</strong> หากส่งออกโดยไม่ปรับจูน แพลตฟอร์มจะใช้ระบบ Normalization ลดความดังลงอัตโนมัติ ซึ่งอาจทำให้เสียงบางลง หรือเกิดการคลิปปิ้ง (True-Peak Clipping) บนลำโพงมือถือ
                </p>
              </div>
            ) : isUnder ? (
              <div className="space-y-1">
                <div className="font-black flex items-center gap-1.5 text-sky-800">
                  <Volume2 className="w-4 h-4 shrink-0" />
                  <span>ระดับเสียงเบากว่ามาตรฐาน ({delta} dB)</span>
                </div>
                <p>
                  เพลงของคุณมีระดับความดังต่ำกว่าเกณฑ์ {spec.label} การเลือกปรับจูนจะช่วยเพิ่มเกน (Gain) และควบคุมไดนามิกให้เสียงพุ่งชัดเจนเต็มประสิทธิภาพ
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                <div className="font-black flex items-center gap-1.5 text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>ระดับเสียงอยู่ในเกณฑ์มาตรฐานสากล</span>
                </div>
                <p>ระดับเสียงและ True-Peak สอดคล้องกับมาตรฐานของ {spec.label} พร้อมสำหรับการส่งออก</p>
              </div>
            )}
          </div>

          {/* Prompt Question & Technical Guarantee */}
          <div className="p-3.5 rounded-2xl bg-[#FFFDF8] border border-[#EAE1D3] space-y-2">
            <div className="text-xs font-black text-[#252A27]">
              ต้องการให้ระบบปรับจูนระดับเสียงเป็นค่ามาตรฐาน ({targetLufs.toFixed(1)} LUFS / {targetTruePeak.toFixed(1)} dBTP) หรือไม่?
            </div>
            <div className="text-[11px] font-medium text-[#81796E] leading-relaxed flex items-start gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#79AD91] shrink-0 mt-0.5" />
              <span>
                <strong>การันตีจูนไฟล์เสียงตามจริง:</strong> ระบบ DSP จะคำนวณปรับแต่ง Gain และประมวลผล 8x True-Peak Brickwall Limiter ลงในข้อมูลเสียง PCM ของไฟล์จริงอย่างแม่นยำ ไม่ใช่เพียงแค่การเปลี่ยนชื่อไฟล์
              </span>
            </div>
            <div className="text-[11px] font-mono text-[#81796E] pt-1 border-t border-[#EAE1D3]/70">
              ฟอร์แมต: {exportFormat.toUpperCase()} ({selectedBitDepth}-bit, {selectedSampleRate / 1000} kHz)
              {fileName ? ` • ไฟล์: ${fileName}` : ""}
            </div>
          </div>

        </div>

        {/* Modal Action Buttons */}
        <div className="p-5 sm:p-6 bg-[#FAF5EC] border-t border-[#EAE1D3] space-y-2.5">
          {/* 1. Primary "ตกลง" Button */}
          <button
            type="button"
            onClick={onConfirmTune}
            disabled={isMastering}
            className="w-full py-3.5 px-4 rounded-2xl clay-btn text-white font-black text-sm shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98] disabled:opacity-50"
          >
            <Sliders className="w-4 h-4" />
            <span>ตกลง (ปรับจูนตามมาตรฐานจริง & ส่งออก)</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {/* 2. Secondary Cancel & As-Is Options */}
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-[#81796E] hover:text-[#252A27] hover:bg-[#EAE1D3]/40 transition-colors cursor-pointer"
            >
              ยกเลิก
            </button>

            <button
              type="button"
              onClick={onExportAsIs}
              disabled={isMastering}
              className="px-4 py-2 rounded-xl text-xs font-bold text-[#C96B32] hover:text-[#F28C35] hover:bg-orange-50 transition-colors cursor-pointer"
            >
              ส่งออกตามค่าปัจจุบัน (ไม่ปรับจูน)
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
