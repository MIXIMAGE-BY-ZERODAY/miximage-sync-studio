/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useEffect } from "react";
import { AnalysisResults } from "../types";

interface DspFeatureExtractionProps {
  analysis: AnalysisResults | null;
}

export const DspFeatureExtraction: React.FC<DspFeatureExtractionProps> = ({ analysis }) => {
  const polarCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Draw polar radial frequency plot
  useEffect(() => {
    const canvas = polarCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const center = width / 2;
    const maxR = width * 0.4;

    ctx.clearRect(0, 0, width, height);

    // Background
    ctx.fillStyle = "#09090B";
    ctx.fillRect(0, 0, width, height);

    // Radial rings
    [0.25, 0.5, 0.75, 1.0].forEach((rRatio) => {
      ctx.beginPath();
      ctx.arc(center, center, maxR * rRatio, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(212, 175, 55, 0.25)";
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // Radial spokes
    for (let i = 0; i < 12; i++) {
      const angle = (Math.PI * 2 * i) / 12;
      ctx.beginPath();
      ctx.moveTo(center, center);
      ctx.lineTo(center + maxR * Math.cos(angle), center + maxR * Math.sin(angle));
      ctx.strokeStyle = "rgba(212, 175, 55, 0.15)";
      ctx.stroke();
    }

    // Spectrum polar wave
    ctx.beginPath();
    const pointsCount = 64;
    for (let i = 0; i <= pointsCount; i++) {
      const angle = (Math.PI * 2 * i) / pointsCount;
      // Generate frequency shape based on analysis spectral values if available
      const bassVal = analysis?.spectralEnergy.bass || 0.4;
      const midVal = analysis?.spectralEnergy.mids || 0.5;
      const highVal = analysis?.spectralEnergy.highs || 0.3;

      const noise = Math.sin(i * 0.4) * 0.15 + Math.cos(i * 0.8) * 0.1;
      const factor = (i < pointsCount / 3 ? bassVal : i < (pointsCount * 2) / 3 ? midVal : highVal) + noise;
      const r = Math.max(0.1, Math.min(1.0, factor)) * maxR;

      const x = center + r * Math.cos(angle);
      const y = center + r * Math.sin(angle);

      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    const grad = ctx.createRadialGradient(center, center, 5, center, center, maxR);
    grad.addColorStop(0, "rgba(245, 215, 127, 0.6)");
    grad.addColorStop(0.6, "rgba(212, 175, 55, 0.35)");
    grad.addColorStop(1, "rgba(9, 9, 11, 0.1)");

    ctx.fillStyle = grad;
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#F5D77F";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }, [analysis]);

  return (
    <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#141417]/80 backdrop-blur-xl p-4 space-y-3 shadow-xl">
      <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-2.5">
        <span className="font-mono text-[10px] font-extrabold tracking-widest text-white uppercase flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#F5D77F]"></span>
          2. DSP FEATURE EXTRACTION
        </span>
        <span className="text-[9px] font-mono text-[#D4AF37] font-bold">METRICS</span>
      </div>

      {/* Bullet Metrics */}
      <ul className="font-mono text-[9.5px] text-[#D4D4D8] space-y-1.5 font-medium leading-tight">
        <li className="flex items-center justify-between gap-1.5">
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F5D77F]" />
            <span>ITU-R BS.1770-5 Loudness</span>
          </span>
          <span className="text-[#F5D77F] font-bold">
            {analysis?.lufsIntegrated !== undefined ? `${analysis.lufsIntegrated.toFixed(1)} LUFS` : "READY"}
          </span>
        </li>
        <li className="flex items-center justify-between gap-1.5">
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F5D77F]" />
            <span>EBU 3342 LRA / σ(L_ST)</span>
          </span>
          <span className="text-[#F5D77F] font-bold">
            {analysis?.lra !== undefined
              ? `${analysis.lra.toFixed(1)} LU (σ=${(analysis.shortTermSdLu ?? 0).toFixed(1)})`
              : "READY"}
          </span>
        </li>
        <li className="flex items-center justify-between gap-1.5">
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F5D77F]" />
            <span>8x FIR True Peak (dBTP)</span>
          </span>
          <span className="text-[#F5D77F] font-bold">
            {analysis?.truePeakDb !== undefined ? `${analysis.truePeakDb.toFixed(2)} dBTP` : "READY"}
          </span>
        </li>
        <li className="flex items-center justify-between gap-1.5">
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F5D77F]" />
            <span>ERB Sub-Bass / Bark Margin</span>
          </span>
          <span className="text-[#F5D77F] font-bold">
            {analysis?.subBassErbRatio !== undefined
              ? `${Math.round(analysis.subBassErbRatio * 100)}% / ${(analysis.maskingMarginDb ?? 6).toFixed(1)}dB`
              : "READY"}
          </span>
        </li>
        <li className="flex items-center justify-between gap-1.5">
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F5D77F]" />
            <span>Hybrid Detector Q0.90</span>
          </span>
          <span className="text-[#F5D77F] font-bold">
            {analysis?.hybridDetectorP90Db !== undefined
              ? `${analysis.hybridDetectorP90Db.toFixed(1)} dBFS`
              : "READY"}
          </span>
        </li>
        <li className="flex items-center justify-between gap-1.5">
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F5D77F]" />
            <span>Stereo Corr / M-S Ratio</span>
          </span>
          <span className="text-[#F5D77F] font-bold">
            {analysis?.stereoCorrelation !== undefined
              ? `${analysis.stereoCorrelation.toFixed(2)} / ${(analysis.midSideRatioDb ?? 6).toFixed(1)}dB`
              : "READY"}
          </span>
        </li>
      </ul>

      {/* Polar Graphic */}
      <div className="relative flex justify-center pt-1">
        <canvas ref={polarCanvasRef} width={130} height={130} className="rounded-full bg-[#09090B] border border-[#D4AF37]/35 shadow-[0_0_15px_rgba(212,175,55,0.15)]" />
      </div>
    </div>
  );
};
