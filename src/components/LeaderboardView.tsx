"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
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
      <div className="tq-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Trophy className="size-5 text-[#2F8500]" />
              <h1 className="text-lg font-black text-[#19412D]">
                Global Leaderboard
              </h1>
            </div>
            <p className="mt-0.5 text-sm text-slate-600">
              Ranked by total points earned. Click{" "}
              <strong className="text-[#19412D]">Challenge</strong> next to any
              player to play a 1v1 Duel against their exact run!
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadLeaderboard(filter)}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#D7E7DC] bg-[#F4FAF6] px-3 py-2 text-xs font-extrabold text-[#19412D] transition hover:bg-white"
          >
            <RefreshCw className="size-3.5" />
            Refresh
          </button>
        </div>

        {/* Difficulty Filter Pills */}
        <div className="mt-4 inline-flex flex-wrap items-center gap-1 rounded-2xl border-2 border-[#D7E7DC] bg-[#EEF7F1] p-1 text-xs font-extrabold">
          {(["all", "beginner", "intermediate", "advanced"] as const).map(
            (lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setFilter(lvl)}
                className={`rounded-xl px-3 py-1.5 capitalize transition ${
                  filter === lvl
                    ? "bg-[#4BCC00] text-[#0E281A]"
                    : "text-[#19412D]/75 hover:bg-white hover:text-[#19412D]"
                }`}
              >
                {lvl === "all" ? "All Levels" : lvl}
              </button>
            )
          )}
        </div>
      </div>

      {/* Top 3 Podium */}
      {!loading && top3.length >= 3 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {top3.map((player, idx) => {
            const rank = getRankFromXp(player.totalPoints);
            const medals = ["🥇 #1", "🥈 #2", "🥉 #3"];
            const isFirst = idx === 0;
            return (
              <div
                key={player.id}
                className={`tq-card flex flex-col justify-between p-4 ${
                  isFirst ? "border-[#4BCC00] bg-[#F4FAF6]" : ""
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="rounded-lg bg-[#19412D] px-2.5 py-0.5 text-xs font-black text-[#14F195]">
                      {medals[idx]}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-700">
                      <Flame className="size-3.5 fill-amber-500 text-amber-500" />
                      {player.streak}d
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-1.5">
                    <p className="truncate text-base font-black text-[#19412D]">
                      {player.name}
                    </p>
                    {player.verifiedOnChain && (
                      <span title="Score verified on Solana">
                        <ShieldCheck className="size-4 shrink-0 text-[#2F8500]" />
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-bold text-slate-500">
                    Lv.{rank.level} {rank.title} ·{" "}
                    <span className="capitalize">{player.difficulty}</span>
                  </p>

                  <p className="mt-3 text-2xl font-black text-[#19412D]">
                    {player.totalPoints.toLocaleString()}{" "}
                    <span className="text-xs font-bold text-slate-400">pts</span>
                  </p>
                  <p className="text-[11px] font-semibold text-slate-500">
                    Best run: {player.score}/1,000
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onChallengePlayer(player)}
                  className="tq-btn-indigo mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold"
                >
                  <Swords className="size-3.5" />
                  Challenge to 1v1
                </button>
              </div>
            );
          })}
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
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl border-2 border-[#D7E7DC] bg-[#F4FAF6] text-[#2F8500]">
              <Trophy className="size-7" />
            </div>
            <h3 className="mt-3 text-base font-black text-[#19412D]">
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
              className="tq-btn-green mt-4 inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-extrabold"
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
