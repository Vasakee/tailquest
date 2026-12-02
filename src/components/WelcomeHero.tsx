"use client";

import React from "react";
import {
  ArrowRight,
  Gamepad2,
  Search,
  ShieldCheck,
  Sparkles,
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
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Animated Hero Banner */}
      <section className="tq-card tq-fade-up relative overflow-hidden p-6 sm:p-8">
        {/* Subtle Mint x Gecko Green corner glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-20 size-64 rounded-full opacity-20 blur-3xl"
          style={{
            background:
              "radial-gradient(circle, #14F195 0%, #4BCC00 55%, transparent 75%)",
          }}
        />

        <div className="relative grid grid-cols-1 items-center gap-6 md:grid-cols-12">
          {/* Left Copy */}
          <div className="md:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#4BCC00]/50 bg-[#4BCC00]/15 px-3 py-1 text-xs font-extrabold text-[#19412D]">
              <Sparkles className="size-3.5 text-[#2F8500]" />
              Solana × CoinGecko Market Game
            </span>

            <h1 className="mt-3.5 text-3xl font-black tracking-tight text-[#19412D] sm:text-4xl">
              Learn crypto markets in{" "}
              <span className="bg-gradient-to-r from-[#19412D] via-[#10B981] to-[#4BCC00] bg-clip-text text-transparent">
                60 seconds a day.
              </span>
            </h1>

            <p className="mt-3 text-sm leading-relaxed font-medium text-slate-600">
              No jargon, no money risked, no wallet required to start. Play 5
              quick rounds powered by live CoinGecko data, inspect any Solana
              coin in plain English, and challenge friends 1v1.
            </p>

            {/* Quick Optional Player Tag */}
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                value={username}
                onChange={(e) => onChangeUsername(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onStartPlay();
                }}
                maxLength={20}
                placeholder="Enter your player name (optional)…"
                className="w-full rounded-2xl border-2 border-[#D7E7DC] bg-[#F4FAF6] px-4 py-2.5 text-sm font-bold text-[#19412D] placeholder:font-medium placeholder:text-slate-400 outline-none transition focus:border-[#4BCC00] focus:bg-white sm:max-w-xs"
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onStartPlay}
                className="tq-btn-green inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-black"
              >
                Start Playing Now
                <ArrowRight className="size-4" />
              </button>

              <button
                type="button"
                onClick={onGoToXRay}
                className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-[#D7E7DC] border-b-4 bg-white px-4 py-2.5 text-sm font-extrabold text-[#19412D] transition hover:bg-[#F4FAF6] active:translate-y-0.5 active:border-b-2"
              >
                <Search className="size-4 text-[#2F8500]" />
                Try Token X-Ray
              </button>
            </div>
          </div>

          {/* Right Animated Motion Graphic Scene */}
          <div className="md:col-span-5">
            <div className="relative rounded-3xl border-2 border-[#19412D] border-b-4 bg-[#19412D] p-5 text-white shadow-sm">
              {/* Floating Token Pills */}
              <div className="flex items-center justify-between">
                <span className="tq-float inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1 text-[11px] font-extrabold text-[#14F195] ring-1 ring-[#14F195]/40">
                  <span className="size-2 rounded-full bg-[#14F195]" />
                  SOL · Safe
                </span>
                <span className="tq-float-slow inline-flex items-center gap-1 rounded-xl bg-[#4BCC00]/20 px-2.5 py-1 text-[11px] font-extrabold text-[#BBF7D0] ring-1 ring-[#4BCC00]/50">
                  +200 XP
                </span>
              </div>

              {/* Animated Live SVG Market Pulse */}
              <div className="my-4 rounded-2xl bg-[#102C1E] p-3 ring-1 ring-white/10">
                <svg
                  viewBox="0 0 240 84"
                  className="h-20 w-full overflow-visible"
                  aria-label="Animated market chart graphic"
                >
                  <defs>
                    <linearGradient
                      id="heroLineGrad"
                      x1="0"
                      y1="0"
                      x2="240"
                      y2="0"
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop offset="0%" stopColor="#14F195" />
                      <stop offset="100%" stopColor="#4BCC00" />
                    </linearGradient>
                  </defs>
                  <line
                    x1="0"
                    y1="22"
                    x2="240"
                    y2="22"
                    stroke="rgba(255,255,255,0.07)"
                    strokeDasharray="4 4"
                  />
                  <line
                    x1="0"
                    y1="56"
                    x2="240"
                    y2="56"
                    stroke="rgba(255,255,255,0.07)"
                    strokeDasharray="4 4"
                  />
                  <path
                    d="M 6 64 C 36 60, 48 42, 74 46 C 100 50, 118 24, 148 30 C 176 36, 194 14, 234 12"
                    fill="none"
                    stroke="url(#heroLineGrad)"
                    strokeWidth="4"
                    strokeLinecap="round"
                    className="tq-draw-line"
                  />
                  <circle cx="234" cy="12" r="5" fill="#4BCC00" />
                  <circle
                    cx="234"
                    cy="12"
                    r="10"
                    fill="#4BCC00"
                    opacity="0.3"
                    className="animate-ping"
                  />
                </svg>
              </div>

              {/* Bottom Mini Status */}
              <div className="flex items-center justify-between text-[11px] font-bold text-emerald-100/80">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="size-3.5 text-[#4BCC00]" />
                  Live CoinGecko Data
                </span>
                <span className="inline-flex items-center gap-1 text-[#14F195]">
                  <Swords className="size-3.5" />
                  Solo &amp; 1v1
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How to Navigate — 3 Animated Step Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-black tracking-wide text-[#19412D] uppercase">
            How to Navigate TailQuest
          </h2>
          <span className="text-xs font-bold text-slate-400">
            Click any card to jump in
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          {/* Card 1: Play */}
          <button
            type="button"
            onClick={onStartPlay}
            style={{ animationDelay: "0.08s" }}
            className="tq-card tq-fade-up group flex flex-col justify-between p-5 text-left transition hover:-translate-y-1 hover:border-[#4BCC00]"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-2xl border-2 border-[#2F8500] bg-[#4BCC00] text-[#0E281A]">
                  <Gamepad2 className="size-5" />
                </span>
                <span className="rounded-lg bg-[#4BCC00]/15 px-2 py-0.5 text-[11px] font-black text-[#19412D]">
                  STEP 1
                </span>
              </div>
              <h3 className="mt-3.5 text-base font-black text-[#19412D]">
                Play the Game
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Pick <strong>Beginner</strong>, <strong>Intermediate</strong>, or{" "}
                <strong>Advanced</strong>. Answer 5 shuffled rounds Solo or send
                a <strong>1v1 Duel</strong> link to a friend.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-extrabold text-[#2F8500] transition group-hover:translate-x-0.5">
              Play now <ArrowRight className="size-3.5" />
            </span>
          </button>

          {/* Card 2: Token X-Ray */}
          <button
            type="button"
            onClick={onGoToXRay}
            style={{ animationDelay: "0.16s" }}
            className="tq-card tq-fade-up group flex flex-col justify-between p-5 text-left transition hover:-translate-y-1 hover:border-[#19412D]"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-2xl border-2 border-[#0D261A] bg-[#19412D] text-[#14F195]">
                  <Search className="size-5" />
                </span>
                <span className="rounded-lg bg-[#14F195]/25 px-2 py-0.5 text-[11px] font-black text-[#19412D]">
                  STEP 2
                </span>
              </div>
              <h3 className="mt-3.5 text-base font-black text-[#19412D]">
                Token X-Ray
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Check any Solana coin in plain English — see if it&apos;s{" "}
                <strong>Safe</strong>, <strong>Caution</strong>, or{" "}
                <strong>High Risk</strong> before swapping via Jupiter.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-extrabold text-[#19412D] transition group-hover:translate-x-0.5">
              Inspect a coin <ArrowRight className="size-3.5" />
            </span>
          </button>

          {/* Card 3: My Wallet */}
          <button
            type="button"
            onClick={onGoToWallet}
            style={{ animationDelay: "0.24s" }}
            className="tq-card tq-fade-up group flex flex-col justify-between p-5 text-left transition hover:-translate-y-1 hover:border-[#10B981]"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-2xl border-2 border-[#0F766E] bg-[#14F195] text-[#0E281A]">
                  <Wallet className="size-5" />
                </span>
                <span className="rounded-lg bg-[#4BCC00]/15 px-2 py-0.5 text-[11px] font-black text-[#19412D]">
                  STEP 3
                </span>
              </div>
              <h3 className="mt-3.5 text-base font-black text-[#19412D]">
                Grade My Wallet
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Connect Phantom/Solflare — or try our{" "}
                <strong>Sample Wallet</strong> — to get an instant safety grade
                and save score trophies on Solana.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-extrabold text-[#19412D] transition group-hover:translate-x-0.5">
              Check wallet IQ <ArrowRight className="size-3.5" />
            </span>
          </button>
        </div>
      </section>
    </div>
  );
}
