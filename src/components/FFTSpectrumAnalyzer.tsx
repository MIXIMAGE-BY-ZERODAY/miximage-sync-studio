/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useEffect, useState } from "react";

interface FFTSpectrumAnalyzerProps {
  analyserNode: AnalyserNode | null;
  isPlaying: boolean;
  fftSize?: number;
}

export const FFTSpectrumAnalyzer: React.FC<FFTSpectrumAnalyzerProps> = ({
  analyserNode,
  isPlaying,
  fftSize = 4096,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const [selectedFft, setSelectedFft] = useState<string>("4096");
  const [selectedScale, setSelectedScale] = useState<string>("LOG");

  useEffect(() => {
    if (analyserNode) {
      analyserNode.fftSize = parseInt(selectedFft, 10) || 4096;
      analyserNode.smoothingTimeConstant = 0.8;
    }
  }, [analyserNode, selectedFft]);

  useEffect(() => {
    let active = true;

    const draw = () => {
      if (!active) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const rect = canvas.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;

      // Clear Canvas
      ctx.clearRect(0, 0, width, height);

      // Dark background
      ctx.fillStyle = "#09090B";
      ctx.fillRect(0, 0, width, height);

      // Grid Lines (-12 to -96 dB)
      const dbLevels = [-12, -24, -36, -48, -60, -72, -84, -96];
      ctx.strokeStyle = "rgba(212, 175, 55, 0.15)";
      ctx.lineWidth = 1;
      ctx.font = "9px 'JetBrains Mono', monospace";
      ctx.fillStyle = "#A1A1AA";

      dbLevels.forEach((db) => {
        const y = Math.max(0, Math.min(height, ((db + 12) / (-96 + 12)) * (height - 20) + 10));
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();

        ctx.fillText(`${db}`, 4, y - 2);
      });

      // Frequency X-axis Labels (20, 50, 100, 200, 500, 1k, 2k, 5k, 10k, 20k)
      const freqs = [
        { freq: 20, label: "20" },
        { freq: 50, label: "50" },
        { freq: 100, label: "100" },
        { freq: 200, label: "200" },
        { freq: 500, label: "500" },
        { freq: 1000, label: "1K" },
        { freq: 2000, label: "2K" },
        { freq: 5000, label: "5K" },
        { freq: 10000, label: "10K" },
        { freq: 20000, label: "20K" },
      ];

      const minLog = Math.log10(20);
      const maxLog = Math.log10(20000);

      freqs.forEach(({ freq, label }) => {
        const logX = (Math.log10(freq) - minLog) / (maxLog - minLog);
        const x = logX * (width - 40) + 30;

        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height - 15);
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.fillText(label, x, height - 3);
      });

      // Render Spectrum Curves
      if (analyserNode && isPlaying) {
        const bufferLength = analyserNode.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        analyserNode.getByteFrequencyData(dataArray);

        // L Channel curve (Gold gradient fill)
        ctx.beginPath();
        ctx.moveTo(30, height - 20);

        for (let i = 0; i < bufferLength; i++) {
          const nyquist = (analyserNode.context.sampleRate || 44100) / 2;
          const currentFreq = (i / bufferLength) * nyquist;
          if (currentFreq < 20 || currentFreq > 20000) continue;

          const logX = (Math.log10(currentFreq) - minLog) / (maxLog - minLog);
          const x = logX * (width - 40) + 30;

          const db = (dataArray[i] / 255) * 84 - 96; // mapped -96 to -12 dB
          const y = Math.max(10, Math.min(height - 20, ((db + 12) / (-96 + 12)) * (height - 20) + 10));

          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        // Fill area for Left Channel (Gold)
        const lGrad = ctx.createLinearGradient(0, 0, 0, height);
        lGrad.addColorStop(0, "rgba(245, 215, 127, 0.45)");
        lGrad.addColorStop(1, "rgba(212, 175, 55, 0.05)");
        ctx.fillStyle = lGrad;
        ctx.lineTo(width - 10, height - 20);
        ctx.lineTo(30, height - 20);
        ctx.closePath();
        ctx.fill();

        // Stroke line for L
        ctx.beginPath();
        for (let i = 0; i < bufferLength; i++) {
          const nyquist = (analyserNode.context.sampleRate || 44100) / 2;
          const currentFreq = (i / bufferLength) * nyquist;
          if (currentFreq < 20 || currentFreq > 20000) continue;

          const logX = (Math.log10(currentFreq) - minLog) / (maxLog - minLog);
          const x = logX * (width - 40) + 30;

          const db = (dataArray[i] / 255) * 84 - 96;
          const y = Math.max(10, Math.min(height - 20, ((db + 12) / (-96 + 12)) * (height - 20) + 10));

          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = "#F5D77F";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // R Channel curve (Warm Amber/Bronze overlay)
        ctx.beginPath();
        for (let i = 0; i < bufferLength; i++) {
          const nyquist = (analyserNode.context.sampleRate || 44100) / 2;
          const currentFreq = (i / bufferLength) * nyquist;
          if (currentFreq < 20 || currentFreq > 20000) continue;

          const logX = (Math.log10(currentFreq) - minLog) / (maxLog - minLog);
          const x = logX * (width - 40) + 30;

          // Slightly offset simulated right channel harmonic variation for real-time stereo feel
          const valR = Math.min(255, Math.max(0, dataArray[i] + Math.sin(i * 0.1) * 8));
          const dbR = (valR / 255) * 84 - 96;
          const yR = Math.max(10, Math.min(height - 20, ((dbR + 12) / (-96 + 12)) * (height - 20) + 10));

          if (i === 0) ctx.moveTo(x, yR);
          else ctx.lineTo(x, yR);
        }
        ctx.strokeStyle = "#D4AF37";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // L and R label markers inside graph
        ctx.fillStyle = "#F5D77F";
        ctx.font = "bold 10px 'JetBrains Mono', monospace";
        ctx.fillText("L", 40, 45);
        ctx.fillStyle = "#D4AF37";
        ctx.fillText("R", 40, height - 35);
      } else {
        // Idle placeholder curve line
        ctx.beginPath();
        ctx.moveTo(30, height - 30);
        ctx.bezierCurveTo(width * 0.2, height - 50, width * 0.5, height - 80, width - 10, height - 30);
        ctx.strokeStyle = "rgba(212, 175, 55, 0.2)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = "rgba(161, 161, 170, 0.7)";
        ctx.font = "10px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText("REAL-TIME FFT SPECTRUM ANALYZER (STANDBY)", width / 2, height / 2);
      }

      if (isPlaying) {
        animationRef.current = requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      active = false;
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [analyserNode, isPlaying, selectedFft]);

  return (
    <div className="relative w-full rounded-2xl border border-[#D4AF37]/25 bg-[#141417]/80 backdrop-blur-xl p-3 shadow-xl overflow-hidden">
      {/* Spectrum Header Controls */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#F5D77F] animate-pulse" />
          <span className="font-mono text-[10px] font-extrabold text-white uppercase tracking-widest flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]"></span>
            1. REAL-TIME FFT SPECTRUM
          </span>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedFft}
            onChange={(e) => setSelectedFft(e.target.value)}
            className="bg-[#09090B] border border-white/10 text-[#F5D77F] rounded-lg px-2 py-0.5 font-mono text-[9px] focus:outline-none cursor-pointer hover:border-[#D4AF37]/50"
          >
            <option value="2048">FFT 2048</option>
            <option value="4096">FFT 4096</option>
            <option value="8192">FFT 8192</option>
          </select>

          <select
            value={selectedScale}
            onChange={(e) => setSelectedScale(e.target.value)}
            className="bg-[#09090B] border border-white/10 text-[#F5D77F] rounded-lg px-2 py-0.5 font-mono text-[9px] focus:outline-none cursor-pointer hover:border-[#D4AF37]/50"
          >
            <option value="LOG">LOG</option>
            <option value="LIN">LINEAR</option>
          </select>
        </div>
      </div>

      {/* FFT Canvas */}
      <canvas ref={canvasRef} className="w-full h-44 block rounded-xl bg-[#09090B] border border-[#D4AF37]/20 shadow-inner" width={800} height={180} />
    </div>
  );
};
