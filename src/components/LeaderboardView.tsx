"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Crown,
  Flame,
  Gamepad2,
  RefreshCw,
  ShieldCheck,
  Swords,
  Trophy,
} from "lucide-react";
import type { LeaderboardEntry } from "@/app/api/leaderboard/route";
import type { Difficulty } from "@/lib/challenge-engine";
import { getRankFromXp } from "@/lib/game-fx";

interface LeaderboardViewProps {
  onChallengePlayer: (entry: LeaderboardEntry) => void;
  onStartPlay: () => void;
}

export function LeaderboardView({
  onChallengePlayer,
  onStartPlay,
}: LeaderboardViewProps) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [filter, setFilter] = useState<"all" | Difficulty>("all");
  const [loading, setLoading] = useState(true);

  const loadLeaderboard = useCallback(async (diff: "all" | Difficulty) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/leaderboard?difficulty=${diff}`);
      const json = await res.json();
      setEntries((json.entries ?? []) as LeaderboardEntry[]);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeaderboard(filter);
  }, [filter, loadLeaderboard]);

  const top3 = entries.slice(0, 3);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Header Card */}
      <div className="tq-card rounded-[2rem] bg-gradient-to-br from-[#FAF8F2] via-white to-[#EEF7F1] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="size-14 shrink-0 overflow-hidden rounded-full border-3 border-[#4BCC00] bg-[#EEF7F1] shadow-sm sm:size-16">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/mascots/gecko-duel.jpg"
                alt="Global Leaderboard gecko mascot"
                className="size-full object-cover"
              />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#4BCC00]/15 px-2.5 py-0.5 text-[10px] font-black tracking-wide text-[#19412D] uppercase">
                <Trophy className="size-3 text-[#2F8500]" />
                Live Global Ranks
              </span>
              <h1 className="mt-1 text-xl font-black text-[#19412D]">
                Global Leaderboard
              </h1>
              <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                Ranked by total points &amp; Solana Devnet PDAs. Click{" "}
                <strong className="text-[#19412D]">Challenge</strong> to duel
                any player 1v1!
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => loadLeaderboard(filter)}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#D7E7DC] bg-white px-3.5 py-2 text-xs font-extrabold text-[#19412D] transition hover:bg-[#F4FAF6]"
          >
            <RefreshCw className="size-3.5" />
            Refresh
          </button>
        </div>

        {/* Difficulty Filter Pills */}
        <div className="mt-4 inline-flex flex-wrap items-center gap-1 rounded-full border-2 border-[#D7E7DC] bg-white p-1 text-xs font-extrabold">
          {(["all", "beginner", "intermediate", "advanced"] as const).map(
            (lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setFilter(lvl)}
                className={`rounded-full px-3.5 py-1.5 capitalize transition ${
                  filter === lvl
                    ? "bg-[#4BCC00] text-[#0E281A]"
                    : "text-[#19412D]/75 hover:bg-[#F4FAF6] hover:text-[#19412D]"
                }`}
              >
                {lvl === "all" ? "All Levels" : lvl}
              </button>
            )
          )}
        </div>
      </div>

      {/* Elevated 3D Gradient Crown Podium */}
      {!loading && entries.length > 0 && (
        <div className="overflow-hidden rounded-[2rem] border-2 border-[#D7E7DC] border-b-4 bg-gradient-to-b from-[#FAF8F2] via-[#F4FAF6] to-[#E6F4EA] px-4 pt-6 pb-0 shadow-sm sm:px-8">
          <div className="grid grid-cols-3 items-end gap-2 sm:gap-5">
            {/* #2 Podium (Left) */}
            {(() => {
              const p2 = entries[1];
              return (
                <div className="flex flex-col items-center">
                  <div className="relative">
                    <div className="size-14 overflow-hidden rounded-full border-3 border-[#38BDF8] bg-[#E0F2FE] shadow-sm sm:size-16">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/mascots/gecko-duel.jpg"
                        alt="Rank 2 avatar"
                        className="size-full object-cover"
                      />
                    </div>
                  </div>
                  <p className="mt-2 max-w-full truncate text-xs font-black text-[#19412D] sm:text-sm">
                    {p2 ? p2.name : "Open Spot"}
                  </p>
                  <span className="mt-0.5 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-extrabold text-slate-600 shadow-2xs">
                    {p2 ? `${p2.totalPoints.toLocaleString()} pts` : "Claim #2"}
                  </span>
                  <div className="mt-3 flex h-24 w-full flex-col items-center justify-between rounded-t-2xl bg-gradient-to-b from-[#60A5FA] via-[#93C5FD] to-[#DBEAFE] px-2 pt-3 pb-2.5 text-white shadow-inner sm:h-28">
                    <span className="text-2xl font-black drop-shadow-xs sm:text-3xl">
                      2
                    </span>
                    {p2 ? (
                      <button
                        type="button"
                        onClick={() => onChallengePlayer(p2)}
                        className="rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-black text-[#19412D] transition hover:bg-white"
                      >
                        1v1
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onStartPlay}
                        className="rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-black text-[#19412D]"
                      >
                        Play
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* #1 Podium (Center, Tallest with Floating Crown) */}
            {(() => {
              const p1 = entries[0];
              return (
                <div className="flex flex-col items-center">
                  <Crown className="tq-float mb-1 size-7 fill-[#FBBF24] text-[#D97706] drop-shadow-xs sm:size-8" />
                  <div className="relative">
                    <div className="size-16 overflow-hidden rounded-full border-4 border-[#4BCC00] bg-[#FEF3C7] shadow-md sm:size-20">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/mascots/gecko-trophy.jpg"
                        alt="Rank 1 champion avatar"
                        className="size-full object-cover"
                      />
                    </div>
                    {p1.verifiedOnChain && (
                      <span
                        title="On-Chain Verified"
                        className="absolute -right-1 -bottom-1 flex size-6 items-center justify-center rounded-full bg-[#4BCC00] text-[#0E281A] ring-2 ring-white"
                      >
                        <ShieldCheck className="size-3.5" />
                      </span>
                    )}
                  </div>
                  <p className="mt-2 max-w-full truncate text-xs font-black text-[#19412D] sm:text-base">
                    {p1.name}
                  </p>
                  <span className="mt-0.5 rounded-full bg-[#19412D] px-2.5 py-0.5 text-[10px] font-extrabold text-[#14F195] shadow-2xs sm:text-xs">
                    {p1.totalPoints.toLocaleString()} pts
                  </span>
                  <div className="mt-3 flex h-32 w-full flex-col items-center justify-between rounded-t-2xl bg-gradient-to-b from-[#4BCC00] via-[#22C55E] to-[#DCFCE7] px-2 pt-3.5 pb-3 text-white shadow-inner sm:h-40">
                    <span className="text-3xl font-black drop-shadow-xs sm:text-4xl">
                      1
                    </span>
                    <button
                      type="button"
                      onClick={() => onChallengePlayer(p1)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#19412D] px-3 py-1 text-[10px] font-black text-[#14F195] transition hover:bg-[#0E281A] sm:text-[11px]"
                    >
                      <Swords className="size-3" />
                      Duel #1
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* #3 Podium (Right) */}
            {(() => {
              const p3 = entries[2];
              return (
                <div className="flex flex-col items-center">
                  <div className="relative">
                    <div className="size-14 overflow-hidden rounded-full border-3 border-[#F59E0B] bg-[#FEF3C7] shadow-sm sm:size-16">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/mascots/gecko-think.jpg"
                        alt="Rank 3 avatar"
                        className="size-full object-cover"
                      />
                    </div>
                  </div>
                  <p className="mt-2 max-w-full truncate text-xs font-black text-[#19412D] sm:text-sm">
                    {p3 ? p3.name : "Open Spot"}
                  </p>
                  <span className="mt-0.5 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-extrabold text-slate-600 shadow-2xs">
                    {p3 ? `${p3.totalPoints.toLocaleString()} pts` : "Claim #3"}
                  </span>
                  <div className="mt-3 flex h-20 w-full flex-col items-center justify-between rounded-t-2xl bg-gradient-to-b from-[#FBBF24] via-[#FCD34D] to-[#FEF3C7] px-2 pt-2.5 pb-2 text-[#19412D] shadow-inner sm:h-24">
                    <span className="text-2xl font-black sm:text-3xl">3</span>
                    {p3 ? (
                      <button
                        type="button"
                        onClick={() => onChallengePlayer(p3)}
                        className="rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-black text-[#19412D] transition hover:bg-white"
                      >
                        1v1
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onStartPlay}
                        className="rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-black text-[#19412D]"
                      >
                        Play
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Full Rankings List */}
      <div className="tq-card overflow-hidden p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-black text-[#19412D]">
            All Ranked Players
          </h2>
          <span className="text-xs font-semibold text-slate-400">
            {entries.length} players
          </span>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
          </div>
        ) : entries.length === 0 ? (
          <div className="py-10 text-center">
            <div className="relative mx-auto w-fit">
              <Crown className="tq-float mx-auto mb-1 size-7 fill-[#FBBF24] text-[#D97706]" />
              <div className="mx-auto size-24 overflow-hidden rounded-full border-4 border-[#FBBF24] bg-[#FEF3C7] shadow-md">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/mascots/gecko-trophy.jpg"
                  alt="Claim #1 trophy gecko"
                  className="size-full object-cover"
                />
              </div>
            </div>
            <h3 className="mt-4 text-lg font-black text-[#19412D]">
              Be the first player on the live leaderboard!
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-600">
              Only real players and Solana-verified on-chain scores appear here.
              Play a 60-second run and post your score to claim{" "}
              <strong>#1</strong>.
            </p>
            <button
              type="button"
              onClick={onStartPlay}
              className="tq-btn-green mt-5 inline-flex items-center gap-2 rounded-full px-6 py-3 text-xs font-black"
            >
              <Gamepad2 className="size-4" />
              Play Now &amp; Claim #1
              <ArrowRight className="size-3.5" />
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {entries.map((player, index) => {
              const rank = getRankFromXp(player.totalPoints);
              return (
                <div
                  key={player.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex size-8 shrink-0 items-center justify-center rounded-xl text-xs font-black ${
                        index === 0
                          ? "bg-[#4BCC00] text-[#0E281A]"
                          : index < 3
                          ? "bg-[#19412D] text-[#14F195]"
                          : "bg-[#EEF7F1] text-[#19412D]"
                      }`}
                    >
                      #{index + 1}
                    </span>

                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-extrabold text-[#19412D]">
                          {player.name}
                        </span>
                        {player.verifiedOnChain ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-[#19412D]">
                            <ShieldCheck className="size-3 text-[#2F8500]" />
                            On-Chain Verified
                          </span>
                        ) : player.wallet ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#D7E7DC] bg-[#EEF7F1] px-2 py-0.5 text-[10px] font-extrabold text-[#19412D]">
                            <ShieldCheck className="size-3 text-[#2F8500]" />
                            Wallet Verified
                          </span>
                        ) : null}
                        <span className="rounded-md bg-[#EEF7F1] px-1.5 py-0.5 text-[10px] font-extrabold text-[#19412D] capitalize">
                          {player.difficulty}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        Lv.{rank.level} {rank.title}
                        {player.wallet ? ` · ${player.wallet}` : ""} · Best:{" "}
                        {player.score}/1,000
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-sm font-black text-[#19412D]">
                        {player.totalPoints.toLocaleString()} pts
                      </p>
                      <p className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-700">
                        <Flame className="size-3 fill-amber-500 text-amber-500" />
                        {player.streak}d streak
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onChallengePlayer(player)}
                      className="tq-btn-green inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold"
                    >
                      <Swords className="size-3.5" />
                      Challenge
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
