/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useEffect } from "react";

interface AudioVisualizerProps {
  originalBuffer: AudioBuffer | null;
  masteredBuffer: AudioBuffer | null;
  analyserNode: AnalyserNode | null;
  isPlaying: boolean;
  isPlayingMastered: boolean;
  currentTime: number;
  duration: number;
  onSeek?: (time: number) => void;
}

// Helper to extract envelope points
const getEnvelope = (buffer: AudioBuffer, pointsCount: number) => {
  const data = buffer.getChannelData(0); // View mono/left channel
  const step = Math.floor(data.length / pointsCount);
  const envelope: number[] = [];
  
  for (let i = 0; i < pointsCount; i++) {
    const start = i * step;
    let max = 0;
    for (let j = 0; j < step; j++) {
      const val = Math.abs(data[start + j] || 0);
      if (val > max) max = val;
    }
    envelope.push(max);
  }
  return envelope;
};

export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({
  originalBuffer,
  masteredBuffer,
  analyserNode,
  isPlaying,
  isPlayingMastered,
  currentTime,
  duration,
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationRef = useRef<number | null>(null);
  
  // High performance interpolation refs to achieve true screen refresh-rate smoothness
  const lastUpdateTimeRef = useRef<number>(currentTime);
  const lastUpdateTimestampRef = useRef<number>(performance.now());

  // Envelope cache refs (Prevents heavy array slicing at 120+ fps)
  const originalEnvelopeRef = useRef<number[]>([]);
  const masteredEnvelopeRef = useRef<number[]>([]);
  const cachedPointsCountRef = useRef<number>(0);
  const cachedOriginalBufferRef = useRef<AudioBuffer | null>(null);
  const cachedMasteredBufferRef = useRef<AudioBuffer | null>(null);

  // Recalculate and cache envelopes when buffers or canvas width change
  const updateEnvelopes = (pointsCount: number) => {
    if (pointsCount <= 0) return;
    
    const bufferChanged = 
      cachedOriginalBufferRef.current !== originalBuffer || 
      cachedMasteredBufferRef.current !== masteredBuffer;

    if (cachedPointsCountRef.current === pointsCount && !bufferChanged && originalEnvelopeRef.current.length > 0) {
      return; // Already cached
    }

    if (originalBuffer) {
      originalEnvelopeRef.current = getEnvelope(originalBuffer, pointsCount);
    } else {
      originalEnvelopeRef.current = [];
    }

    if (masteredBuffer) {
      masteredEnvelopeRef.current = getEnvelope(masteredBuffer, pointsCount);
    } else {
      masteredEnvelopeRef.current = [];
    }

    cachedPointsCountRef.current = pointsCount;
    cachedOriginalBufferRef.current = originalBuffer;
    cachedMasteredBufferRef.current = masteredBuffer;
  };

  // High-performance Frame drawing function
  const drawFrame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;

    // Clear canvas
    ctx.clearRect(0, 0, width, height);

    // Background styling
    const bgGradient = ctx.createLinearGradient(0, 0, 0, height);
    bgGradient.addColorStop(0, "#141417");
    bgGradient.addColorStop(1, "#09090B");
    ctx.fillStyle = bgGradient;
    ctx.fillRect(0, 0, width, height);

    // Draw grid lines for a clean technical look
    ctx.strokeStyle = "rgba(212, 175, 55, 0.12)";
    ctx.lineWidth = 1;
    for (let x = 0; x < width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += 20) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    if (!originalBuffer) {
      // Draw idle placeholder
      ctx.fillStyle = "#A1A1AA";
      ctx.font = "11px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("READY TO MASTER - DROP AUDIO FILE", width / 2, height / 2);
      return;
    }

    // Ensure envelopes are cached for current points count
    const pointsCount = Math.floor(width);
    updateEnvelopes(pointsCount);

    const originalEnv = originalEnvelopeRef.current;
    const masteredEnv = masteredEnvelopeRef.current;

    // Render Original Waveform (Silver Titanium / Muted Gold)
    const originalGradient = ctx.createLinearGradient(0, 0, width, 0);
    if (masteredBuffer) {
      originalGradient.addColorStop(0, "rgba(161, 161, 170, 0.25)");
      originalGradient.addColorStop(0.5, "rgba(161, 161, 170, 0.35)");
      originalGradient.addColorStop(1, "rgba(161, 161, 170, 0.25)");
    } else {
      originalGradient.addColorStop(0, "rgba(212, 175, 55, 0.4)");
      originalGradient.addColorStop(0.5, "rgba(245, 215, 127, 0.7)");
      originalGradient.addColorStop(1, "rgba(212, 175, 55, 0.4)");
    }

    ctx.lineWidth = 1.5;
    ctx.strokeStyle = originalGradient;
    ctx.beginPath();
    for (let i = 0; i < pointsCount; i++) {
      const amp = originalEnv[i] || 0;
      const x = i;
      const h = amp * (height * 0.7);
      ctx.moveTo(x, height / 2 - h / 2);
      ctx.lineTo(x, height / 2 + h / 2);
    }
    ctx.stroke();

    // Render Mastered Waveform overlay (Champagne Gold radiant gradient)
    if (masteredBuffer && masteredEnv.length > 0) {
      const masteredGradient = ctx.createLinearGradient(0, 0, width, 0);
      masteredGradient.addColorStop(0, "rgba(212, 175, 55, 0.9)");
      masteredGradient.addColorStop(0.3, "rgba(245, 215, 127, 1.0)");
      masteredGradient.addColorStop(0.7, "rgba(255, 246, 214, 0.95)");
      masteredGradient.addColorStop(1, "rgba(212, 175, 55, 0.9)");

      ctx.lineWidth = 1.5;
      ctx.strokeStyle = masteredGradient;
      ctx.beginPath();
      for (let i = 0; i < pointsCount; i++) {
        const amp = masteredEnv[i] || 0;
        const x = i;
        const h = amp * (height * 0.7);
        ctx.moveTo(x, height / 2 - h / 2);
        ctx.lineTo(x, height / 2 + h / 2);
      }
      ctx.stroke();
    }

    // Real-time Live Spectrum Overlay (Gold radiant harmonics)
    if (isPlaying && analyserNode) {
      const bufferLength = analyserNode.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      analyserNode.getByteFrequencyData(dataArray);

      const barWidth = (width / bufferLength) * 1.5;
      let x = 0;

      // Create vertical gradients for the live overlay outside the loop for high performance
      const liveBottomGrad = ctx.createLinearGradient(0, height, 0, height * 0.65);
      liveBottomGrad.addColorStop(0, "rgba(212, 175, 55, 0.45)");
      liveBottomGrad.addColorStop(0.5, "rgba(245, 215, 127, 0.25)");
      liveBottomGrad.addColorStop(1, "rgba(255, 246, 214, 0.0)");

      const liveTopGrad = ctx.createLinearGradient(0, 0, 0, height * 0.14);
      liveTopGrad.addColorStop(0, "rgba(245, 215, 127, 0.3)");
      liveTopGrad.addColorStop(1, "rgba(212, 175, 55, 0.0)");

      for (let i = 0; i < bufferLength; i++) {
        const value = dataArray[i];
        const percent = value / 255;
        const barHeight = percent * (height * 0.35);

        // Draw bottom-up spectrum bars
        ctx.fillStyle = liveBottomGrad;
        ctx.fillRect(x, height - barHeight, barWidth - 1, barHeight);
        
        // Subtle mirror reflection at the top
        ctx.fillStyle = liveTopGrad;
        ctx.fillRect(x, 0, barWidth - 1, barHeight * 0.4);

        x += barWidth;
      }
    }

    // Playhead line
    if (duration > 0) {
      // Interpolate smooth real-time playhead
      let smoothTime = lastUpdateTimeRef.current;
      if (isPlaying) {
        const elapsedRealTime = (performance.now() - lastUpdateTimestampRef.current) / 1000;
        smoothTime = lastUpdateTimeRef.current + elapsedRealTime;
      }
      if (smoothTime > duration) smoothTime = duration;
      if (smoothTime < 0) smoothTime = 0;

      const playheadX = (smoothTime / duration) * width;
      
      // Draw dynamic visual indicator bar
      const glowGrad = ctx.createLinearGradient(playheadX, 0, playheadX, height);
      glowGrad.addColorStop(0, "rgba(212, 175, 55, 0.0)");
      glowGrad.addColorStop(0.5, "rgba(245, 215, 127, 0.12)");
      glowGrad.addColorStop(1, "rgba(212, 175, 55, 0.0)");
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, 0, playheadX, height);

      // Vertical marker line
      ctx.strokeStyle = "#F5D77F";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(playheadX, 0);
      ctx.lineTo(playheadX, height);
      ctx.stroke();

      // Playhead handle
      ctx.fillStyle = "#F5D77F";
      ctx.beginPath();
      ctx.arc(playheadX, 4, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  // Sync state tracking and force immediate redraw on seeks
  useEffect(() => {
    lastUpdateTimeRef.current = currentTime;
    lastUpdateTimestampRef.current = performance.now();
    
    // If not actively playing, force a single frame render to make seeking responsive
    if (!isPlaying) {
      drawFrame();
    }
  }, [currentTime, isPlaying]);

  // Set up high performance animation frame loop
  useEffect(() => {
    let active = true;

    const renderLoop = () => {
      if (!active) return;
      drawFrame();
      
      // Keep requesting frames only while actively playing (at 120Hz/144Hz screen refresh rate)
      if (isPlaying) {
        animationRef.current = requestAnimationFrame(renderLoop);
      }
    };

    if (isPlaying) {
      animationRef.current = requestAnimationFrame(renderLoop);
    } else {
      drawFrame(); // Draw a single static frame
    }

    return () => {
      active = false;
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [isPlaying, originalBuffer, masteredBuffer, analyserNode, isPlayingMastered, duration]);

  // Set up canvas DPI-aware sizing on mount and window resize
  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      
      const targetWidth = Math.floor(rect.width * dpr);
      const targetHeight = Math.floor(rect.height * dpr);
      
      // Update dimensions only when actually changed to prevent resetting canvas memory buffers
      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        ctx.resetTransform();
        ctx.scale(dpr, dpr);
      }
      
      drawFrame();
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    
    // Slight timeout handle to cover dynamic layout shifts
    const layoutShiftTimeout = setTimeout(handleResize, 100);

    return () => {
      window.removeEventListener("resize", handleResize);
      clearTimeout(layoutShiftTimeout);
    };
  }, [originalBuffer, masteredBuffer]);

  // Click-to-seek handler
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!originalBuffer || !onSeek || duration === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const newPercent = clickX / rect.width;
    const targetTime = newPercent * duration;
    onSeek(Math.max(0, Math.min(duration, targetTime)));
  };

  return (
    <div className="relative w-full rounded-2xl border border-[#D4AF37]/25 bg-[#141417]/70 backdrop-blur-xl p-1.5 shadow-xl overflow-hidden group">
      {/* Visualizer Canvas */}
      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        className="w-full h-44 sm:h-52 cursor-pointer block rounded-xl transition-all duration-300 border border-[#D4AF37]/15 hover:border-[#D4AF37]/40"
      />
      
      {/* Time display HUD */}
      {duration > 0 && (
        <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-[#09090B]/85 backdrop-blur-md border border-[#D4AF37]/30 font-mono text-[10px] tracking-wider text-white select-none flex items-center gap-1.5 shadow-md">
          <span className="w-2 h-2 rounded-full animate-pulse bg-[#F5D77F]"></span>
          <span className="text-[#F5D77F] font-bold">{formatTime(currentTime)}</span>
          <span className="text-[#71717A]">/</span>
          <span className="text-[#A1A1AA]">{formatTime(duration)}</span>
        </div>
      )}

      {/* Mode Marker HUD */}
      {originalBuffer && (
        <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-[#09090B]/85 backdrop-blur-md border border-[#D4AF37]/30 font-mono text-[10px] uppercase font-bold tracking-widest shadow-md flex items-center gap-2">
          <span className={`w-1.5 h-1.5 rounded-full ${isPlayingMastered ? "bg-[#F5D77F] animate-pulse" : "bg-[#71717A]"}`} />
          <span className={isPlayingMastered ? "text-[#F5D77F]" : "text-[#A1A1AA]"}>
            {isPlayingMastered ? "MASTERED SIGNAL (HD)" : "ORIGINAL SIGNAL (BYPASS)"}
          </span>
        </div>
      )}
    </div>
  );
};

// Simple seconds formatting utility
function formatTime(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  const ms = Math.floor((secs % 1) * 100);
  return `${m}:${s < 10 ? "0" : ""}${s}.${ms < 10 ? "0" : ""}${ms}`;
}
