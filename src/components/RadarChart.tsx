/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";

interface RadarChartProps {
  data?: {
    balance: number; // 0-100
    loudness: number;
    dynamics: number;
    clarity: number;
    stereoWidth: number;
  };
  size?: number; // width/height in px
}

export const RadarChart: React.FC<RadarChartProps> = ({
  data = {
    balance: 85,
    loudness: 78,
    dynamics: 82,
    clarity: 90,
    stereoWidth: 80,
  },
  size = 140,
}) => {
  const center = size / 2;
  const radius = size * 0.38;

  const axes = [
    { label: "Balance", key: "balance" },
    { label: "Loudness", key: "loudness" },
    { label: "Dynamics", key: "dynamics" },
    { label: "Clarity", key: "clarity" },
    { label: "Stereo Width", key: "stereoWidth" },
  ];

  const numAxes = axes.length;

  // Calculate polygon points for grid rings (e.g., 25%, 50%, 75%, 100%)
  const getGridPoints = (levelRatio: number) => {
    return axes
      .map((_, i) => {
        const angle = (Math.PI * 2 * i) / numAxes - Math.PI / 2;
        const x = center + radius * levelRatio * Math.cos(angle);
        const y = center + radius * levelRatio * Math.sin(angle);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  };

  // Calculate user data polygon
  const dataPoints = axes
    .map((axis, i) => {
      const val = (data[axis.key as keyof typeof data] || 70) / 100;
      const angle = (Math.PI * 2 * i) / numAxes - Math.PI / 2;
      const x = center + radius * val * Math.cos(angle);
      const y = center + radius * val * Math.sin(angle);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className="relative flex flex-col items-center justify-center">
      <svg width={size} height={size} className="overflow-visible">
        {/* Polygon Grid Rings */}
        {[0.25, 0.5, 0.75, 1.0].map((level, idx) => (
          <polygon
            key={idx}
            points={getGridPoints(level)}
            fill="none"
            stroke="rgba(212, 175, 55, 0.25)"
            strokeWidth="1"
          />
        ))}

        {/* Axis Lines */}
        {axes.map((_, i) => {
          const angle = (Math.PI * 2 * i) / numAxes - Math.PI / 2;
          const x2 = center + radius * Math.cos(angle);
          const y2 = center + radius * Math.sin(angle);
          return (
            <line
              key={i}
              x1={center}
              y1={center}
              x2={x2}
              y2={y2}
              stroke="rgba(212, 175, 55, 0.2)"
              strokeWidth="1"
            />
          );
        })}

        {/* User Filled Data Polygon */}
        <polygon
          points={dataPoints}
          fill="rgba(245, 215, 127, 0.3)"
          stroke="#F5D77F"
          strokeWidth="1.8"
        />

        {/* Data Points Glowing Dots */}
        {axes.map((axis, i) => {
          const val = (data[axis.key as keyof typeof data] || 70) / 100;
          const angle = (Math.PI * 2 * i) / numAxes - Math.PI / 2;
          const x = center + radius * val * Math.cos(angle);
          const y = center + radius * val * Math.sin(angle);
          return (
            <circle
              key={i}
              cx={x}
              cy={y}
              r="3"
              fill="#F5D77F"
              stroke="#09090B"
              strokeWidth="1.5"
            />
          );
        })}

        {/* Axis Labels */}
        {axes.map((axis, i) => {
          const angle = (Math.PI * 2 * i) / numAxes - Math.PI / 2;
          const labelDist = radius + 14;
          const x = center + labelDist * Math.cos(angle);
          const y = center + labelDist * Math.sin(angle);
          return (
            <text
              key={i}
              x={x}
              y={y}
              fill="#A1A1AA"
              fontSize="8"
              fontFamily="JetBrains Mono, monospace"
              textAnchor="middle"
              dominantBaseline="middle"
            >
              {axis.label}
            </text>
          );
        })}
      </svg>
    </div>
  );
};
