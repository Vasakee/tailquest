"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Flame,
  Gift,
  HelpCircle,
  Lightbulb,
  RefreshCw,
  Scissors,
  Search,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  User,
  Users,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { useWallet } from "@solana/wallet-adapter-react";
import { Connection, Transaction } from "@solana/web3.js";
import type {
  ChallengeRound,
  DailyChallenge,
  Difficulty,
} from "@/lib/challenge-engine";
import {
  buildRecordScoreInstruction,
  DEVNET_RPC_URL,
  TAILQUEST_PROGRAM_ID,
} from "@/lib/solana-program";
import { playGameSound } from "@/lib/game-fx";
import { ConfettiBurst } from "./ConfettiBurst";
import { Sparkline } from "./Sparkline";

const KEYCAPS = ["A", "B", "C", "D", "E", "F"];

interface RoundResult {
  roundNumber: number;
  points: number;
  status: "win" | "partial" | "miss";
}

export interface IncomingDuel {
  seed: string;
  difficulty: Difficulty;
  challengerName: string;
  targetScore: number | null;
}

interface PlayViewProps {
  username: string;
  onChangeUsername: (name: string) => void;
  onInspectToken: (mint: string) => void;
  onGoToWallet: () => void;
  onGoToLeaderboard: () => void;
  onOpenRewards: () => void;
  onStreakChange: (streak: number) => void;
  onEarnXp: (amount: number) => void;
  lifelinesAvailable: number;
  onUseLifeline: () => void;
  equippedBadge: string | null;
  externalDuel?: IncomingDuel | null;
  onClearExternalDuel?: () => void;
  muted: boolean;
}

const DIFFICULTY_META: Record<
  Difficulty,
  { label: string; desc: string; pill: string }
> = {
  beginner: {
    label: "Beginner",
    desc: "Helpful hints on · Clear choices · No timer",
    pill: "bg-emerald-500 border-emerald-700 text-white",
  },
  intermediate: {
    label: "Intermediate",
    desc: "Optional hints · Harder pairs · No timer",
    pill: "bg-amber-500 border-amber-700 text-white",
  },
  advanced: {
    label: "Advanced",
    desc: "20s timer · No hints · Tight matchups",
    pill: "bg-slate-900 border-slate-950 text-white",
  },
};

