"use client";

import React from "react";

interface SparklineProps {
  data: number[];
  /** Optional index where the "hidden" revealed portion starts (used in Chart Detective) */
  splitIndex?: number;
  height?: number;
  positive?: boolean;
  className?: string;
}

export function Sparkline({
  data,
  splitIndex,
  height = 64,
  positive,
  className = "",
}: SparklineProps) {
  if (!data || data.length < 2) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg bg-slate-50 text-xs text-slate-400 ${className}`}
        style={{ height }}
      >
        No chart data
      </div>
    );
  }

  const width = 320;
  const padY = 6;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;

  const toPoint = (val: number, idx: number) => {
    const x = (idx / (data.length - 1)) * width;
    const y = padY + ((max - val) / range) * (height - padY * 2);
    return { x, y };
  };

  const points = data.map(toPoint);
  const isUp =
    positive !== undefined ? positive : data[data.length - 1] >= data[0];
  const strokeColor = isUp ? "#16A34A" : "#DC2626";

  const buildPath = (pts: Array<{ x: number; y: number }>) =>
    pts
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ");

  if (splitIndex && splitIndex > 1 && splitIndex < points.length) {
    const firstPart = points.slice(0, splitIndex);
    const secondPart = points.slice(splitIndex - 1);
    const splitX = points[splitIndex - 1].x;

    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className={`w-full overflow-visible ${className}`}
        style={{ height }}
        aria-label="Market price chart"
      >
        <line
          x1={splitX}
          y1={0}
          x2={splitX}
          y2={height}
          stroke="#94A3B8"
          strokeDasharray="4 4"
          strokeWidth="1.25"
        />
        <path
          d={buildPath(firstPart)}
          fill="none"
          stroke="#0F172A"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={buildPath(secondPart)}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx={points[points.length - 1].x}
          cy={points[points.length - 1].y}
          r="3.5"
          fill={strokeColor}
        />
      </svg>
    );
  }

  const fullPath = buildPath(points);
  const areaPath = `${fullPath} L ${width} ${height} L 0 ${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={`w-full overflow-visible ${className}`}
      style={{ height }}
      aria-label="Price trend sparkline"
    >
      <path d={areaPath} fill={strokeColor} fillOpacity="0.08" />
      <path
        d={fullPath}
        fill="none"
        stroke={strokeColor}
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
