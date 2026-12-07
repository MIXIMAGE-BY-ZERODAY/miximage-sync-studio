/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { 
  Upload, 
  Sliders, 
  Headphones, 
  Download, 
  CheckCircle2, 
  Loader2, 
  AlertTriangle, 
  Save, 
  Sparkles,
  RefreshCw,
  Info
} from "lucide-react";
import { StudioTab } from "./HeaderNav";
import { ClayIcon } from "./ClayIcon";

export type WorkflowStep = 1 | 2 | 3 | 4;

export type SystemLifecycleStatus = 
  | "idle" 
  | "loading" 
  | "analyzing" 
  | "processing" 
  | "ready" 
  | "error";

interface WorkflowStepperBarProps {
  activeTab: StudioTab;
  currentStep: WorkflowStep;
  systemStatus: SystemLifecycleStatus;
  statusMessage?: string;
  errorMessage?: string | null;
  errorRecoveryHint?: string | null;
  errorActionHint?: string | null;
  onClearError?: () => void;
  onStepClick?: (step: WorkflowStep) => void;
  lastSavedTime?: string;
  hasUnsavedChanges?: boolean;
  onSaveNow?: () => void;
  onLoadDemoTrack?: () => void;
}

export const WorkflowStepperBar: React.FC<WorkflowStepperBarProps> = ({
  activeTab,
  currentStep,
  systemStatus,
  statusMessage,
  errorMessage,
  errorRecoveryHint,
  onClearError,
  onStepClick,
  lastSavedTime = "เมื่อสักครู่",
  hasUnsavedChanges = false,
  onSaveNow,
  onLoadDemoTrack,
}) => {
  // Studio theme color mapping
  const getThemeColors = () => {
    if (activeTab === "art") {
      return {
        activeBg: "bg-[#A995DE] text-white border-[#A995DE] shadow-xs",
        completedBg: "bg-[#F7F4FD] text-[#6F58B0] border-[#DDD3F5]",
        badgeBg: "bg-[#F7F4FD] text-[#6F58B0] border-[#DDD3F5]",
        dotColor: "bg-[#A995DE]",
        connectorActive: "bg-[#A995DE]",
      };
    }
    if (activeTab === "subtitles") {
      return {
        activeBg: "bg-[#79AD91] text-white border-[#79AD91] shadow-xs",
        completedBg: "bg-[#F2F8F4] text-[#4A7A61] border-[#C6E1D2]",
        badgeBg: "bg-[#F2F8F4] text-[#4A7A61] border-[#C6E1D2]",
        dotColor: "bg-[#79AD91]",
        connectorActive: "bg-[#79AD91]",
      };
    }
    return {
      activeBg: "bg-[#F28C35] text-white border-[#F28C35] shadow-xs",
      completedBg: "bg-[#FFF5EA] text-[#C96B32] border-[#FBD0A6]",
      badgeBg: "bg-[#FFF5EA] text-[#C96B32] border-[#FBD0A6]",
      dotColor: "bg-[#F28C35]",
      connectorActive: "bg-[#F28C35]",
    };
  };

  const theme = getThemeColors();

  const steps = [
    {
      num: 1 as const,
      title: "1. เพิ่มไฟล์",
      sub: activeTab === "subtitles" ? "อัปโหลดเสียง / เนื้อร้อง" : "เลือกไฟล์เสียงต้นฉบับ",
      icon: Upload,
      clayName: "import",
    },
    {
      num: 2 as const,
      title: "2. ปรับแต่ง",
      sub:
        activeTab === "art"
          ? "เลือกสัดส่วน & สไตล์ภาพ"
          : activeTab === "subtitles"
          ? "แก้ไขเนื้อร้อง & แปลภาษา"
          : "ตั้งค่า AI DSP & เป้าหมาย LUFS",
      icon: Sliders,
      clayName: "mastering",
    },
    {
      num: 3 as const,
      title: "3. ตรวจตัวอย่าง",
      sub:
        activeTab === "art"
          ? "ดูพรีวิววิดีโอ & ไทม์ไลน์"
          : activeTab === "subtitles"
          ? "เช็กซิงก์เวลา & ซับไตเติล"
          : "เทียบเสียงต้นฉบับ vs ปรับแล้ว",
      icon: Headphones,
      clayName: "audio",
    },
    {
      num: 4 as const,
      title: "4. ส่งออก",
      sub:
        activeTab === "art"
          ? "เรนเดอร์ MP4 4K / 1080p"
          : activeTab === "subtitles"
          ? "ดาวน์โหลด SRT / LRC / ZIP"
          : "ดาวน์โหลด WAV / FLAC มาสเตอร์",
      icon: Download,
      clayName: "export",
    },
  ];

  // System status label & styling
  const renderStatusPill = () => {
    switch (systemStatus) {
      case "loading":
        return (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FFF9EB] border border-[#FCE09B] text-[#9E6618] text-xs font-semibold shadow-2xs">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EFA937]" />
            <span>{statusMessage || "กำลังโหลดไฟล์เสียงเข้าสู่หน่วยความจำ..."}</span>
          </div>
        );
      case "analyzing":
        return (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FFF5EA] border border-[#FBD0A6] text-[#A9531C] text-xs font-semibold shadow-2xs">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F28C35]" />
            <span>{statusMessage || "กำลังวิเคราะห์คลื่นความถี่และวัดค่าความดัง (ITU-R BS.1770-5)..."}</span>
          </div>
        );
      case "processing":
        return (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F7F4FD] border border-[#DDD3F5] text-[#58468C] text-xs font-semibold shadow-2xs">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8A73CC]" />
            <span>{statusMessage || "กำลังประมวลผลสัญญาณเสียงและเรนเดอร์ไฟล์..."}</span>
          </div>
        );
      case "error":
        return (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FFF3F1] border border-[#FCC7BE] text-[#A33B2F] text-xs font-semibold shadow-2xs">
            <ClayIcon name="warning" size={16} tone="coral" />
            <span>พบข้อผิดพลาดในการประมวลผล</span>
          </div>
        );
      case "ready":
        return (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F0F8F3] border border-[#BCE2CA] text-[#31704C] text-xs font-semibold shadow-2xs">
            <ClayIcon name="success" size={16} tone="mint" />
            <span>{statusMessage || "สถานะระบบ: พร้อมตรวจสอบตัวอย่างและส่งออกไฟล์"}</span>
          </div>
        );
      default:
        return (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FAF5EC] border border-[#DED3C3] text-slate-700 text-xs font-medium shadow-2xs">
            <Info className="w-3.5 h-3.5 text-slate-500" />
            <span>{statusMessage || "สถานะระบบ: รอเพิ่มไฟล์เสียง หรือกดโหลดแทร็กตัวอย่างเพื่อเริ่มงาน"}</span>
          </div>
        );
    }
  };

  return (
    <div className="space-y-3">
      {/* Main Workflow Stepper Card */}
      <div className="bg-[#FFFCF6] border border-[#DED3C3] rounded-2xl p-3.5 sm:px-5 shadow-xs clay-card flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-4">
        
        {/* Left: 4-Step Progress Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1">
          {steps.map((s) => {
            const isCompleted = currentStep > s.num;
            const isCurrent = currentStep === s.num;

            return (
              <button
                key={s.num}
                type="button"
                onClick={() => onStepClick?.(s.num)}
                className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  isCurrent
                    ? theme.activeBg
                    : isCompleted
                    ? theme.completedBg
                    : "bg-[#FAF5EC] hover:bg-[#FFF9EF] text-slate-600 border-[#DED3C3]"
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold ${
                    isCurrent
                      ? "bg-white/25 text-white"
                      : isCompleted
                      ? "bg-white text-emerald-600 shadow-2xs"
                      : "bg-white text-slate-400 border border-[#DED3C3]"
                  }`}
                >
                  {isCompleted ? <ClayIcon name="success" size={16} tone="mint" /> : <ClayIcon name={s.clayName} size={16} />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className={`text-xs font-bold truncate ${isCurrent ? "text-white" : isCompleted ? "text-slate-900" : "text-slate-700"}`}>
                      {s.title}
                    </span>
                    {isCurrent && (
                      <span className="px-1.5 py-0.2 rounded bg-white/25 text-[9px] font-mono uppercase tracking-wider text-white font-bold">
                        กำลังทำ
                      </span>
                    )}
                  </div>
                  <span className={`block text-[11px] truncate ${isCurrent ? "text-white/90" : "text-slate-500"}`}>
                    {s.sub}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: System Status & Auto-Save Guard */}
        <div className="flex flex-wrap items-center justify-between xl:justify-end gap-2.5 pt-2 xl:pt-0 border-t xl:border-t-0 xl:border-l border-[#DED3C3] xl:pl-4 shrink-0">
          {renderStatusPill()}

          <button
            type="button"
            onClick={onSaveNow}
            title="คลิกเพื่อบันทึกสถานะโปรเจกต์ลงเครื่องทันที"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all cursor-pointer shadow-2xs ${
              hasUnsavedChanges
                ? "bg-[#FFF9EB] border-[#FCE09B] text-[#9E6618] hover:bg-[#FEF0CC]"
                : "bg-[#FAF5EC] border-[#DED3C3] text-slate-700 hover:bg-[#FFF9EF] hover:text-slate-900"
            }`}
          >
            <Save className={`w-3.5 h-3.5 ${hasUnsavedChanges ? "text-[#EFA937]" : "text-[#4FA673]"}`} />
            <span>
              {hasUnsavedChanges ? "กำลังบันทึกอัตโนมัติ..." : `บันทึกอัตโนมัติแล้ว (${lastSavedTime})`}
            </span>
          </button>
        </div>

      </div>

      {/* Actionable Error Banner (Shown only when an error occurs) */}
      {errorMessage && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-rose-100 text-rose-600 shrink-0 mt-0.5">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-rose-900">
                เกิดข้อผิดพลาด: {errorMessage}
              </h4>
              <p className="text-xs text-rose-700 leading-relaxed">
                <strong>วิธีแก้ไข:</strong>{" "}
                {errorRecoveryHint ||
                  "กรุณาตรวจสอบว่าไฟล์เสียงเป็นนามสกุล .WAV, .MP3, .FLAC หรือ .M4A ที่สมบูรณ์และไม่เสียหาย หรือทดลองใช้ไฟล์เสียงตัวอย่างของระบบ"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onLoadDemoTrack && (
              <button
                type="button"
                onClick={() => {
                  onClearError?.();
                  onLoadDemoTrack();
                }}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>ใช้แทร็กตัวอย่างแทน</span>
              </button>
            )}
            {onClearError && (
              <button
                type="button"
                onClick={onClearError}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all cursor-pointer"
              >
                รับทราบ / ลองใหม่
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
