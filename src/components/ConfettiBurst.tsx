"use client";

import React from "react";

const COLORS = [
  "#4BCC00", // CoinGecko Green
  "#8DC63F", // CoinGecko Leaf
  "#14F195", // Solana Mint
  "#19412D", // Deep Forest
  "#22C55E", // Fresh Emerald
  "#F59E0B", // Trophy Gold
];

const PIECES = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  left: `${(i * 4.2 + (i % 3) * 2) % 98}%`,
  delay: `${(i % 6) * 0.06}s`,
  duration: `${1.1 + (i % 4) * 0.22}s`,
  color: COLORS[i % COLORS.length],
  rotate: `${(i * 47) % 360}deg`,
}));

export function ConfettiBurst({ active }: { active: boolean }) {
  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-80 overflow-hidden"
    >
      {PIECES.map((p) => (
        <span
          key={p.id}
          className="tq-confetti absolute top-0 block h-3 w-2 rounded-xs"
          style={{
            left: p.left,
            backgroundColor: p.color,
            animationDelay: p.delay,
            animationDuration: p.duration,
            transform: `rotate(${p.rotate})`,
          }}
        />
      ))}
    </div>
  );
}
