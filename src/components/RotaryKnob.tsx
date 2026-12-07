/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState, useEffect } from "react";

interface RotaryKnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (newValue: number) => void;
  size?: number; // size in pixels, default 52
  subtext?: string;
  color?: string; // default amber-orange #FF5F1F
}

export const RotaryKnob: React.FC<RotaryKnobProps> = ({
  label,
  value,
  min,
  max,
  step = 0.1,
  unit = "",
  onChange,
  size = 52,
  subtext,
  color = "#F5D77F"
}) => {
  const knobRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartYRef = useRef<number>(0);
  const startValRef = useRef<number>(value);

  // Angle mapping: -135deg (min) to +135deg (max) -> 270 degree total sweep
  const normalizedVal = Math.min(1, Math.max(0, (value - min) / (max - min)));
  const angle = -135 + normalizedVal * 270;

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    dragStartYRef.current = e.clientY;
    startValRef.current = value;
    e.preventDefault();
  };

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const deltaY = dragStartYRef.current - e.clientY; // upward drag increases value
      const range = max - min;
      const sensitivity = range / 200; // 200px drag covers full range
      let newVal = startValRef.current + deltaY * sensitivity;
      newVal = Math.min(max, Math.max(min, newVal));
      
      // Round to nearest step
      if (step > 0) {
        newVal = Math.round(newVal / step) * step;
      }
      onChange(parseFloat(newVal.toFixed(2)));
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging, min, max, step, onChange]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? step : -step;
    let newVal = value + delta;
    newVal = Math.min(max, Math.max(min, newVal));
    onChange(parseFloat(newVal.toFixed(2)));
  };

  // Format display value
  const displayVal = value > 0 && unit.includes("dB") ? `+${value.toFixed(1)}` : value.toFixed(step < 1 ? 1 : 0);

  return (
    <div className="flex flex-col items-center gap-1 select-none group">
      {/* Label */}
      <span className="font-mono text-[9px] uppercase tracking-wider text-[#A1A1AA] group-hover:text-[#F5D77F] transition-colors text-center font-bold">
        {label}
      </span>

      {/* Interactive Knob Container */}
      <div
        ref={knobRef}
        onMouseDown={handleMouseDown}
        onWheel={handleWheel}
        style={{ width: size, height: size }}
        className={`relative rounded-full flex items-center justify-center cursor-ns-resize transition-transform duration-100 ${
          isDragging ? "scale-105" : "hover:scale-102"
        }`}
      >
        {/* Outer Ring with Tick marks or Arc */}
        <svg width={size} height={size} className="absolute inset-0 transform -rotate-90">
          {/* Background Track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={size / 2 - 4}
            fill="none"
            stroke="rgba(212, 175, 55, 0.2)"
            strokeWidth="3"
            strokeDasharray={`${(size - 8) * Math.PI * 0.75} ${(size - 8) * Math.PI * 0.25}`}
            strokeLinecap="round"
          />
          {/* Active Value Arc */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={size / 2 - 4}
            fill="none"
            stroke={color}
            strokeWidth="3.5"
            strokeDasharray={`${(size - 8) * Math.PI * 0.75 * normalizedVal} ${(size - 8) * Math.PI}`}
            strokeLinecap="round"
            className="transition-all duration-75 shadow-sm"
          />
        </svg>

        {/* Central Bezel Disc */}
        <div className="w-[80%] h-[80%] rounded-full bg-gradient-to-b from-[#1E1E24] to-[#09090B] border border-[#D4AF37]/35 shadow-[inset_0_1px_2px_rgba(245,215,127,0.15)] flex items-center justify-center relative">
          {/* Rotary Notch Indicator Line */}
          <div
            style={{ transform: `rotate(${angle}deg)` }}
            className="w-full h-full absolute inset-0 flex items-center justify-center transition-transform duration-75"
          >
            <div
              style={{ backgroundColor: color }}
              className="w-1 h-3 rounded-full absolute top-1 shadow-[0_0_6px_rgba(245,215,127,0.8)]"
            />
          </div>
        </div>
      </div>

      {/* Value Display */}
      <div className="font-mono text-[11px] font-extrabold text-[#F5D77F] flex items-center gap-0.5 bg-[#09090B] px-2 py-0.5 rounded-md border border-[#D4AF37]/30 shadow-xs">
        <span>{displayVal}</span>
        {unit && <span className="text-[9px] text-[#A1A1AA] font-normal">{unit}</span>}
      </div>

      {/* Optional Subtext */}
      {subtext && (
        <span className="font-sans text-[9px] text-[#A1A1AA] text-center line-clamp-1 max-w-[110px]">
          {subtext}
        </span>
      )}
    </div>
  );
};