export function PlayView({
  username,
  onChangeUsername,
  onInspectToken,
  onGoToWallet,
  onGoToLeaderboard,
  onOpenRewards,
  onStreakChange,
  onEarnXp,
  lifelinesAvailable,
  onUseLifeline,
  equippedBadge,
  externalDuel,
  onClearExternalDuel,
  muted,
}: PlayViewProps) {
  const { publicKey, sendTransaction } = useWallet();

  // Mode & Difficulty state
  const [playStyle, setPlayStyle] = useState<"solo" | "duel">("solo");
  const [soloSubMode, setSoloSubMode] = useState<"daily" | "practice">("daily");
  const [difficulty, setDifficulty] = useState<Difficulty>("beginner");
  const [incomingDuel, setIncomingDuel] = useState<IncomingDuel | null>(null);
  const playerName = username;
  const setPlayerName = onChangeUsername;
  const [copiedDuelLink, setCopiedDuelLink] = useState(false);

  // Beginner onboarding guide
  const [showGuide, setShowGuide] = useState(true);
  const [showHintToggle, setShowHintToggle] = useState(false);

  // Challenge & gameplay state
  const [challenge, setChallenge] = useState<DailyChallenge | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedBasket, setSelectedBasket] = useState<string[]>([]);
  const [eliminatedIds, setEliminatedIds] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [results, setResults] = useState<RoundResult[]>([]);
  const [combo, setCombo] = useState(0);
  const [confettiOn, setConfettiOn] = useState(false);
  const [finished, setFinished] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  // Post-game actions
  const [copiedScore, setCopiedScore] = useState(false);
  const [copiedBlink, setCopiedBlink] = useState(false);
  const [lockingChain, setLockingChain] = useState(false);
  const [txSig, setTxSig] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);
  const [postingLb, setPostingLb] = useState(false);
  const [postedLb, setPostedLb] = useState(false);

  // Sync external duel triggered from the Leaderboard "Challenge" button
  useEffect(() => {
    if (externalDuel) {
      setIncomingDuel(externalDuel);
      setPlayStyle("duel");
      setDifficulty(externalDuel.difficulty);
    }
  }, [externalDuel]);

  const triggerConfetti = useCallback(() => {
    setConfettiOn(true);
    setTimeout(() => setConfettiOn(false), 1600);
  }, []);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const duelSeed = params.get("duel");
      const diffParam = params.get("diff") as Difficulty | null;
      const by = params.get("by");
      const target = params.get("target");

      if (localStorage.getItem("tq_guide_dismissed") === "1") {
        setShowGuide(false);
      }

      if (duelSeed) {
        const validDiff: Difficulty =
          diffParam === "intermediate" || diffParam === "advanced"
            ? diffParam
            : "beginner";
        setIncomingDuel({
          seed: duelSeed,
          difficulty: validDiff,
          challengerName: by || "A Friend",
          targetScore: target ? Number(target) : null,
        });
        setPlayStyle("duel");
        setDifficulty(validDiff);
      }
    } catch {
      // ignore
    }
  }, []);

  const loadChallenge = useCallback(
    async (
      mode: "daily" | "practice" | "duel",
      diff: Difficulty,
      fixedSeed?: string
    ) => {
      setLoading(true);
      setError(null);
      setCurrentIdx(0);
      setSelectedId(null);
      setSelectedBasket([]);
      setEliminatedIds([]);
      setRevealed(false);
      setShowHintToggle(false);
      setResults([]);
      setCombo(0);
      setFinished(false);
      setTxSig(null);
      setTxError(null);
      setPostedLb(false);

      try {
        const seedParam = fixedSeed
          ? `&seed=${encodeURIComponent(fixedSeed)}`
          : mode !== "daily"
          ? `&seed=${mode}-${Date.now()}-${Math.floor(Math.random() * 9999)}`
          : "";
        const res = await fetch(
          `/api/challenge?mode=${mode}&difficulty=${diff}${seedParam}`
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load challenge");
        const loaded = json as DailyChallenge;
        setChallenge(loaded);
        setTimeLeft(loaded.timeLimitSeconds);
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "Could not load today's game"
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (playStyle === "duel") {
      loadChallenge(
        "duel",
        incomingDuel?.difficulty ?? difficulty,
        incomingDuel?.seed
      );
    } else {
      loadChallenge(soloSubMode, difficulty);
    }
  }, [playStyle, soloSubMode, difficulty, incomingDuel, loadChallenge]);

  const currentRound: ChallengeRound | undefined =
    challenge?.rounds[currentIdx];

  // 20s timer for Advanced mode
  useEffect(() => {
    if (
      !challenge?.timeLimitSeconds ||
      revealed ||
      finished ||
      loading ||
      timeLeft === null
    ) {
      return;
    }
    if (timeLeft <= 0) {
      setRevealed(true);
      setCombo(0);
      playGameSound("wrong", muted);
      if (currentRound) {
        setResults((prev) => [
          ...prev,
          { roundNumber: currentRound.roundNumber, points: 0, status: "miss" },
        ]);
      }
      return;
    }
    const id = setTimeout(
      () => setTimeLeft((t) => (t !== null ? t - 1 : null)),
      1000
    );
    return () => clearTimeout(id);
  }, [
    challenge?.timeLimitSeconds,
    revealed,
    finished,
    loading,
    timeLeft,
    currentRound,
    muted,
  ]);

  const totalScore = results.reduce((sum, r) => sum + r.points, 0);

  const recordStreakIfDaily = useCallback(
    (finalScore: number) => {
      if (playStyle !== "solo" || soloSubMode !== "daily" || !challenge) return;
      try {
        const lastDay = localStorage.getItem("tq_last_day");
        const today = new Date().toISOString().slice(0, 10);
        const prevStreak = Number(localStorage.getItem("tq_streak") || "0");
        if (lastDay !== today) {
          const nextStreak = prevStreak + 1;
          localStorage.setItem("tq_last_day", today);
          localStorage.setItem("tq_streak", String(nextStreak));
          localStorage.setItem("tq_last_score", String(finalScore));
          onStreakChange(nextStreak);
        }
      } catch {
        // ignore
      }
    },
    [playStyle, soloSubMode, challenge, onStreakChange]
  );

  const handleSingleChoice = (optionId: string) => {
    if (revealed || !currentRound) return;
    setSelectedId(optionId);
    setRevealed(true);

    const isCorrect = optionId === currentRound.correctOptionId;
    const pts = isCorrect ? currentRound.maxPoints : 0;

    if (isCorrect) {
      setCombo((c) => c + 1);
      onEarnXp(pts);
      playGameSound("correct", muted);
      triggerConfetti();
    } else {
      setCombo(0);
      playGameSound("wrong", muted);
    }

    setResults((prev) => [
      ...prev,
      {
        roundNumber: currentRound.roundNumber,
        points: pts,
        status: isCorrect ? "win" : "miss",
      },
    ]);
  };

  const handleToggleBasket = (optionId: string) => {
    if (revealed || !currentRound) return;
    playGameSound("click", muted);
    const limit = currentRound.pickCount ?? 3;
    setSelectedBasket((prev) => {
      if (prev.includes(optionId)) return prev.filter((id) => id !== optionId);
      if (prev.length >= limit) return prev;
      return [...prev, optionId];
    });
  };

  const handleSubmitBasket = () => {
    if (revealed || !currentRound) return;
    const limit = currentRound.pickCount ?? 3;
    if (selectedBasket.length < limit) return;

    const pickedOpts = currentRound.options.filter((o) =>
      selectedBasket.includes(o.id)
    );
    const avgReturn =
      pickedOpts.reduce((s, o) => s + (o.metricValue ?? 0), 0) /
      Math.max(1, pickedOpts.length);
    const bench = currentRound.benchmarkReturnPct ?? 0;

    let pts = 80;
    let status: RoundResult["status"] = "miss";
    if (avgReturn >= bench) {
      pts = currentRound.maxPoints;
      status = "win";
      setCombo((c) => c + 1);
      playGameSound("correct", muted);
      triggerConfetti();
    } else if (avgReturn >= bench - 3) {
      pts = 120;
      status = "partial";
      playGameSound("correct", muted);
    } else {
      setCombo(0);
      playGameSound("wrong", muted);
    }

    onEarnXp(pts);
    setRevealed(true);
    setResults((prev) => [
      ...prev,
      { roundNumber: currentRound.roundNumber, points: pts, status },
    ]);
  };

  const handleNext = () => {
    if (!challenge) return;
    if (currentIdx + 1 >= challenge.rounds.length) {
      setFinished(true);
      recordStreakIfDaily(totalScore);
      playGameSound("victory", muted);
      triggerConfetti();
    } else {
      playGameSound("click", muted);
      setCurrentIdx((i) => i + 1);
      setSelectedId(null);
      setSelectedBasket([]);
      setEliminatedIds([]);
      setRevealed(false);
      setShowHintToggle(false);
      setTimeLeft(challenge.timeLimitSeconds);
    }
  };

  const emojiGrid = results
    .map((r) =>
      r.status === "win" ? "🟩" : r.status === "partial" ? "🟨" : "🟥"
    )
    .join("");

  const handleCopyScore = async () => {
    if (!challenge) return;
    const text = `TailQuest (${DIFFICULTY_META[challenge.difficulty].label})\n${emojiGrid} ${totalScore}/1000\nCan you beat my score on today's 60-second Solana market game?`;
    await navigator.clipboard.writeText(text);
    setCopiedScore(true);
    setTimeout(() => setCopiedScore(false), 2000);
  };

  const handleCopyDuelLink = async (includeScore: boolean) => {
    if (!challenge) return;
    const url = new URL(window.location.origin);
    url.searchParams.set("duel", challenge.seed);
    url.searchParams.set("diff", challenge.difficulty);
    url.searchParams.set("by", playerName.trim() || "Your Friend");
    if (includeScore) {
      url.searchParams.set("target", String(totalScore));
    }
    await navigator.clipboard.writeText(url.toString());
    setCopiedDuelLink(true);
    setTimeout(() => setCopiedDuelLink(false), 2500);
  };

  const handleCopyBlink = async () => {
    const blinkUrl = `https://dial.to/?action=solana-action:${encodeURIComponent(
      `${window.location.origin}/api/actions/play`
    )}`;
    await navigator.clipboard.writeText(blinkUrl);
    setCopiedBlink(true);
    setTimeout(() => setCopiedBlink(false), 2000);
  };

  const handleLockOnChain = async () => {
    if (!publicKey || !challenge) return;
    setLockingChain(true);
    setTxError(null);
    try {
      const devnetConn = new Connection(DEVNET_RPC_URL, "confirmed");
      const baseName = playerName.trim() || "AnonGecko";
      const ix = await buildRecordScoreInstruction({
        authority: publicKey,
        nickname: baseName,
        score: totalScore,
        difficulty: challenge.difficulty,
      });
      const tx = new Transaction().add(ix);
      const sig = await sendTransaction(tx, devnetConn);
      setTxSig(sig);
    } catch (e) {
      setTxError(
        e instanceof Error
          ? e.message
          : "Switch Phantom/Solflare to Devnet (or check SOL balance) and try again."
      );
    } finally {
      setLockingChain(false);
    }
  };

  const handlePostToLeaderboard = async () => {
    if (!challenge || postingLb || postedLb) return;
    setPostingLb(true);
    try {
      const savedStreak = Number(localStorage.getItem("tq_streak") || "1");
      const baseName = playerName.trim() || "AnonGecko";
      const displayName = equippedBadge ? `${baseName} ${equippedBadge}` : baseName;
      const res = await fetch("/api/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: displayName,
          wallet: publicKey?.toBase58() ?? null,
          score: totalScore,
          difficulty: challenge.difficulty,
          seed: challenge.seed,
          streak: Math.max(1, savedStreak),
          verifiedOnChain: Boolean(txSig),
        }),
      });
      if (res.ok) {
        setPostedLb(true);
      }
    } finally {
      setPostingLb(false);
    }
  };

  const dismissGuide = () => {
    setShowGuide(false);
    try {
      localStorage.setItem("tq_guide_dismissed", "1");
    } catch {
      // ignore
    }
  };

  // ---- Controls Bar ----
  const controlsBar = (
    <div className="space-y-3">
      {showGuide && (
        <div className="relative rounded-2xl border-2 border-emerald-300 border-b-4 bg-emerald-50 p-4 pr-10 text-sm text-slate-700">
          <button
            type="button"
            onClick={dismissGuide}
            aria-label="Close guide"
            className="absolute top-3 right-3 rounded-lg p-1 text-emerald-700 hover:bg-white"
          >
            <X className="size-4" />
          </button>
          <p className="font-extrabold text-emerald-950">
            🎮 New to crypto? Play &amp; learn in 60 seconds!
          </p>
          <p className="mt-1 text-xs leading-relaxed text-emerald-900/80">
            Answer <strong>5 quick rounds</strong> using real market data —{" "}
            <strong>zero money risked</strong> and no wallet needed. Earn XP,
            build streaks, or challenge a friend to a <strong>1v1 Duel</strong>!
          </p>
        </div>
      )}

      {incomingDuel && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#19412D] border-b-4 bg-[#19412D] px-4 py-3 text-xs text-white">
          <div className="flex items-center gap-2">
            <Swords className="size-4 text-[#14F195]" />
            <span>
              <strong className="text-[#14F195]">⚔️ 1v1 Friend Duel:</strong>{" "}
              {incomingDuel.targetScore !== null
                ? `Beat ${incomingDuel.challengerName}'s score of ${incomingDuel.targetScore}/1,000 on the exact same 5 questions!`
                : `${incomingDuel.challengerName} challenged you to the exact same 5 questions!`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setIncomingDuel(null);
              onClearExternalDuel?.();
              setPlayStyle("solo");
              window.history.replaceState({}, "", "/");
            }}
            className="font-bold text-[#14F195] underline"
          >
            Leave Duel
          </button>
        </div>
      )}

      {/* Chunky Mode & Level Pill Row (mobile-friendly full-width stacking) */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-3 gap-1 rounded-2xl border-2 border-slate-200 border-b-4 bg-white p-1 text-xs font-extrabold sm:inline-flex">
          <button
            type="button"
            onClick={() => {
              setIncomingDuel(null);
              setPlayStyle("solo");
              setSoloSubMode("daily");
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 transition ${
              playStyle === "solo" && soloSubMode === "daily"
                ? "bg-[#19412D] text-white"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <User className="size-3.5" />
            Solo Daily
          </button>
          <button
            type="button"
            onClick={() => {
              setIncomingDuel(null);
              setPlayStyle("solo");
              setSoloSubMode("practice");
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 transition ${
              playStyle === "solo" && soloSubMode === "practice"
                ? "bg-[#19412D] text-white"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <RefreshCw className="size-3.5" />
            Practice
          </button>
          <button
            type="button"
            onClick={() => setPlayStyle("duel")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 transition ${
              playStyle === "duel"
                ? "bg-[#19412D] text-[#14F195]"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Users className="size-3.5" />
            1v1 Duel
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-2xl border-2 border-slate-200 border-b-4 bg-white p-1 text-xs font-extrabold sm:inline-flex">
          {(["beginner", "intermediate", "advanced"] as Difficulty[]).map(
            (lvl) => (
              <button
                key={lvl}
                type="button"
                disabled={Boolean(incomingDuel)}
                onClick={() => setDifficulty(lvl)}
                className={`rounded-xl px-2.5 py-1.5 capitalize transition disabled:opacity-50 ${
                  difficulty === lvl
                    ? lvl === "beginner"
                      ? "bg-[#4BCC00] text-[#0E281A]"
                      : lvl === "intermediate"
                      ? "bg-[#14F195] text-[#0E281A]"
                      : "bg-[#19412D] text-[#14F195]"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {lvl}
              </button>
            )
          )}
        </div>
      </div>

      {playStyle === "duel" && !incomingDuel && challenge && !finished && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#D7E7DC] border-b-4 bg-white px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <Swords className="size-4 text-[#19412D]" />
            <span className="font-semibold text-slate-600">Your name:</span>
            <input
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              maxLength={18}
              className="w-28 rounded-xl border-2 border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-900 outline-none focus:border-[#4BCC00]"
            />
          </div>
          <button
            type="button"
            onClick={() => handleCopyDuelLink(false)}
            className="tq-btn-indigo inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-extrabold"
          >
            {copiedDuelLink ? (
              <Check className="size-3.5" />
            ) : (
              <Copy className="size-3.5" />
            )}
            {copiedDuelLink ? "Duel Link Copied!" : "Copy Invite Link"}
          </button>
        </div>
      )}
    </div>
  );

  // ---- Loading & Error States ----
  if (loading) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        {controlsBar}
        <div className="tq-card p-8">
          <div className="h-5 w-36 animate-pulse rounded-lg bg-slate-200" />
          <div className="mt-4 h-7 w-3/4 animate-pulse rounded-lg bg-slate-200" />
          <div className="mt-3 h-4 w-full animate-pulse rounded-lg bg-slate-100" />
          <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="h-36 animate-pulse rounded-2xl bg-slate-100" />
            <div className="h-36 animate-pulse rounded-2xl bg-slate-100" />
          </div>
          <p className="mt-5 text-center text-xs font-semibold text-slate-400">
            Shuffling live Solana pools &amp; market data from CoinGecko API…
          </p>
        </div>
      </div>
    );
  }

  if (error || !challenge) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        {controlsBar}
        <div className="tq-card border-red-200 p-6 text-center">
          <XCircle className="mx-auto size-9 text-red-500" />
          <h2 className="mt-3 text-lg font-extrabold text-slate-900">
            Couldn&apos;t load today&apos;s challenge
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {error || "Please check your CoinGecko API key in .env.local."}
          </p>
          <button
            onClick={() =>
              loadChallenge(
                playStyle === "duel" ? "duel" : soloSubMode,
                difficulty
              )
            }
            className="tq-btn-green mt-4 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold"
          >
            <RefreshCw className="size-4" />
            Try again
          </button>
        </div>
      </div>
    );
  }

  // ---- Victory / Summary Screen ----
  if (finished) {
    const explorerUrl = txSig
      ? `https://solscan.io/tx/${txSig}?cluster=devnet`
      : null;

    const duelWon =
      incomingDuel && incomingDuel.targetScore !== null
        ? totalScore > incomingDuel.targetScore
        : null;
    const duelTie =
      incomingDuel && incomingDuel.targetScore !== null
        ? totalScore === incomingDuel.targetScore
        : false;

    return (
      <div className="mx-auto max-w-xl space-y-5">
        <ConfettiBurst active={confettiOn} />
        <div className="tq-card tq-pop p-6 text-center sm:p-8">
          <div className="mx-auto flex size-16 items-center justify-center rounded-2xl border-2 border-amber-300 border-b-4 bg-amber-100 text-amber-600">
            {incomingDuel ? (
              <Swords className="size-8" />
            ) : (
              <Trophy className="size-8" />
            )}
          </div>
          <p className="mt-4 text-xs font-extrabold tracking-wider text-emerald-700 uppercase">
            {incomingDuel
              ? `1v1 Duel Complete · ${DIFFICULTY_META[challenge.difficulty].label}`
              : playStyle === "duel"
              ? `1v1 Duel Ready · ${DIFFICULTY_META[challenge.difficulty].label}`
              : `${soloSubMode === "daily" ? "Daily Quest Complete" : "Practice Run Complete"} · ${DIFFICULTY_META[challenge.difficulty].label}`}
          </p>

          {incomingDuel && incomingDuel.targetScore !== null ? (
            <div className="mt-3 rounded-2xl border-2 border-[#19412D] bg-[#19412D] p-4 text-white">
              <p className="text-xl font-black text-[#14F195]">
                {duelWon
                  ? `🏆 You beat ${incomingDuel.challengerName}!`
                  : duelTie
                  ? `🤝 Dead heat with ${incomingDuel.challengerName}!`
                  : `😅 ${incomingDuel.challengerName} took this round!`}
              </p>
              <div className="mt-2 flex items-center justify-center gap-6 text-sm font-black">
                <span className="text-[#4BCC00]">You: {totalScore}</span>
                <span className="text-emerald-200/60">vs</span>
                <span className="text-white">
                  {incomingDuel.challengerName}: {incomingDuel.targetScore}
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-2">
              <h2 className="text-5xl font-black tracking-tight text-slate-900">
                {totalScore}{" "}
                <span className="text-xl font-bold text-slate-400">/ 1,000</span>
              </h2>
              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800">
                +{totalScore} XP Earned!
              </span>
            </div>
          )}

          <div
            className="mt-4 text-3xl tracking-widest"
            aria-label="Round results"
          >
            {emojiGrid}
          </div>
          <p className="mt-2 text-sm font-medium text-slate-600">
            {totalScore >= 800
              ? "Legendary read! You spot long-tail winners like a pro."
              : totalScore >= 500
              ? "Nice run — send a 1v1 Duel link to a friend or level up to Intermediate!"
              : "Every round builds your market instinct. Try a fresh shuffled run!"}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              onClick={() => handleCopyDuelLink(true)}
              className="tq-btn-indigo inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold"
            >
              {copiedDuelLink ? (
                <Check className="size-4" />
              ) : (
                <Swords className="size-4" />
              )}
              {copiedDuelLink
                ? "Challenge Link Copied!"
                : "Challenge a Friend"}
            </button>

            <button
              onClick={handleCopyScore}
              className="tq-btn-dark inline-flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-extrabold"
            >
              {copiedScore ? (
                <Check className="size-4 text-emerald-400" />
              ) : (
                <Copy className="size-4" />
              )}
              {copiedScore ? "Copied!" : "Share Score"}
            </button>

            <button
              onClick={handleCopyBlink}
              className="inline-flex items-center gap-2 rounded-2xl border-2 border-slate-200 border-b-4 bg-white px-4 py-2.5 text-sm font-extrabold text-slate-700 transition hover:bg-slate-50 active:translate-y-0.5 active:border-b-2"
            >
              {copiedBlink ? (
                <Check className="size-4 text-emerald-600" />
              ) : (
                <Zap className="size-4 text-emerald-600" />
              )}
              {copiedBlink ? "Copied!" : "Playable Blink"}
            </button>
          </div>

          {/* Post Score to Global Leaderboard */}
          <div className="mt-6 rounded-2xl border-2 border-[#D7E7DC] bg-[#F4FAF6] p-4 text-left">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="size-4 shrink-0 text-[#2F8500]" />
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  maxLength={20}
                  placeholder="Your nickname"
                  className="w-36 rounded-xl border-2 border-[#D7E7DC] bg-white px-3 py-1.5 text-xs font-bold text-[#19412D] outline-none focus:border-[#4BCC00]"
                />
              </div>
              {postedLb ? (
                <button
                  type="button"
                  onClick={onGoToLeaderboard}
                  className="tq-btn-indigo inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
                >
                  <Trophy className="size-3.5" />
                  Ranked! View Leaderboard
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handlePostToLeaderboard}
                  disabled={postingLb}
                  className="tq-btn-green inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold disabled:opacity-60"
                >
                  <Trophy className="size-3.5" />
                  {postingLb ? "Posting…" : "Post to Leaderboard"}
                </button>
              )}
            </div>
          </div>

          {/* On-Chain Trophy */}
          <div className="mt-3 rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 p-4 text-left">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-extrabold text-slate-900">
                  🏅 Save your score PDA on Solana Devnet
                </p>
                <p className="text-xs text-slate-600">
                  Updates your on-chain PlayerProfile PDA via Anchor program{" "}
                  <span className="font-mono text-[11px] font-bold text-[#19412D]">
                    {TAILQUEST_PROGRAM_ID.toBase58().slice(0, 6)}…
                    {TAILQUEST_PROGRAM_ID.toBase58().slice(-4)}
                  </span>
                  .
                </p>
              </div>
              {publicKey ? (
                <button
                  onClick={handleLockOnChain}
                  disabled={lockingChain || Boolean(txSig)}
                  className="tq-btn-green inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold disabled:opacity-60"
                >
                  <ShieldCheck className="size-4" />
                  {txSig
                    ? "Saved On-Chain"
                    : lockingChain
                    ? "Signing…"
                    : "Save Trophy"}
                </button>
              ) : (
                <span className="text-xs font-bold text-emerald-800">
                  Connect wallet in top bar
                </span>
              )}
            </div>
            {explorerUrl && (
              <a
                href={explorerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-emerald-700 underline"
              >
                View trophy on Solscan <ExternalLink className="size-3" />
              </a>
            )}
            {txError && (
              <p className="mt-2 text-xs font-semibold text-red-600">
                {txError}
              </p>
            )}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-2.5 border-t-2 border-slate-100 pt-5 sm:grid-cols-3">
            <button
              onClick={() => {
                setIncomingDuel(null);
                setPlayStyle("solo");
                setSoloSubMode("practice");
                loadChallenge("practice", difficulty);
              }}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-slate-200 border-b-4 bg-white px-4 py-2.5 text-sm font-extrabold text-slate-700 transition hover:bg-slate-50 active:translate-y-0.5 active:border-b-2"
            >
              <RefreshCw className="size-4" />
              Practice
            </button>
            <button
              onClick={onOpenRewards}
              className="tq-btn-indigo inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold"
            >
              <Gift className="size-4" />
              Spend XP
            </button>
            <button
              onClick={onGoToWallet}
              className="tq-btn-green inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold"
            >
              <Sparkles className="size-4" />
              My Wallet
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!currentRound) return null;

  const basketAvgReturn =
    currentRound.type === "beat-sol" && selectedBasket.length > 0
      ? currentRound.options
          .filter((o) => selectedBasket.includes(o.id))
          .reduce((s, o) => s + (o.metricValue ?? 0), 0) /
        selectedBasket.length
      : 0;

  const lastResult = revealed ? results[results.length - 1] : null;
  const shouldShowHint =
    difficulty === "beginner" ||
    (difficulty === "intermediate" && showHintToggle);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <ConfettiBurst active={confettiOn} />
      {controlsBar}

      {/* Live Game HUD: Player Tag, Combo, Timer, Score */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-lg bg-[#EEF7F1] px-2.5 py-1 font-extrabold text-[#19412D]">
            <User className="size-3 text-[#2F8500]" />
            {username.trim() || "Guest"}
            {equippedBadge ? ` · ${equippedBadge}` : ""}
          </span>
          <span className="hidden font-semibold text-slate-500 sm:inline">
            {DIFFICULTY_META[difficulty].desc}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {combo >= 2 && (
            <span className="tq-pop inline-flex items-center gap-1 rounded-full border-2 border-orange-300 bg-orange-100 px-2.5 py-0.5 font-black text-orange-700">
              🔥 {combo}x COMBO
            </span>
          )}
          {timeLeft !== null && !revealed && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-black ${
                timeLeft <= 5
                  ? "animate-pulse bg-red-500 text-white"
                  : "bg-slate-900 text-white"
              }`}
            >
              <Clock className="size-3.5" />
              {timeLeft}s
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-full border-2 border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-extrabold text-emerald-800">
            <Flame className="size-3.5 fill-emerald-500 text-emerald-600" />
            {totalScore} pts
          </span>
        </div>
      </div>

      {/* Chunky 5-Stage Progress Bar */}
      <div className="grid grid-cols-5 gap-2">
        {challenge.rounds.map((r, idx) => {
          const res = results[idx];
          let barClass = "bg-[#DCECE1]";
          if (res?.status === "win") barClass = "bg-[#4BCC00]";
          else if (res?.status === "partial") barClass = "bg-amber-400";
          else if (res?.status === "miss") barClass = "bg-red-400";
          else if (idx === currentIdx) barClass = "bg-[#19412D]";
          return (
            <div
              key={r.roundNumber}
              className={`h-2.5 rounded-full transition-all duration-300 ${barClass}`}
            />
          );
        })}
      </div>

      {/* Main Chunky Game Card */}
      <div className="tq-card p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-xl border-2 border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-800">
            {currentRound.badge}
          </span>
          <div className="flex items-center gap-2">
            {!revealed &&
              currentRound.type !== "beat-sol" &&
              currentRound.options.length >= 3 &&
              eliminatedIds.length === 0 && (
                <button
                  type="button"
                  disabled={lifelinesAvailable <= 0}
                  onClick={() => {
                    const wrongOpts = currentRound.options.filter(
                      (o) => o.id !== currentRound.correctOptionId
                    );
                    if (wrongOpts.length > 0) {
                      setEliminatedIds([wrongOpts[0].id]);
                      onUseLifeline();
                      playGameSound("click", muted);
                    }
                  }}
                  title="Eliminate one wrong option"
                  className="inline-flex items-center gap-1 rounded-xl border-2 border-[#D7E7DC] bg-[#F4FAF6] px-2.5 py-1 text-[11px] font-extrabold text-[#19412D] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Scissors className="size-3 text-[#2F8500]" />
                  50/50 ({lifelinesAvailable})
                </button>
              )}
            <span className="rounded-xl bg-amber-100 px-2.5 py-1 text-xs font-black text-amber-800">
              +{currentRound.maxPoints} XP
            </span>
          </div>
        </div>

        <h1 className="mt-3.5 text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
          {currentRound.title}
        </h1>
        <p className="mt-1.5 text-sm font-medium text-slate-600">
          {currentRound.prompt}
        </p>

        {/* Beginner Hint */}
        {!revealed && shouldShowHint && (
          <div className="mt-3.5 flex items-start gap-2 rounded-2xl border-2 border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-950">
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-500" />
            <span>
              <strong>Hint:</strong> {currentRound.hint}
            </span>
          </div>
        )}
        {!revealed && difficulty === "intermediate" && !showHintToggle && (
          <button
            type="button"
            onClick={() => setShowHintToggle(true)}
            className="mt-2.5 inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-emerald-700"
          >
            <HelpCircle className="size-3.5" />
            Need a hint?
          </button>
        )}

        {/* Chart Detective Visual */}
        {currentRound.type === "chart-detective" &&
          currentRound.chartVisible &&
          currentRound.chartFull && (
            <div className="mt-5 rounded-2xl border-2 border-slate-200 bg-slate-50 p-4">
              <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-500">
                <span>
                  {revealed
                    ? `${currentRound.hiddenAssetName} (${currentRound.hiddenAssetSymbol}) — Full 7-Day Chart`
                    : "Mystery Coin — First Part of the Week"}
                </span>
                {!revealed && (
                  <span className="rounded-lg bg-slate-900 px-2 py-0.5 text-[11px] font-extrabold text-white">
                    ??? Next Move
                  </span>
                )}
              </div>
              <Sparkline
                data={
                  revealed ? currentRound.chartFull : currentRound.chartVisible
                }
                splitIndex={
                  revealed ? currentRound.chartVisible.length : undefined
                }
                height={115}
              />
            </div>
          )}

        {/* Tactile 3D Answer Tiles */}
        <div
          className={`mt-5 grid gap-3.5 ${
            currentRound.type === "chart-detective"
              ? "grid-cols-1"
              : "grid-cols-1 sm:grid-cols-2"
          }`}
        >
          {currentRound.options.map((opt, idx) => {
            const isEliminated = eliminatedIds.includes(opt.id);
            const isSelected =
              currentRound.type === "beat-sol"
                ? selectedBasket.includes(opt.id)
                : selectedId === opt.id;
            const isCorrect = opt.id === currentRound.correctOptionId;

            let cardStyle =
              "border-slate-200 border-b-slate-300 bg-white hover:border-emerald-400 hover:border-b-emerald-500 hover:-translate-y-0.5 active:translate-y-0.5 active:border-b-2";
            if (isEliminated && !revealed) {
              cardStyle =
                "pointer-events-none border-slate-200 border-b-slate-200 bg-slate-100 opacity-35 line-through";
            } else if (currentRound.type === "beat-sol" && !revealed && isSelected) {
              cardStyle =
                "border-emerald-500 border-b-emerald-700 bg-emerald-50/70";
            } else if (revealed && currentRound.type !== "beat-sol") {
              if (isCorrect) {
                cardStyle =
                  "border-emerald-500 border-b-emerald-700 bg-emerald-50/80";
              } else if (isSelected && !isCorrect) {
                cardStyle = "border-red-400 border-b-red-600 bg-red-50/80";
              } else {
                cardStyle =
                  "border-slate-200 border-b-slate-200 bg-slate-50/60 opacity-70";
              }
            } else if (revealed && currentRound.type === "beat-sol") {
              cardStyle = isSelected
                ? "border-emerald-500 border-b-emerald-700 bg-emerald-50/70"
                : "border-slate-200 border-b-slate-200 bg-slate-50/50 opacity-70";
            }

            return (
              <div
                key={opt.id}
                role="button"
                tabIndex={0}
                onClick={() =>
                  currentRound.type === "beat-sol"
                    ? handleToggleBasket(opt.id)
                    : handleSingleChoice(opt.id)
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    if (currentRound.type === "beat-sol") {
                      handleToggleBasket(opt.id);
                    } else {
                      handleSingleChoice(opt.id);
                    }
                  }
                }}
                className={`cursor-pointer rounded-2xl border-2 border-b-4 p-4 text-left transition-all ${cardStyle}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {/* Keycap Badge */}
                    <span
                      className={`flex size-7 shrink-0 items-center justify-center rounded-lg border-2 text-xs font-black ${
                        isSelected
                          ? "border-emerald-600 bg-emerald-500 text-white"
                          : "border-slate-200 bg-slate-100 text-slate-600"
                      }`}
                    >
                      {KEYCAPS[idx] ?? idx + 1}
                    </span>

                    {opt.imageUrl &&
                      (currentRound.type !== "rug-or-real" || revealed) && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={opt.imageUrl}
                          alt={opt.label}
                          className="size-8 rounded-full border-2 border-white bg-white object-cover shadow-xs"
                        />
                      )}
                    <div>
                      <p className="text-sm font-extrabold text-slate-900">
                        {currentRound.type === "rug-or-real" &&
                        revealed &&
                        opt.sublabel
                          ? opt.sublabel
                          : opt.label}
                      </p>
                      {opt.sublabel &&
                        (currentRound.type !== "rug-or-real" || !revealed) && (
                          <p className="text-xs font-medium text-slate-500">
                            {currentRound.type === "rug-or-real"
                              ? "Name hidden until reveal"
                              : opt.sublabel}
                          </p>
                        )}
                    </div>
                  </div>

                  {revealed && opt.metricDisplay && (
                    <span
                      className={`shrink-0 rounded-xl px-2.5 py-0.5 text-xs font-black ${
                        (opt.metricValue ?? 0) >= 0
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {opt.metricDisplay}
                    </span>
                  )}
                </div>

                {opt.clues && (
                  <div className="mt-3 grid grid-cols-2 gap-2 border-t-2 border-slate-100 pt-3">
                    {opt.clues.map((clue) => (
                      <div key={clue.label}>
                        <p className="text-[11px] font-semibold text-slate-400">
                          {clue.label}
                        </p>
                        <p className="text-xs font-extrabold text-slate-800">
                          {clue.value}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {revealed && opt.sparkline && opt.sparkline.length > 2 && (
                  <div className="mt-3">
                    <Sparkline
                      data={opt.sparkline}
                      height={42}
                      positive={(opt.metricValue ?? 0) >= 0}
                    />
                  </div>
                )}

                {revealed && opt.mint && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onInspectToken(opt.mint!);
                    }}
                    className="mt-3 inline-flex items-center gap-1 rounded-xl border-2 border-emerald-200 bg-white px-2.5 py-1 text-xs font-extrabold text-emerald-700 transition hover:bg-emerald-50"
                  >
                    <Search className="size-3" />
                    Inspect in X-Ray &amp; Swap
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Submit Basket Button */}
        {currentRound.type === "beat-sol" && !revealed && (
          <div className="mt-5 flex items-center justify-between gap-3">
            <p className="text-xs font-bold text-slate-500">
              Selected{" "}
              <strong className="text-slate-900">
                {selectedBasket.length} / {currentRound.pickCount ?? 3}
              </strong>{" "}
              coins
            </p>
            <button
              onClick={handleSubmitBasket}
              disabled={selectedBasket.length < (currentRound.pickCount ?? 3)}
              className="tq-btn-green inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-40"
            >
              Lock Basket
              <ArrowRight className="size-4" />
            </button>
          </div>
        )}

        {/* Punchy Reveal Banner */}
        {revealed && lastResult && (
          <div
            className={`tq-pop mt-5 rounded-2xl border-2 p-4 ${
              lastResult.status === "win"
                ? "border-emerald-300 bg-emerald-50"
                : lastResult.status === "partial"
                ? "border-amber-300 bg-amber-50"
                : "border-slate-300 bg-slate-50"
            }`}
          >
            <div className="flex items-start gap-3">
              {lastResult.status === "win" ? (
                <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-emerald-600" />
              ) : (
                <XCircle className="mt-0.5 size-6 shrink-0 text-amber-600" />
              )}
              <div className="flex-1">
                <p className="text-base font-black text-slate-900">
                  {lastResult.status === "win"
                    ? `Spot on! +${lastResult.points} XP 🎉`
                    : lastResult.status === "partial"
                    ? `Close! +${lastResult.points} XP`
                    : timeLeft === 0
                    ? "Time's up! Here's what happened"
                    : "Not quite — here's the real data"}
                </p>
                <p className="mt-1 text-sm font-bold text-slate-800">
                  {currentRound.type === "beat-sol"
                    ? `Your basket averaged ${basketAvgReturn >= 0 ? "+" : ""}${basketAvgReturn.toFixed(2)}% vs ${currentRound.revealHeadline}`
                    : currentRound.revealHeadline}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {currentRound.revealDetail}
                </p>

                <div className="mt-3 rounded-xl border-2 border-slate-200/80 bg-white px-3 py-2 text-xs text-slate-700">
                  <strong className="text-emerald-700">💡 Takeaway:</strong>{" "}
                  {currentRound.beginnerTakeaway}
                </div>

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-400">
                    Data by CoinGecko API
                  </span>
                  <div className="flex items-center gap-2">
                    {currentRound.hiddenAssetMint && (
                      <button
                        onClick={() =>
                          onInspectToken(currentRound.hiddenAssetMint!)
                        }
                        className="inline-flex items-center gap-1 rounded-xl border-2 border-emerald-200 bg-white px-3 py-2 text-xs font-extrabold text-emerald-700 hover:bg-emerald-50"
                      >
                        <Search className="size-3" />
                        Inspect {currentRound.hiddenAssetSymbol}
                      </button>
                    )}
                    <button
                      onClick={handleNext}
                      className="tq-btn-green inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-extrabold"
                    >
                      {currentIdx + 1 >= challenge.rounds.length
                        ? "See Final Score"
                        : "Next Round"}
                      <ArrowRight className="size-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
