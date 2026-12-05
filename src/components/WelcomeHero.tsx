"use client";

import React from "react";
import {
  ArrowRight,
  Gamepad2,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Swords,
  Wallet,
} from "lucide-react";

interface WelcomeHeroProps {
  username: string;
  onChangeUsername: (name: string) => void;
  onStartPlay: () => void;
  onGoToXRay: () => void;
  onGoToWallet: () => void;
}

export function WelcomeHero({
  username,
  onChangeUsername,
  onStartPlay,
  onGoToXRay,
  onGoToWallet,
}: WelcomeHeroProps) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Gamified Bento Onboarding Hero */}
      <section className="tq-fade-up overflow-hidden rounded-[2rem] border-2 border-[#D7E7DC] border-b-4 bg-[#FAF8F2] p-4 shadow-sm sm:p-6">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          {/* Left: Playful 2-Column 3D Mascot Bento Collage */}
          <div className="grid grid-cols-2 gap-3 lg:col-span-6">
            {/* Left Column: Tall Sky Tile + Dark Fun Pill */}
            <div className="flex flex-col gap-3">
              <div className="relative flex flex-1 flex-col justify-between overflow-hidden rounded-[1.75rem] bg-gradient-to-b from-[#38BDF8] via-[#0EA5E9] to-[#0284C7] p-4 text-white shadow-sm">
                <div>
                  <span className="inline-flex size-9 items-center justify-center rounded-full bg-white/20 backdrop-blur-xs">
                    <Gamepad2 className="size-4.5 text-white" />
                  </span>
                  <div className="mt-2.5 leading-[1.02] font-black tracking-tight uppercase">
                    <span className="block text-2xl sm:text-[26px]">PLAY</span>
                    <span className="block text-2xl text-[#FEF08A] sm:text-[26px]">
                      EARN
                    </span>
                    <span className="block text-2xl sm:text-[26px]">WIN</span>
                  </div>
                </div>
                <div className="mt-2 -mx-4 -mb-4 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/mascots/gecko-think.jpg"
                    alt="TailQuest thinking gecko mascot"
                    className="h-36 w-full object-cover object-top transition duration-500 hover:scale-105 sm:h-40"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5 rounded-full bg-[#19412D] px-3.5 py-2.5 text-white shadow-xs">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#FBBF24] to-[#F59E0B] text-[#19412D]">
                  <Star className="size-4 fill-current" />
                </span>
                <span className="text-xs font-black tracking-tight">
                  Fun 60s games!
                </span>
              </div>
            </div>

            {/* Right Column: Live Duel Tile + Trophy Champion Tile */}
            <div className="flex flex-col gap-3">
              <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#4BCC00] via-[#22C55E] to-[#15803D] text-white shadow-sm">
                <div className="overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/mascots/gecko-duel.jpg"
                    alt="TailQuest 1v1 duel gecko mascot"
                    className="h-32 w-full object-cover object-top transition duration-500 hover:scale-105 sm:h-36"
                  />
                </div>
                <div className="bg-[#19412D]/90 px-3.5 py-2.5 backdrop-blur-xs">
                  <p className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#14F195] uppercase">
                    <Swords className="size-3" />
                    Live 1v1 Mode
                  </p>
                  <p className="mt-0.5 text-xs leading-snug font-black text-white">
                    Challenge Friends in Real Time
                  </p>
                </div>
              </div>

              <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#FDE047] via-[#FBBF24] to-[#F59E0B] shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/mascots/gecko-trophy.jpg"
                  alt="TailQuest trophy champion gecko mascot"
                  className="h-40 w-full object-cover object-center transition duration-500 hover:scale-105 sm:h-44"
                />
                <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-black text-[#19412D] shadow-xs">
                  🏆 Solana Devnet PDAs
                </span>
              </div>
            </div>
          </div>

          {/* Right: Warm-Cream Playful Onboarding Copy & Pill CTAs */}
          <div className="flex flex-col justify-center text-center lg:col-span-6 lg:pl-2 lg:text-left">
            <span className="mx-auto inline-flex w-fit items-center gap-1.5 rounded-full border-2 border-[#4BCC00]/50 bg-white px-3 py-1 text-xs font-extrabold text-[#19412D] shadow-2xs lg:mx-0">
              <Sparkles className="size-3.5 text-[#2F8500]" />
              Solana × CoinGecko Market Game
            </span>

            <h1 className="mt-4 text-3xl leading-[1.1] font-black tracking-tight text-[#19412D] sm:text-4xl">
              Play to Gain{" "}
              <span className="bg-gradient-to-r from-[#19412D] via-[#15803D] to-[#4BCC00] bg-clip-text text-transparent">
                Market Skills
              </span>{" "}
              &amp; Win
            </h1>

            <p className="mt-3 text-sm leading-relaxed font-medium text-slate-600">
              Master Solana &amp; long-tail crypto markets in 60 seconds a day.
              Shuffled live from CoinGecko data — no jargon, no money risked,
              and real-time 1v1 duels with friends.
            </p>

            {/* Optional Player Name Pill */}
            <div className="mt-4">
              <input
                type="text"
                value={username}
                onChange={(e) => onChangeUsername(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onStartPlay();
                }}
                maxLength={20}
                placeholder="Pick your player name (optional)…"
                className="w-full rounded-full border-2 border-[#D7E7DC] bg-white px-5 py-3 text-sm font-bold text-[#19412D] placeholder:font-medium placeholder:text-slate-400 outline-none transition focus:border-[#4BCC00]"
              />
            </div>

            {/* Chunky Rounded-Full Pill CTAs */}
            <div className="mt-4 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onStartPlay}
                className="tq-btn-green inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-black"
              >
                Get Started — Play Now
                <ArrowRight className="size-4" />
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onGoToXRay}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-[#D7E7DC] border-b-4 bg-white px-4 py-2.5 text-xs font-extrabold text-[#19412D] transition hover:bg-[#F4FAF6] active:translate-y-0.5 active:border-b-2 sm:text-sm"
                >
                  <Search className="size-4 text-[#2F8500]" />
                  Token X-Ray
                </button>
                <button
                  type="button"
                  onClick={onGoToWallet}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-[#D7E7DC] border-b-4 bg-white px-4 py-2.5 text-xs font-extrabold text-[#19412D] transition hover:bg-[#F4FAF6] active:translate-y-0.5 active:border-b-2 sm:text-sm"
                >
                  <Wallet className="size-4 text-[#2F8500]" />
                  Wallet IQ
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] font-bold text-slate-500 lg:justify-start">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="size-3.5 text-[#2F8500]" />
                100% Live CoinGecko Data
              </span>
              <span className="inline-flex items-center gap-1">
                <Swords className="size-3.5 text-[#2F8500]" />
                Short /d/CODE 1v1 Duels
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Simple Playful Feature Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <button
          type="button"
          onClick={onStartPlay}
          className="tq-card group p-4 text-left transition hover:-translate-y-0.5 hover:border-[#4BCC00]"
        >
          <span className="inline-flex size-10 items-center justify-center rounded-2xl bg-[#EEF7F1] text-[#2F8500]">
            <Gamepad2 className="size-5" />
          </span>
          <h2 className="mt-3 text-sm font-black text-[#19412D]">
            5-Round Daily &amp; 1v1
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Spot safe pools, compare movers, read 7-day charts, and duel friends
            with custom round timers.
          </p>
        </button>

        <button
          type="button"
          onClick={onGoToXRay}
          className="tq-card group p-4 text-left transition hover:-translate-y-0.5 hover:border-[#4BCC00]"
        >
          <span className="inline-flex size-10 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0284C7]">
            <Search className="size-5" />
          </span>
          <h2 className="mt-3 text-sm font-black text-[#19412D]">
            Plain-English X-Ray
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Check liquidity, pool age, whale risk, and live buy/sell pressure
            before swapping safely on Jupiter.
          </p>
        </button>

        <button
          type="button"
          onClick={onGoToWallet}
          className="tq-card group p-4 text-left transition hover:-translate-y-0.5 hover:border-[#4BCC00]"
        >
          <span className="inline-flex size-10 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#D97706]">
            <Wallet className="size-5" />
          </span>
          <h2 className="mt-3 text-sm font-black text-[#19412D]">
            Real Wallet IQ Grade
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Connect Phantom or paste any real Solana address for an instant
            live liquidity &amp; safety grade.
          </p>
        </button>
      </div>
    </div>
  );
}
