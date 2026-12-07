/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { X, Key, Shield, Eye, EyeOff, Check, ExternalLink, Sparkles, Cpu, Layers } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  geminiApiKey?: string;
  bedrockApiKey?: string;
  aiProvider?: string;
  bedrockModel?: string;
  onSaveKeys: (keys: { 
    gemini: string;
    bedrock: string;
    provider: string;
    bedrockModel: string;
  }) => void;
}

export const DEFAULT_BEDROCK_KEY = "";

export function ApiKeyModal({ 
  isOpen, 
  onClose, 
  geminiApiKey = "", 
  bedrockApiKey = DEFAULT_BEDROCK_KEY,
  aiProvider = "bedrock",
  bedrockModel = "deepseek.v3.2",
  onSaveKeys 
}: ApiKeyModalProps) {
  const [activeProvider, setActiveProvider] = useState<"bedrock" | "gemini">(aiProvider as "bedrock" | "gemini");
  const [bedrockKeyInput, setBedrockKeyInput] = useState(bedrockApiKey || DEFAULT_BEDROCK_KEY);
  const [selectedBedrockModel, setSelectedBedrockModel] = useState(bedrockModel || "deepseek.v3.2");
  const [geminiKeyInput, setGeminiKeyInput] = useState(geminiApiKey);
  const [showKey, setShowKey] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveKeys({
      gemini: geminiKeyInput.trim(),
      bedrock: bedrockKeyInput.trim(),
      provider: activeProvider,
      bedrockModel: selectedBedrockModel
    });
    setShowSuccess(true);
    setTimeout(() => {
      setShowSuccess(false);
      onClose();
    }, 1000);
  };

  const handleResetDefaults = () => {
    setBedrockKeyInput(DEFAULT_BEDROCK_KEY);
    setSelectedBedrockModel("deepseek.v3.2");
    setActiveProvider("bedrock");
    onSaveKeys({
      gemini: geminiKeyInput.trim(),
      bedrock: DEFAULT_BEDROCK_KEY,
      provider: "bedrock",
      bedrockModel: "deepseek.v3.2"
    });
    setShowSuccess(true);
    setTimeout(() => {
      setShowSuccess(false);
      onClose();
    }, 800);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          {/* Backdrop click dismiss */}
          <div className="absolute inset-0 cursor-default" onClick={onClose} />

          {/* Modal Container */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            className="relative w-full max-w-lg max-h-[90vh] rounded-2xl border border-[#D4AF37]/30 bg-[#141417]/95 backdrop-blur-2xl shadow-2xl flex flex-col overflow-hidden z-10"
          >
            {/* Header */}
            <div className="p-5 border-b border-[#D4AF37]/20 flex items-center justify-between bg-[#09090B]/90 relative z-10 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#09090B] flex items-center justify-center border border-[#D4AF37]/40 shadow-xs">
                  <Key className="w-5 h-5 text-[#F5D77F]" />
                </div>
                <div>
                  <h2 className="font-sans text-xs font-bold tracking-widest text-white uppercase flex items-center gap-2">
                    AI MASTERING & TUNING ENGINE
                  </h2>
                  <p className="font-mono text-[9px] text-[#A1A1AA] uppercase mt-0.5">
                    เลือกและกำหนดค่า AI โมเดลสำหรับการคำนวณเสียงระดับสตูดิโอ
                  </p>
                </div>
              </div>

              <button
                onClick={onClose}
                className="w-8 h-8 rounded-lg flex items-center justify-center border border-white/10 hover:border-[#D4AF37]/50 text-[#A1A1AA] hover:text-white bg-[#09090B] cursor-pointer transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Content Form */}
            <form onSubmit={handleSave} className="p-5 space-y-4 font-sans text-sm bg-transparent overflow-y-auto flex-1 custom-scrollbar">
              
              {/* Provider Selection Tabs */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#F5D77F]" />
                  เลือกค่าย AI หลัก (AI Engine Provider)
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#09090B] border border-white/10 font-mono text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveProvider("bedrock")}
                    className={`py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                      activeProvider === "bedrock"
                        ? "bg-[#D4AF37] text-black shadow-xs"
                        : "text-[#A1A1AA] hover:text-white"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    AWS Bedrock (แนะนำ)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveProvider("gemini")}
                    className={`py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                      activeProvider === "gemini"
                        ? "bg-[#D4AF37] text-black shadow-xs"
                        : "text-[#A1A1AA] hover:text-white"
                    }`}
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    Google Gemini
                  </button>
                </div>
              </div>

              {/* AWS Bedrock Configuration (when active) */}
              {activeProvider === "bedrock" && (
                <div className="p-4 rounded-xl bg-gradient-to-br from-[#2A2312]/40 to-[#09090B] border border-[#D4AF37]/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#F5D77F]" />
                      <span className="font-sans text-xs font-bold text-white tracking-wide">
                        AWS Bedrock Mantle Gateway
                      </span>
                    </div>
                    <span className="text-[9px] font-mono font-bold text-[#F5D77F] bg-[#D4AF37]/15 px-2 py-0.5 rounded-full border border-[#D4AF37]/30">
                      CORS Natively Enabled
                    </span>
                  </div>

                  {/* Bedrock Model Dropdown */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-mono font-bold text-[#A1A1AA] block">
                      โมเดลที่ต้องการใช้งาน (Model):
                    </label>
                    <select
                      value={selectedBedrockModel}
                      onChange={(e) => setSelectedBedrockModel(e.target.value)}
                      className="w-full bg-[#18181B] border border-white/10 rounded-lg py-2 px-3 text-xs text-white focus:outline-none focus:border-[#D4AF37] font-mono"
                    >
                      <option value="deepseek.v3.2">deepseek.v3.2 (แนะนำสูงสุด: ละเอียด แม่นยำระดับโปร)</option>
                      <option value="openai.gpt-oss-120b">openai.gpt-oss-120b (OpenAI Open-weights 120B)</option>
                      <option value="xai.grok-4.3">xai.grok-4.3 (xAI Grok 4.3 Reasoning)</option>
                      <option value="qwen.qwen3-coder-480b-a35b-instruct">qwen.qwen3-coder-480b (ยักษ์ใหญ่ 480B DSP)</option>
                      <option value="moonshotai.kimi-k2.5">moonshotai.kimi-k2.5 (Deep Reasoning)</option>
                      <option value="minimax.minimax-m2.5">minimax.minimax-m2.5</option>
                      <option value="mistral.mistral-large-3-675b-instruct">mistral.mistral-large-3-675b</option>
                    </select>
                  </div>

                  {/* Bedrock Mantle API Key */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-mono font-bold text-[#A1A1AA] block">
                      Bedrock Mantle API Bearer Key:
                    </label>
                    <div className="relative">
                      <input
                        type={showKey ? "text" : "password"}
                        value={bedrockKeyInput}
                        onChange={(e) => setBedrockKeyInput(e.target.value)}
                        placeholder="ABSKTWFudGxl..."
                        className="w-full bg-[#18181B] border border-white/10 rounded-xl py-2 pl-3 pr-10 text-xs text-white focus:outline-none focus:border-[#D4AF37] font-mono placeholder:text-zinc-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowKey(!showKey)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-[#F5D77F] cursor-pointer"
                      >
                        {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Google Gemini Configuration (when active) */}
              {activeProvider === "gemini" && (
                <div className="p-4 rounded-xl bg-gradient-to-br from-[#2A2312]/40 to-[#09090B] border border-[#D4AF37]/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#F5D77F]" />
                      <span className="font-sans text-xs font-bold text-white tracking-wide">
                        Google Gemini 3.8 Flash
                      </span>
                    </div>
                    <a
                      href="https://aistudio.google.com/app/apikey"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] font-mono text-[#F5D77F] hover:underline flex items-center gap-1"
                    >
                      รับ API Key ฟรี <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-mono font-bold text-[#A1A1AA] block">
                      Google Gemini API Key:
                    </label>
                    <div className="relative">
                      <input
                        type={showKey ? "text" : "password"}
                        value={geminiKeyInput}
                        onChange={(e) => setGeminiKeyInput(e.target.value)}
                        placeholder="AIzaSy..."
                        className="w-full bg-[#18181B] border border-white/10 rounded-xl py-2 pl-3 pr-10 text-xs text-white focus:outline-none focus:border-[#D4AF37] font-mono placeholder:text-zinc-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowKey(!showKey)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-[#F5D77F] cursor-pointer"
                      >
                        {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Status or Success Notification */}
              {showSuccess ? (
                <motion.div
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-3 rounded-xl border border-[#D4AF37]/40 bg-[#09090B] flex items-center gap-2 text-xs text-[#F5D77F] font-semibold"
                >
                  <Check className="w-4 h-4 text-[#F5D77F] shrink-0" />
                  <span>บันทึกการตั้งค่า AI Engine สำเร็จแล้ว!</span>
                </motion.div>
              ) : (
                <div className="p-3 rounded-xl border border-[#D4AF37]/20 bg-[#09090B] space-y-1">
                  <div className="flex items-center gap-2 text-[#F5D77F] text-[10px] font-bold uppercase tracking-wider">
                    <Shield className="w-3.5 h-3.5" />
                    <span>ZERO-LEAK DIRECT CONNECTION</span>
                  </div>
                  <p className="text-[10px] text-[#A1A1AA] leading-relaxed">
                    API Key ของคุณถูกจัดเก็บในเครื่องเบราว์เซอร์อย่างปลอดภัย พร้อมระบบ Fallback สู่ Acoustic DSP Core เสมอ
                  </p>
                </div>
              )}

              {/* Footer Buttons */}
              <div className="pt-2 flex items-center justify-between gap-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="px-3 py-2 rounded-xl text-xs font-mono text-[#A1A1AA] hover:text-white hover:bg-white/5 cursor-pointer transition-all"
                >
                  คืนค่าเริ่มต้น (Default Bedrock)
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-[#A1A1AA] hover:text-white bg-[#18181B] hover:bg-[#27272A] cursor-pointer transition-all"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl text-xs font-bold text-black bg-gradient-to-r from-[#D4AF37] via-[#F5D77F] to-[#AA820A] hover:scale-105 active:scale-95 cursor-pointer transition-all shadow-md"
                  >
                    บันทึกการตั้งค่า
                  </button>
                </div>
              </div>

            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
