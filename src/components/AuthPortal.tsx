/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { 
  ShieldCheck, 
  User as UserIcon, 
  Key, 
  Lock, 
  Sparkles, 
  ArrowRight, 
  CheckCircle2, 
  AlertCircle, 
  HelpCircle, 
  RefreshCw,
  Sliders,
  AudioLines,
  Zap,
  Music
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { registerUser, loginUser, resetPassword, UserAccount, saveLocalUser, hashPassword } from "../lib/firebase";

interface AuthPortalProps {
  onLoginSuccess: (user: UserAccount) => void;
}

type AuthMode = "login" | "register" | "forgot";

export const AuthPortal: React.FC<AuthPortalProps> = ({ onLoginSuccess }) => {
  const [mode, setMode] = useState<AuthMode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [securityAnswer, setSecurityAnswer] = useState("");
  
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const resetFormState = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleModeChange = (newMode: AuthMode) => {
    setMode(newMode);
    resetFormState();
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFormState();

    const cleanUser = username.trim();
    if (!cleanUser) {
      setErrorMsg("กรุณากรอกชื่อผู้ใช้ภาษาอังกฤษ");
      return;
    }

    if (cleanUser.length < 4) {
      setErrorMsg("ชื่อผู้ใช้ต้องมีอย่างน้อย 4 ตัวอักษร");
      return;
    }

    if (!/^[a-zA-Z0-9_-]+$/.test(cleanUser)) {
      setErrorMsg("ชื่อผู้ใช้ต้องประกอบด้วยตัวอักษรภาษาอังกฤษ ตัวเลข (a-z, A-Z, 0-9) หรือขีดล่างเท่านั้น");
      return;
    }

    if (mode === "login") {
      if (!password || password.length < 4) {
        setErrorMsg("กรุณากรอกรหัสผ่านอย่างน้อย 4 ตัวอักษร");
        return;
      }

      setLoading(true);
      try {
        const user = await loginUser(cleanUser, password);
        setSuccessMsg(`ยินดีต้อนรับกลับคุณ ${user.displayName || user.username}!`);
        setTimeout(() => {
          onLoginSuccess(user);
        }, 500);
      } catch (err: any) {
        setErrorMsg(err.message || "เกิดข้อผิดพลาดในการเข้าสู่ระบบ");
      } finally {
        setLoading(false);
      }
    } else if (mode === "register") {
      if (!password || password.length < 4) {
        setErrorMsg("รหัสผ่านต้องมีความยาวอย่างน้อย 4 ตัวอักษร");
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg("รหัสผ่านยืนยันไม่ตรงกัน กรุณาตรวจสอบอีกครั้ง");
        return;
      }

      setLoading(true);
      try {
        const user = await registerUser(
          cleanUser, 
          password, 
          "คำใบ้กู้คืนรหัสผ่าน", 
          securityAnswer.trim() || "zeroday"
        );
        setSuccessMsg("สมัครสมาชิกและบันทึกลง Firebase เรียบร้อยแล้ว! กำลังเข้าสู่ระบบ...");
        setTimeout(() => {
          onLoginSuccess(user);
        }, 800);
      } catch (err: any) {
        setErrorMsg(err.message || "เกิดข้อผิดพลาดในการสมัครสมาชิก");
      } finally {
        setLoading(false);
      }
    } else if (mode === "forgot") {
      if (!securityAnswer) {
        setErrorMsg("กรุณากรอกคำตอบความปลอดภัยเพื่อยืนยันตัวตน (ค่าเริ่มต้นคือ zeroday)");
        return;
      }
      if (!password || password.length < 4) {
        setErrorMsg("รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 4 ตัวอักษร");
        return;
      }

      setLoading(true);
      try {
        const user = await resetPassword(cleanUser, securityAnswer, password);
        setSuccessMsg("รีเซ็ตรหัสผ่านสำเร็จเรียบร้อย! สามารถเข้าสู่ระบบด้วยรหัสผ่านใหม่ได้ทันที");
        setTimeout(() => {
          setMode("login");
          setPassword("");
          setConfirmPassword("");
          setSecurityAnswer("");
        }, 1200);
      } catch (err: any) {
        setErrorMsg(err.message || "การรีเซ็ตรหัสผ่านไม่สำเร็จ");
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="zpa-auth min-h-screen bg-[#09090B] text-white flex flex-col justify-between items-center relative p-4 sm:p-6 selection:bg-[#D4AF37]/30 selection:text-[#F5D77F] overflow-x-hidden">
      {/* Ambient background glows */}
      <div className="fixed top-[-10%] left-[20%] w-[600px] h-[600px] bg-[#D4AF37]/10 rounded-full blur-[150px] pointer-events-none -z-10" />
      <div className="fixed bottom-[-10%] right-[20%] w-[500px] h-[500px] bg-[#AA820A]/10 rounded-full blur-[160px] pointer-events-none -z-10" />

      {/* Top Brand Bar */}
      <header className="w-full max-w-5xl flex items-center justify-between py-4 border-b border-[#D4AF37]/15">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F5D77F] via-[#D4AF37] to-[#18181B] p-[1.5px] shadow-[0_0_20px_rgba(212,175,55,0.3)] flex items-center justify-center">
            <div className="w-full h-full bg-[#09090B] rounded-[9px] flex flex-col items-center justify-center border border-[#D4AF37]/40">
              <span className="font-mono font-black text-xs text-[#F5D77F]">ZFM</span>
              <span className="font-mono text-[6px] text-[#D4AF37] font-bold">PRO</span>
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-sans font-black text-base text-white tracking-wide">ZeroDay</span>
              <span className="font-mono text-[10px] font-black text-[#F5D77F] bg-[#D4AF37]/15 px-2 py-0.5 rounded border border-[#D4AF37]/40">
                ZFM STUDIO
              </span>
            </div>
            <p className="font-mono text-[8px] tracking-wider text-[#A1A1AA] uppercase">
              AI AUDIO MASTERING & DSP ENGINE
            </p>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2 font-mono text-[10px] text-[#A1A1AA] bg-[#141417]/80 px-3 py-1.5 rounded-lg border border-[#D4AF37]/20">
          <ShieldCheck className="w-3.5 h-3.5 text-[#F5D77F]" />
          <span>FIREBASE CLOUD FIRESTORE AUTH</span>
        </div>
      </header>

      {/* Main Authentication Box */}
      <main className="w-full max-w-md my-auto py-8">
        <div className="bg-[#141417]/95 border border-[#D4AF37]/30 rounded-2xl p-6 sm:p-8 shadow-[0_15px_50px_rgba(0,0,0,0.8)] backdrop-blur-xl relative overflow-hidden">
          {/* Top Gold Accent Line */}
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent" />

          {/* Heading */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 mb-3 text-[#F5D77F]">
              {mode === "login" && <Lock className="w-6 h-6" />}
              {mode === "register" && <UserIcon className="w-6 h-6" />}
              {mode === "forgot" && <Key className="w-6 h-6" />}
            </div>
            <h1 className="text-xl font-bold text-white tracking-wide">
              {mode === "login" && "เข้าสู่ระบบสตูดิโอ (Sign In)"}
              {mode === "register" && "สมัครสมาชิกใหม่ (Register)"}
              {mode === "forgot" && "กู้คืนรหัสผ่าน (Reset Password)"}
            </h1>
            <p className="text-xs text-[#A1A1AA] mt-1">
              {mode === "login" && "กรอกชื่อผู้ใช้ภาษาอังกฤษและรหัสผ่านเพื่อเข้าใช้งาน"}
              {mode === "register" && "ไม่ต้องใช้อีเมล — ใช้เพียงชื่อผู้ใช้และรหัสผ่าน 4 ตัวขึ้นไป"}
              {mode === "forgot" && "กรอกชื่อผู้ใช้และคำตอบความปลอดภัยเพื่อตั้งรหัสผ่านใหม่"}
            </p>
          </div>

          {/* Mode Switch Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#09090B] rounded-xl border border-[#27272A] mb-6 font-mono text-xs">
            <button
              type="button"
              onClick={() => handleModeChange("login")}
              className={`py-2 rounded-lg font-bold transition-all ${
                mode === "login" 
                  ? "bg-[#D4AF37] text-black shadow-md" 
                  : "text-[#A1A1AA] hover:text-white"
              }`}
            >
              เข้าสู่ระบบ
            </button>
            <button
              type="button"
              onClick={() => handleModeChange("register")}
              className={`py-2 rounded-lg font-bold transition-all ${
                mode === "register" 
                  ? "bg-[#D4AF37] text-black shadow-md" 
                  : "text-[#A1A1AA] hover:text-white"
              }`}
            >
              สมัครสมาชิก
            </button>
            <button
              type="button"
              onClick={() => handleModeChange("forgot")}
              className={`py-2 rounded-lg font-bold transition-all ${
                mode === "forgot" 
                  ? "bg-[#D4AF37] text-black shadow-md" 
                  : "text-[#A1A1AA] hover:text-white"
              }`}
            >
              ลืมรหัส
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {/* Username Input */}
            <div>
              <label className="block text-xs font-mono text-[#D4AF37] mb-1.5 uppercase font-bold">
                ชื่อผู้ใช้ภาษาอังกฤษ (Username) *
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#A1A1AA]">
                  <UserIcon className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="เช่น mixzeroday (4 ตัวอักษรขึ้นไป)"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))}
                  className="w-full bg-[#09090B] border border-[#27272A] focus:border-[#D4AF37] rounded-xl pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-[#52525B] focus:outline-none focus:ring-1 focus:ring-[#D4AF37] transition-all font-mono"
                />
              </div>
              <p className="text-[10px] text-[#71717A] mt-1">
                อนุญาตเฉพาะตัวอักษร a-z, 0-9 และ _ หรือ - (ขั้นต่ำ 4 ตัว)
              </p>
            </div>

            {/* Security Answer (Forgot Mode or Register Hint) */}
            {mode === "forgot" && (
              <div>
                <label className="block text-xs font-mono text-[#D4AF37] mb-1.5 uppercase font-bold">
                  คำตอบยืนยันตัวตน (Security Answer) *
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#A1A1AA]">
                    <HelpCircle className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="ใส่คำตอบที่เคยตั้งไว้ (หรือใส่ zeroday)"
                    value={securityAnswer}
                    onChange={(e) => setSecurityAnswer(e.target.value)}
                    className="w-full bg-[#09090B] border border-[#27272A] focus:border-[#D4AF37] rounded-xl pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-[#52525B] focus:outline-none focus:ring-1 focus:ring-[#D4AF37] transition-all"
                  />
                </div>
              </div>
            )}

            {/* Optional Security Question / Answer during registration */}
            {mode === "register" && (
              <div>
                <label className="block text-xs font-mono text-[#A1A1AA] mb-1.5 uppercase">
                  คำตอบลับสำหรับกู้รหัสผ่าน (Security Key)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#A1A1AA]">
                    <Key className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    placeholder="เช่น zeroday หรือคำตอบที่คุณจำได้"
                    value={securityAnswer}
                    onChange={(e) => setSecurityAnswer(e.target.value)}
                    className="w-full bg-[#09090B] border border-[#27272A] focus:border-[#D4AF37] rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder:text-[#52525B] focus:outline-none focus:ring-1 focus:ring-[#D4AF37] transition-all"
                  />
                </div>
              </div>
            )}

            {/* Password Input */}
            <div>
              <label className="block text-xs font-mono text-[#D4AF37] mb-1.5 uppercase font-bold">
                {mode === "forgot" ? "รหัสผ่านใหม่ (New Password) *" : "รหัสผ่าน (Password) *"}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#A1A1AA]">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type="password"
                  required
                  placeholder="รหัสผ่านอย่างน้อย 4 ตัวอักษร"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-[#09090B] border border-[#27272A] focus:border-[#D4AF37] rounded-xl pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-[#52525B] focus:outline-none focus:ring-1 focus:ring-[#D4AF37] transition-all"
                />
              </div>
            </div>

            {/* Confirm Password Input (Register only) */}
            {mode === "register" && (
              <div>
                <label className="block text-xs font-mono text-[#D4AF37] mb-1.5 uppercase font-bold">
                  ยืนยันรหัสผ่าน (Confirm Password) *
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#A1A1AA]">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type="password"
                    required
                    placeholder="พิมพ์รหัสผ่านซ้ำอีกครั้ง"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full bg-[#09090B] border border-[#27272A] focus:border-[#D4AF37] rounded-xl pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-[#52525B] focus:outline-none focus:ring-1 focus:ring-[#D4AF37] transition-all"
                  />
                </div>
              </div>
            )}

            {/* Feedback Messages */}
            <AnimatePresence>
              {errorMsg && (
                <motion.div 
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="p-3 bg-red-950/40 border border-red-500/40 rounded-xl flex items-start gap-2.5 text-xs text-red-200"
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </motion.div>
              )}

              {successMsg && (
                <motion.div 
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="p-3 bg-emerald-950/40 border border-emerald-500/40 rounded-xl flex items-start gap-2.5 text-xs text-emerald-200"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Action Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] via-[#F5D77F] to-[#AA820A] text-black font-bold font-mono text-sm tracking-wider uppercase hover:opacity-95 active:scale-[0.99] transition-all shadow-[0_0_20px_rgba(212,175,55,0.35)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-black" />
                  <span>กำลังดำเนินการ...</span>
                </>
              ) : (
                <>
                  {mode === "login" && "เข้าสู่ระบบ (Sign In)"}
                  {mode === "register" && "สมัครสมาชิก (Register User)"}
                  {mode === "forgot" && "ยืนยันตั้งรหัสผ่านใหม่ (Reset Password)"}
                  <ArrowRight className="w-4 h-4 text-black" />
                </>
              )}
            </button>
          </form>

          {/* Fast Quick Demo Login */}
          <div className="mt-6 pt-5 border-t border-[#27272A] flex items-center justify-between text-xs text-[#A1A1AA]">
            <span>ต้องการทดลองใช้งานทันที?</span>
            <button
              type="button"
              onClick={() => {
                setUsername("guest_producer");
                setPassword("1234");
                setLoading(true);
                resetFormState();
                try {
                  const guestUser: UserAccount = {
                    userId: "usr_guest_producer",
                    username: "guest_producer",
                    displayName: "Guest Producer",
                    passwordHash: hashPassword("1234"),
                    securityQuestion: "Guest Access",
                    securityAnswer: "zeroday",
                    createdAt: new Date().toISOString(),
                    lastLoginAt: new Date().toISOString()
                  };
                  saveLocalUser(guestUser);
                  setSuccessMsg("เข้าสู่ระบบในโหมด Guest สำเร็จ!");
                  setTimeout(() => {
                    onLoginSuccess(guestUser);
                  }, 300);
                } catch (e: any) {
                  setErrorMsg(e.message);
                } finally {
                  setLoading(false);
                }
              }}
              className="font-mono text-[#F5D77F] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Zap className="w-3 h-3 text-[#F5D77F]" />
              <span>เข้าใช้งานโหมด Guest</span>
            </button>
          </div>
        </div>
      </main>

      {/* Footer Info */}
      <footer className="w-full max-w-5xl py-4 border-t border-[#D4AF37]/15 flex flex-col sm:flex-row items-center justify-between text-[11px] font-mono text-[#71717A] gap-2">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>OFFLINE LOCAL VAULT & FIRESTORE HYBRID READY</span>
        </div>
        <div>
          <span>ZERODAY RECORDS & ZFM MASTERING ENGINE • 2026</span>
        </div>
      </footer>
    </div>
  );
};
