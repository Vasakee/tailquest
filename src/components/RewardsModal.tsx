"use client";

import React from "react";
import {
  Check,
  Gift,
  Scissors,
  Shield,
  Sparkles,
  Star,
  Trophy,
  X,
} from "lucide-react";

export interface RewardsInventory {
  streakFreezes: number;
  lifelines5050: number;
  unlockedBadges: string[];
  equippedBadge: string | null;
}

export const BADGE_CATALOG = [
  {
    id: "rug-dodger",
    label: "🛡️ Rug Dodger",
    cost: 400,
    desc: "Shows next to your name on the Global Leaderboard.",
  },
  {
    id: "speed-demon",
    label: "⚡ Speed Demon",
    cost: 400,
    desc: "Flex your Advanced 20-second round reflexes.",
  },
  {
    id: "whale-spotter",
    label: "🐋 Whale Spotter",
    cost: 600,
    desc: "For sharp long-tail market detectives.",
  },
];

interface RewardsModalProps {
  open: boolean;
  onClose: () => void;
  spendableXp: number;
  totalXp: number;
  inventory: RewardsInventory;
  onBuyPowerup: (kind: "freeze" | "lifeline", cost: number) => void;
  onBuyOrEquipBadge: (badgeId: string, label: string, cost: number) => void;
}

export function RewardsModal({
  open,
  onClose,
  spendableXp,
  totalXp,
  inventory,
  onBuyPowerup,
  onBuyOrEquipBadge,
}: RewardsModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="TailQuest Rewards Shop"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0E281A]/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tq-card tq-pop max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-t-[2rem] rounded-b-none bg-[#FAF8F2] p-5 sm:rounded-[2rem] sm:p-6"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="size-14 shrink-0 overflow-hidden rounded-full border-3 border-[#FBBF24] bg-[#FEF3C7] shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/mascots/gecko-trophy.jpg"
                alt="XP Rewards Shop mascot"
                className="size-full object-cover"
              />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#4BCC00]/15 px-2.5 py-0.5 text-[11px] font-black text-[#19412D]">
                <Gift className="size-3.5 text-[#2F8500]" />
                XP REWARDS SHOP
              </span>
              <h2 className="mt-1 text-xl font-black text-[#19412D]">
                Power-Ups &amp; Perks
              </h2>
              <p className="text-xs text-slate-500">
                Lifetime XP ({totalXp} XP) keeps your rank — spend freely!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rewards shop"
            className="rounded-full border-2 border-[#D7E7DC] bg-white p-1.5 text-slate-500 hover:bg-[#F4FAF6] hover:text-[#19412D]"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Spendable XP Balance Pill */}
        <div className="mt-4 flex items-center justify-between rounded-full border-2 border-amber-300 bg-[#FEF3C7] px-5 py-2.5">
          <span className="text-xs font-black text-[#92400E]">
            🪙 Available XP Coins
          </span>
          <span className="inline-flex items-center gap-1.5 text-lg font-black text-[#19412D]">
            <Star className="size-5 fill-[#F59E0B] text-[#D97706]" />
            {spendableXp} XP
          </span>
        </div>

        {/* Power-Ups Section */}
        <div className="mt-5 space-y-2.5">
          <h3 className="text-xs font-black tracking-wide text-[#19412D] uppercase">
            In-Game Power-Ups
          </h3>

          {/* 50/50 Lifeline */}
          <div className="flex flex-col gap-3 rounded-2xl border-2 border-[#D7E7DC] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#4BCC00]/15 text-[#2F8500]">
                <Scissors className="size-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-extrabold text-[#19412D]">
                    50/50 Lifeline
                  </p>
                  <span className="rounded-md bg-[#EEF7F1] px-2 py-0.5 text-[10px] font-black text-[#19412D]">
                    Owned: {inventory.lifelines5050}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  Removes a wrong choice during any Intermediate or Advanced
                  round.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={spendableXp < 150}
              onClick={() => onBuyPowerup("lifeline", 150)}
              className="tq-btn-green shrink-0 rounded-xl px-4 py-2 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-40"
            >
              150 XP
            </button>
          </div>

          {/* Streak Freeze Shield */}
          <div className="flex flex-col gap-3 rounded-2xl border-2 border-[#D7E7DC] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#14F195]/25 text-[#19412D]">
                <Shield className="size-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-extrabold text-[#19412D]">
                    Streak Freeze Shield
                  </p>
                  <span className="rounded-md bg-[#EEF7F1] px-2 py-0.5 text-[10px] font-black text-[#19412D]">
                    Owned: {inventory.streakFreezes}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  Protects your daily streak automatically if you miss a day.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={spendableXp < 300}
              onClick={() => onBuyPowerup("freeze", 300)}
              className="tq-btn-green shrink-0 rounded-xl px-4 py-2 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-40"
            >
              300 XP
            </button>
          </div>
        </div>

        {/* Leaderboard Flair Badges */}
        <div className="mt-5 space-y-2.5">
          <h3 className="text-xs font-black tracking-wide text-[#19412D] uppercase">
            Leaderboard Flair Badges
          </h3>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {BADGE_CATALOG.map((badge) => {
              const unlocked = inventory.unlockedBadges.includes(badge.id);
              const equipped = inventory.equippedBadge === badge.label;
              return (
                <div
                  key={badge.id}
                  className={`flex flex-col justify-between rounded-2xl border-2 p-3.5 ${
                    equipped
                      ? "border-[#4BCC00] bg-[#F4FAF6]"
                      : "border-[#D7E7DC] bg-white"
                  }`}
                >
                  <div>
                    <p className="text-sm font-black text-[#19412D]">
                      {badge.label}
                    </p>
                    <p className="mt-1 text-[11px] leading-snug text-slate-500">
                      {badge.desc}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!unlocked && spendableXp < badge.cost}
                    onClick={() =>
                      onBuyOrEquipBadge(badge.id, badge.label, badge.cost)
                    }
                    className={`mt-3 inline-flex w-full items-center justify-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                      equipped
                        ? "bg-[#19412D] text-[#14F195]"
                        : unlocked
                        ? "border-2 border-[#19412D] bg-white text-[#19412D] hover:bg-[#F4FAF6]"
                        : "tq-btn-green"
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="size-3.5" /> Equipped
                      </>
                    ) : unlocked ? (
                      "Equip"
                    ) : (
                      `${badge.cost} XP`
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Solana Ecosystem Rewards Tier */}
        <div className="mt-5 rounded-2xl border-2 border-[#19412D] bg-[#19412D] p-4 text-white">
          <div className="flex items-start gap-3">
            <Trophy className="mt-0.5 size-5 shrink-0 text-[#14F195]" />
            <div>
              <p className="text-xs font-black tracking-wide text-[#14F195] uppercase">
                Season 1 · Solana On-Chain Perks
              </p>
              <p className="mt-1 text-xs leading-relaxed text-emerald-100/90">
                Top 10 weekly players with <strong>Solana-verified scores</strong>{" "}
                qualify for Season Trophy badges &amp; sponsored ecosystem prize
                pools — <strong>100% skill-based, $0 risked</strong>.
              </p>
              <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#4BCC00]">
                <Sparkles className="size-3.5" />
                Tip: Play Daily Challenges &amp; 1v1 Duels to farm XP fast!
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
