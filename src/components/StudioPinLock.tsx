/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from "react";
import { Lock, Unlock, ShieldCheck, Sparkles, Delete, Zap, Music, CheckCircle2 } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface StudioPinLockProps {
  onUnlock: () => void;
  requiredPin?: string; // Default: "144990"
}

export const StudioPinLock: React.FC<StudioPinLockProps> = ({
  onUnlock,
  requiredPin = "144990",
}) => {
  const [pin, setPin] = useState<string>("");
  const [isError, setIsError] = useState<boolean>(false);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [rememberDevice, setRememberDevice] = useState<boolean>(true);

  const handleDigit = useCallback(
    (digit: string) => {
      if (isSuccess) return;
      setIsError(false);

      setPin((prevPin) => {
        if (prevPin.length >= 6) return prevPin;
        const nextPin = prevPin + digit;

        if (nextPin.length === 6) {
          if (nextPin === requiredPin) {
            setIsSuccess(true);
            if (rememberDevice) {
              localStorage.setItem("zfm_pin_unlocked", "true");
              localStorage.setItem("zfm_last_unlock_time", Date.now().toString());
            } else {
              sessionStorage.setItem("zfm_pin_unlocked", "true");
            }
            setTimeout(() => {
              onUnlock();
            }, 500);
          } else {
            setIsError(true);
            setTimeout(() => {
              setPin("");
              setIsError(false);
            }, 800);
          }
        }
        return nextPin;
      });
    },
    [requiredPin, rememberDevice, isSuccess, onUnlock]
  );

  const handleBackspace = useCallback(() => {
    if (isSuccess) return;
    setIsError(false);
    setPin((prev) => prev.slice(0, -1));
  }, [isSuccess]);

  const handleClear = useCallback(() => {
    if (isSuccess) return;
    setIsError(false);
    setPin("");
  }, [isSuccess]);

  // Physical Keyboard Listener (Type 144990 directly on PC)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key >= "0" && e.key <= "9") {
        handleDigit(e.key);
      } else if (e.key === "Backspace") {
        handleBackspace();
      } else if (e.key === "Escape" || e.key === "Delete") {
        handleClear();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleDigit, handleBackspace, handleClear]);

  return (
    <div className="min-h-screen bg-[#09090B] text-white flex flex-col justify-between items-center relative p-4 sm:p-6 selection:bg-[#D4AF37]/30 selection:text-[#F5D77F] overflow-x-hidden">
      {/* Ambient background glows */}
      <div className="fixed top-[-10%] left-[20%] w-[600px] h-[600px] bg-[#D4AF37]/10 rounded-full blur-[150px] pointer-events-none -z-10" />
      <div className="fixed bottom-[-10%] right-[20%] w-[500px] h-[500px] bg-[#AA820A]/10 rounded-full blur-[160px] pointer-events-none -z-10" />

      {/* Top Header Badge */}
      <div className="w-full max-w-md pt-4 sm:pt-8 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F5D77F] via-[#D4AF37] to-[#18181B] p-[1.5px] shadow-[0_0_20px_rgba(212,175,55,0.3)]">
            <div className="w-full h-full bg-[#09090B] rounded-[10px] flex items-center justify-center">
              <span className="font-mono font-black text-xs text-[#F5D77F]">ZFM</span>
            </div>
          </div>
          <div>
            <span className="font-mono text-xs font-black tracking-wider text-white">ZERODAY</span>
            <span className="font-mono text-[9px] text-[#F5D77F] block -mt-0.5">STUDIO MASTER</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#141417] border border-[#D4AF37]/30 font-mono text-[9px] text-[#F5D77F]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#F5D77F]" />
          <span>PERSONAL VAULT</span>
        </div>
      </div>

      {/* Main PIN Vault Card */}
      <div className="w-full max-w-sm my-auto py-6 flex flex-col items-center">
        {/* Animated Lock Icon */}
        <motion.div
          animate={{
            scale: isSuccess ? [1, 1.15, 1] : isError ? [1, 0.95, 1.05, 1] : 1,
            rotate: isError ? [-6, 6, -4, 4, 0] : 0,
          }}
          transition={{ duration: 0.4 }}
          className={`w-18 h-18 rounded-3xl p-0.5 mb-6 flex items-center justify-center shadow-2xl transition-all duration-300 ${
            isSuccess
              ? "bg-gradient-to-br from-[#22C55E] to-[#16A34A] shadow-[0_0_35px_rgba(34,197,94,0.4)]"
              : isError
              ? "bg-gradient-to-br from-rose-500 to-red-700 shadow-[0_0_35px_rgba(244,63,94,0.4)]"
              : "bg-gradient-to-br from-[#F5D77F] via-[#D4AF37] to-[#18181B] shadow-[0_0_35px_rgba(212,175,55,0.3)]"
          }`}
        >
          <div className="w-full h-full bg-[#09090B] rounded-[22px] flex items-center justify-center">
            {isSuccess ? (
              <Unlock className="w-8 h-8 text-[#22C55E]" />
            ) : (
              <Lock className={`w-8 h-8 ${isError ? "text-rose-400" : "text-[#F5D77F]"}`} />
            )}
          </div>
        </motion.div>

        {/* Title & Prompt */}
        <h2 className="font-mono text-base font-extrabold text-white uppercase tracking-widest text-center">
          ENTER STUDIO PASSCODE
        </h2>
        <p className="font-sans text-xs text-[#A1A1AA] text-center mt-1 mb-6">
          กรอกรหัส PIN 6 หลักเพื่อปลดล็อคสตูดิโอส่วนตัว
        </p>

        {/* 6 Digit Dot Indicators */}
        <motion.div
          animate={{
            x: isError ? [-12, 12, -8, 8, -4, 4, 0] : 0,
          }}
          transition={{ duration: 0.45 }}
          className="flex items-center gap-3.5 mb-7"
        >
          {Array.from({ length: 6 }).map((_, idx) => {
            const isFilled = idx < pin.length;
            return (
              <div
                key={idx}
                className={`w-4 h-4 rounded-full transition-all duration-200 flex items-center justify-center ${
                  isSuccess
                    ? "bg-[#22C55E] shadow-[0_0_12px_rgba(34,197,94,0.8)] scale-110"
                    : isError
                    ? "bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.8)] scale-95"
                    : isFilled
                    ? "bg-[#F5D77F] shadow-[0_0_14px_rgba(245,215,127,0.7)] scale-110"
                    : "bg-[#18181C] border-2 border-white/20"
                }`}
              />
            );
          })}
        </motion.div>

        {/* Status Message */}
        <div className="h-6 mb-4 flex items-center justify-center font-mono text-xs text-center">
          <AnimatePresence mode="wait">
            {isError && (
              <motion.span
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="text-rose-400 font-bold"
              >
                รหัส PIN ไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง
              </motion.span>
            )}
            {isSuccess && (
              <motion.span
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="text-[#22C55E] font-bold flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                รหัสถูกต้อง ยินดีต้อนรับเข้าสู่สตูดิโอ...
              </motion.span>
            )}
            {!isError && !isSuccess && (
              <span className="text-[#71717A] text-[11px]">
                {pin.length === 0 ? "สามารถพิมพ์เลขจากคีย์บอร์ดได้ทันที" : `กรอกแล้ว ${pin.length} / 6 หลัก`}
              </span>
            )}
          </AnimatePresence>
        </div>

        {/* 3x4 Tactile Keypad */}
        <div className="grid grid-cols-3 gap-3 w-full max-w-[280px]">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => handleDigit(num)}
              className="h-14 rounded-2xl bg-[#141417]/90 hover:bg-[#1C1C22] active:bg-[#D4AF37]/20 border border-white/10 hover:border-[#D4AF37]/40 text-white active:text-[#F5D77F] font-mono text-xl font-bold flex items-center justify-center transition-all cursor-pointer shadow-sm active:scale-95 select-none"
            >
              {num}
            </button>
          ))}

          {/* Bottom row: Clear, 0, Backspace */}
          <button
            type="button"
            onClick={handleClear}
            className="h-14 rounded-2xl bg-[#141417]/50 hover:bg-[#1C1C22] active:bg-rose-500/20 border border-white/5 hover:border-rose-400/30 text-[#A1A1AA] hover:text-white font-mono text-xs font-bold flex items-center justify-center transition-all cursor-pointer select-none active:scale-95"
          >
            CLEAR
          </button>

          <button
            type="button"
            onClick={() => handleDigit("0")}
            className="h-14 rounded-2xl bg-[#141417]/90 hover:bg-[#1C1C22] active:bg-[#D4AF37]/20 border border-white/10 hover:border-[#D4AF37]/40 text-white active:text-[#F5D77F] font-mono text-xl font-bold flex items-center justify-center transition-all cursor-pointer shadow-sm active:scale-95 select-none"
          >
            0
          </button>

          <button
            type="button"
            onClick={handleBackspace}
            className="h-14 rounded-2xl bg-[#141417]/50 hover:bg-[#1C1C22] active:bg-amber-500/20 border border-white/5 hover:border-amber-400/30 text-[#A1A1AA] hover:text-white font-mono flex items-center justify-center transition-all cursor-pointer select-none active:scale-95"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        {/* Remember Device Toggle */}
        <label className="mt-6 flex items-center gap-2.5 text-xs text-[#A1A1AA] cursor-pointer select-none hover:text-white transition-colors">
          <input
            type="checkbox"
            checked={rememberDevice}
            onChange={(e) => setRememberDevice(e.target.checked)}
            className="rounded bg-[#141417] border-white/20 text-[#D4AF37] focus:ring-[#D4AF37] cursor-pointer"
          />
          <span>จดจำการปลดล็อคบนอุปกรณ์นี้ (Remember Me)</span>
        </label>
      </div>

      {/* Footer Info */}
      <div className="w-full max-w-md pb-4 text-center font-mono text-[10px] text-[#52525B]">
        <span>ZERODAY AUDIO MASTERING PRO & MEDIA DOWNLOADER</span>
        <span className="block text-[9px] mt-0.5 text-[#3F3F46]">
          Protected Personal Environment • Sinc 44.1k/48k DSP Engine
        </span>
      </div>
    </div>
  );
};
