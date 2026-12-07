"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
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
  Lock,
  RefreshCw,
  Scissors,
  Search,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  User,
  Users,
  Wallet,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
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
import type { DuelRoom } from "@/app/api/duel/route";
import type { NotificationKind } from "./NotificationCenter";
import { ConfettiBurst } from "./ConfettiBurst";
import { Sparkline } from "./Sparkline";

const KEYCAPS = ["A", "B", "C", "D", "E", "F"];
const DUEL_TIMER_OPTIONS: Array<number | null> = [null, 15, 20, 30];
const GENERIC_NAMES = new Set(["player", "guest", "anon", "anongecko"]);

interface RoundResult {
  roundNumber: number;
  points: number;
  status: "win" | "partial" | "miss";
}

interface PersistedRunState {
  seed: string;
  currentIdx: number;
  results: RoundResult[];
  combo: number;
  finished: boolean;
  roundDeadlineMs: number | null;
}

export interface IncomingDuel {
  code?: string;
  seed: string;
  difficulty: Difficulty;
  timerSeconds?: number | null;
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
  onNotify?: (
    kind: NotificationKind,
    title: string,
    body: string,
    actionLabel?: string,
    onAction?: () => void
  ) => void;
  lifelinesAvailable: number;
  onUseLifeline: () => void;
  equippedBadge: string | null;
  externalDuel?: IncomingDuel | null;
  onClearExternalDuel?: () => void;
  muted: boolean;
}

const DIFFICULTY_META: Record<
  Difficulty,
  { label: string; desc: string }
> = {
  beginner: {
    label: "Beginner",
    desc: "Helpful hints on · Clear choices",
  },
  intermediate: {
    label: "Intermediate",
    desc: "Optional hints · Harder pairs",
  },
  advanced: {
    label: "Advanced",
    desc: "20s timer · No hints · Tight matchups",
  },
};

function loadSavedRun(seed: string): PersistedRunState | null {
  try {
    const raw = localStorage.getItem(`tq_run_${seed}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedRunState;
    if (parsed && parsed.seed === seed && Array.isArray(parsed.results)) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function saveRun(state: PersistedRunState) {
  try {
    localStorage.setItem(`tq_run_${state.seed}`, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function PlayView({
  username,
  onChangeUsername,
  onInspectToken,
  onGoToWallet,
  onGoToLeaderboard,
  onOpenRewards,
  onStreakChange,
  onEarnXp,
  onNotify,
  lifelinesAvailable,
  onUseLifeline,
  equippedBadge,
  externalDuel,
  onClearExternalDuel,
  muted,
}: PlayViewProps) {
  const { publicKey, sendTransaction } = useWallet();
  const { setVisible: setWalletModalVisible } = useWalletModal();

  // Mode & Difficulty state
  const [playStyle, setPlayStyle] = useState<"solo" | "duel">("solo");
  const [soloSubMode, setSoloSubMode] = useState<"daily" | "practice">("daily");
  const [difficulty, setDifficulty] = useState<Difficulty>("beginner");
  const [duelTimer, setDuelTimer] = useState<number | null>(20);
  const [identityError, setIdentityError] = useState<string | null>(null);

  // Duel room state (both host & invited guest)
  const [hostedRoom, setHostedRoom] = useState<DuelRoom | null>(null);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [incomingDuel, setIncomingDuel] = useState<IncomingDuel | null>(null);
  const [inviteDecision, setInviteDecision] = useState<
    "none" | "pending" | "accepted" | "declined"
  >("none");
  const [inviteError, setInviteError] = useState<string | null>(null);

  const playerName = username;
  const setPlayerName = onChangeUsername;
  const trimmedName = playerName.trim();
  const hasExplicitName =
    trimmedName.length >= 2 && !GENERIC_NAMES.has(trimmedName.toLowerCase());
  const shortWallet = publicKey
    ? `${publicKey.toBase58().slice(0, 4)}…${publicKey.toBase58().slice(-4)}`
    : null;
  const hasRankedIdentity = Boolean(publicKey) || hasExplicitName;
  const resolvedIdentityName = hasExplicitName
    ? trimmedName
    : shortWallet ?? "";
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
  const [roundDeadlineMs, setRoundDeadlineMs] = useState<number | null>(null);
  const [restoredFromLock, setRestoredFromLock] = useState(false);

  // Post-game actions
  const [copiedScore, setCopiedScore] = useState(false);
  const [copiedBlink, setCopiedBlink] = useState(false);
  const [lockingChain, setLockingChain] = useState(false);
  const [txSig, setTxSig] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);
  const [postingLb, setPostingLb] = useState(false);
  const [postedLb, setPostedLb] = useState(false);

  const answeringRef = useRef(false);
  const lastNotifiedRoomStatusRef = useRef<string | null>(null);
  const lastNotifiedGuestScoreRef = useRef<number | null>(null);

  const triggerConfetti = useCallback(() => {
    setConfettiOn(true);
    setTimeout(() => setConfettiOn(false), 1600);
  }, []);

  // Effective per-round timer (1v1 duel custom timer overrides default; Advanced defaults to 20s)
  const effectiveTimerSeconds =
    playStyle === "duel"
      ? incomingDuel?.timerSeconds ?? hostedRoom?.timerSeconds ?? duelTimer
      : challenge?.timeLimitSeconds ?? null;

  // In 1v1 Duel host mode, do NOT start the countdown until the invited friend accepts!
  const isHostWaitingForAccept =
    playStyle === "duel" &&
    !incomingDuel &&
    (!hostedRoom ||
      (hostedRoom.status !== "accepted" && hostedRoom.status !== "completed"));

  // Sync external duel triggered from the Leaderboard "Challenge" button
  useEffect(() => {
    if (externalDuel) {
      setIncomingDuel(externalDuel);
      setInviteDecision("pending");
      setPlayStyle("duel");
      setDifficulty(externalDuel.difficulty);
    }
  }, [externalDuel]);

  // Parse short duel code (?d=XXXXXX) or legacy (?duel=...) from URL
  useEffect(() => {
    try {
      if (localStorage.getItem("tq_guide_dismissed") === "1") {
        setShowGuide(false);
      }
      const params = new URLSearchParams(window.location.search);
      const shortCode = params.get("d")?.trim().toUpperCase();
      const legacySeed = params.get("duel");

      if (shortCode) {
        setPlayStyle("duel");
        setLoading(true);
        fetch(`/api/duel?code=${encodeURIComponent(shortCode)}`)
          .then(async (res) => {
            const json = await res.json();
            if (!res.ok || !json.room) {
              throw new Error(json.error || "Duel invite expired or not found");
            }
            const room = json.room as DuelRoom;
            setIncomingDuel({
              code: room.code,
              seed: room.seed,
              difficulty: room.difficulty,
              timerSeconds: room.timerSeconds,
              challengerName: room.hostName,
              targetScore: room.hostScore,
            });
            setDifficulty(room.difficulty);
            // If guest already played or accepted this seed before refresh, restore directly!
            const saved = loadSavedRun(room.seed);
            if (saved && (saved.results.length > 0 || saved.finished)) {
              setInviteDecision("accepted");
            } else {
              setInviteDecision("pending");
            }
          })
          .catch((e) => {
            setInviteError(
              e instanceof Error ? e.message : "Could not load duel invite"
            );
            setLoading(false);
          });
      } else if (legacySeed) {
        const diffParam = params.get("diff") as Difficulty | null;
        const validDiff: Difficulty =
          diffParam === "intermediate" || diffParam === "advanced"
            ? diffParam
            : "beginner";
        setIncomingDuel({
          seed: legacySeed,
          difficulty: validDiff,
          timerSeconds: validDiff === "advanced" ? 20 : null,
          challengerName: params.get("by") || "A Friend",
          targetScore: params.get("target") ? Number(params.get("target")) : null,
        });
        setPlayStyle("duel");
        setDifficulty(validDiff);
        const saved = loadSavedRun(legacySeed);
        setInviteDecision(
          saved && (saved.results.length > 0 || saved.finished)
            ? "accepted"
            : "pending"
        );
      }
    } catch {
      // ignore
    }
  }, []);

  // Poll hosted duel room every 5 seconds for real-time Accept / Decline / Finish alerts!
  useEffect(() => {
    if (!hostedRoom) return;
    let cancelled = false;

    const pollRoom = async () => {
      try {
        const res = await fetch(
          `/api/duel?code=${encodeURIComponent(hostedRoom.code)}`
        );
        if (!res.ok || cancelled) return;
        const json = await res.json();
        const fresh = json.room as DuelRoom | undefined;
        if (!fresh || cancelled) return;

        setHostedRoom(fresh);

        if (
          fresh.status !== lastNotifiedRoomStatusRef.current &&
          fresh.status !== "pending"
        ) {
          lastNotifiedRoomStatusRef.current = fresh.status;
          if (fresh.status === "accepted") {
            onNotify?.(
              "duel",
              `${fresh.guestName || "Your friend"} accepted your 1v1 Duel!`,
              `Room ${fresh.code} is live — both of you are playing the exact same 5 questions.`
            );
          } else if (fresh.status === "declined") {
            onNotify?.(
              "safety",
              `${fresh.guestName || "Your friend"} declined your 1v1 Duel`,
              `Invite ${fresh.code} was declined. Create a new link to challenge someone else!`
            );
          }
        }

        if (
          fresh.guestScore !== null &&
          fresh.guestScore !== lastNotifiedGuestScoreRef.current
        ) {
          lastNotifiedGuestScoreRef.current = fresh.guestScore;
          onNotify?.(
            "duel",
            `${fresh.guestName || "Your friend"} finished: ${fresh.guestScore}/1,000!`,
            fresh.hostScore !== null
              ? fresh.hostScore > fresh.guestScore
                ? `You won ${fresh.hostScore} vs ${fresh.guestScore}!`
                : fresh.hostScore === fresh.guestScore
                ? `Dead heat at ${fresh.hostScore}/1,000!`
                : `${fresh.guestName} beat your ${fresh.hostScore}/1,000!`
              : "Finish your 5 rounds to see who wins the duel!"
          );
        }
      } catch {
        // ignore transient errors
      }
    };

    const timer = setInterval(pollRoom, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [hostedRoom, onNotify]);

  const loadChallenge = useCallback(
    async (
      mode: "daily" | "practice" | "duel",
      diff: Difficulty,
      fixedSeed?: string,
      customTimerSec?: number | null,
      pauseTimer?: boolean
    ) => {
      setLoading(true);
      setError(null);
      setSelectedId(null);
      setSelectedBasket([]);
      setEliminatedIds([]);
      setRevealed(false);
      setShowHintToggle(false);
      setTxSig(null);
      setTxError(null);
      setRestoredFromLock(false);
      answeringRef.current = false;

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

        const timerSec =
          customTimerSec !== undefined ? customTimerSec : loaded.timeLimitSeconds;

        // Anti-refresh lock: restore locked progress for Daily & 1v1 Duel seeds!
        const shouldLockProgress = mode === "daily" || mode === "duel";
        const saved = shouldLockProgress ? loadSavedRun(loaded.seed) : null;

        if (saved && (saved.results.length > 0 || saved.finished)) {
          setResults(saved.results);
          setCombo(saved.combo || 0);
          setFinished(saved.finished);
          const nextIdx = Math.min(saved.currentIdx, loaded.rounds.length - 1);
          setCurrentIdx(nextIdx);
          setRestoredFromLock(true);
          if (!saved.finished && timerSec) {
            if (pauseTimer) {
              setRoundDeadlineMs(null);
              setTimeLeft(timerSec);
            } else {
              const deadline = saved.roundDeadlineMs ?? Date.now() + timerSec * 1000;
              setRoundDeadlineMs(deadline);
              setTimeLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
            }
          } else {
            setRoundDeadlineMs(null);
            setTimeLeft(null);
          }
        } else {
          setCurrentIdx(0);
          setResults([]);
          setCombo(0);
          setFinished(false);
          if (timerSec) {
            if (pauseTimer) {
              setRoundDeadlineMs(null);
              setTimeLeft(timerSec);
            } else {
              const deadline = Date.now() + timerSec * 1000;
              setRoundDeadlineMs(deadline);
              setTimeLeft(timerSec);
            }
          } else {
            setRoundDeadlineMs(null);
            setTimeLeft(null);
          }
        }

        try {
          setPostedLb(localStorage.getItem(`tq_posted_${loaded.seed}`) === "1");
        } catch {
          setPostedLb(false);
        }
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

  // Trigger challenge load when mode/difficulty changes (wait for guest accept if invite pending!)
  useEffect(() => {
    if (playStyle === "duel") {
      if (incomingDuel) {
        if (inviteDecision === "accepted") {
          loadChallenge(
            "duel",
            incomingDuel.difficulty,
            incomingDuel.seed,
            incomingDuel.timerSeconds ?? null
          );
        } else {
          setLoading(false);
        }
      } else {
        loadChallenge(
          "duel",
          difficulty,
          hostedRoom?.seed,
          hostedRoom ? hostedRoom.timerSeconds : duelTimer,
          true
        );
      }
    } else {
      loadChallenge(soloSubMode, difficulty);
    }
  }, [
    playStyle,
    soloSubMode,
    difficulty,
    duelTimer,
    incomingDuel,
    inviteDecision,
    hostedRoom?.seed,
    hostedRoom?.timerSeconds,
    loadChallenge,
  ]);

  // Start the host's countdown ONLY once the invited friend accepts the 1v1 Duel!
  useEffect(() => {
    if (playStyle !== "duel" || incomingDuel || finished || loading) return;
    if (isHostWaitingForAccept) {
      setRoundDeadlineMs(null);
      setTimeLeft(effectiveTimerSeconds);
    } else if (effectiveTimerSeconds && !revealed && !roundDeadlineMs) {
      const deadline = Date.now() + effectiveTimerSeconds * 1000;
      setRoundDeadlineMs(deadline);
      setTimeLeft(effectiveTimerSeconds);
    }
  }, [
    playStyle,
    incomingDuel,
    isHostWaitingForAccept,
    effectiveTimerSeconds,
    revealed,
    finished,
    loading,
    roundDeadlineMs,
  ]);

  const currentRound: ChallengeRound | undefined =
    challenge?.rounds[currentIdx];

  // Countdown timer synced to wall-clock deadline (cannot be reset by refreshing!)
  useEffect(() => {
    if (
      !roundDeadlineMs ||
      revealed ||
      finished ||
      loading ||
      inviteDecision === "pending" ||
      isHostWaitingForAccept
    ) {
      return;
    }

    const tick = () => {
      const rem = Math.max(0, Math.ceil((roundDeadlineMs - Date.now()) / 1000));
      setTimeLeft(rem);
      if (rem <= 0 && !answeringRef.current && currentRound && challenge) {
        answeringRef.current = true;
        setRevealed(true);
        setCombo(0);
        playGameSound("wrong", muted);
        const nextResults: RoundResult[] = [
          ...results,
          { roundNumber: currentRound.roundNumber, points: 0, status: "miss" },
        ];
        setResults(nextResults);
        if (challenge.mode !== "practice") {
          saveRun({
            seed: challenge.seed,
            currentIdx: currentIdx + 1,
            results: nextResults,
            combo: 0,
            finished: currentIdx + 1 >= challenge.rounds.length,
            roundDeadlineMs: null,
          });
        }
      }
    };

    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [
    roundDeadlineMs,
    revealed,
    finished,
    loading,
    inviteDecision,
    isHostWaitingForAccept,
    currentRound,
    challenge,
    results,
    currentIdx,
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

  // Persist answer immediately so refreshing NEVER lets the user retry answered questions!
  const commitRoundResult = (
    roundRes: RoundResult,
    nextCombo: number
  ) => {
    const nextResults = [...results, roundRes];
    setResults(nextResults);
    if (challenge && challenge.mode !== "practice") {
      saveRun({
        seed: challenge.seed,
        currentIdx: currentIdx + 1,
        results: nextResults,
        combo: nextCombo,
        finished: currentIdx + 1 >= challenge.rounds.length,
        roundDeadlineMs: null,
      });
    }
  };

  const handleSingleChoice = (optionId: string) => {
    if (revealed || answeringRef.current || !currentRound) return;
    answeringRef.current = true;
    setSelectedId(optionId);
    setRevealed(true);

    const isCorrect = optionId === currentRound.correctOptionId;
    const pts = isCorrect ? currentRound.maxPoints : 0;
    const nextCombo = isCorrect ? combo + 1 : 0;

    setCombo(nextCombo);
    if (isCorrect) {
      onEarnXp(pts);
      playGameSound("correct", muted);
      triggerConfetti();
    } else {
      playGameSound("wrong", muted);
    }

    commitRoundResult(
      {
        roundNumber: currentRound.roundNumber,
        points: pts,
        status: isCorrect ? "win" : "miss",
      },
      nextCombo
    );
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
    if (revealed || answeringRef.current || !currentRound) return;
    const limit = currentRound.pickCount ?? 3;
    if (selectedBasket.length < limit) return;
    answeringRef.current = true;

    const pickedOpts = currentRound.options.filter((o) =>
      selectedBasket.includes(o.id)
    );
    const avgReturn =
      pickedOpts.reduce((s, o) => s + (o.metricValue ?? 0), 0) /
      Math.max(1, pickedOpts.length);
    const bench = currentRound.benchmarkReturnPct ?? 0;

    let pts = 80;
    let status: RoundResult["status"] = "miss";
    let nextCombo = 0;
    if (avgReturn >= bench) {
      pts = currentRound.maxPoints;
      status = "win";
      nextCombo = combo + 1;
      playGameSound("correct", muted);
      triggerConfetti();
    } else if (avgReturn >= bench - 3) {
      pts = 120;
      status = "partial";
      nextCombo = combo;
      playGameSound("correct", muted);
    } else {
      playGameSound("wrong", muted);
    }

    setCombo(nextCombo);
    onEarnXp(pts);
    setRevealed(true);
    commitRoundResult(
      { roundNumber: currentRound.roundNumber, points: pts, status },
      nextCombo
    );
  };

  const syncScoreToDuelRoom = useCallback(
    async (finalScore: number) => {
      const code = incomingDuel?.code || hostedRoom?.code;
      if (!code) return;
      const role = incomingDuel ? "guest" : "host";
      try {
        await fetch("/api/duel", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code,
            action: "submit_score",
            role,
            score: finalScore,
            guestName: playerName.trim() || "Challenger",
          }),
        });
      } catch {
        // ignore
      }
    },
    [incomingDuel, hostedRoom, playerName]
  );

  const handleNext = () => {
    if (!challenge) return;
    answeringRef.current = false;
    if (currentIdx + 1 >= challenge.rounds.length) {
      setFinished(true);
      recordStreakIfDaily(totalScore);
      syncScoreToDuelRoom(totalScore);
      playGameSound("victory", muted);
      triggerConfetti();
    } else {
      playGameSound("click", muted);
      const nextIdx = currentIdx + 1;
      setCurrentIdx(nextIdx);
      setSelectedId(null);
      setSelectedBasket([]);
      setEliminatedIds([]);
      setRevealed(false);
      setShowHintToggle(false);
      if (effectiveTimerSeconds) {
        if (isHostWaitingForAccept) {
          setRoundDeadlineMs(null);
          setTimeLeft(effectiveTimerSeconds);
        } else {
          const deadline = Date.now() + effectiveTimerSeconds * 1000;
          setRoundDeadlineMs(deadline);
          setTimeLeft(effectiveTimerSeconds);
          if (challenge.mode !== "practice") {
            saveRun({
              seed: challenge.seed,
              currentIdx: nextIdx,
              results,
              combo,
              finished: false,
              roundDeadlineMs: deadline,
            });
          }
        }
      } else {
        setRoundDeadlineMs(null);
        setTimeLeft(null);
      }
    }
  };

  // Create short /d/XXXXXX Duel Room & copy crisp short link!
  const handleCreateAndCopyShortDuel = async (includeScore: boolean) => {
    if (!challenge || creatingRoom) return;
    if (!hasRankedIdentity) {
      setIdentityError(
        "Enter a player name (2+ chars) or connect your Solana wallet before starting a 1v1 Duel."
      );
      return;
    }
    setIdentityError(null);
    setCreatingRoom(true);
    try {
      let room = hostedRoom;
      if (!room || room.seed !== challenge.seed) {
        const res = await fetch("/api/duel", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hostName: resolvedIdentityName,
            difficulty: challenge.difficulty,
            timerSeconds: duelTimer,
            seed: challenge.seed,
            hostScore: includeScore ? totalScore : null,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.room) throw new Error("Failed to create duel");
        room = json.room as DuelRoom;
        setHostedRoom(room);
        lastNotifiedRoomStatusRef.current = "pending";
        lastNotifiedGuestScoreRef.current = null;
      } else if (includeScore && room.hostScore === null) {
        await fetch("/api/duel", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: room.code,
            action: "submit_score",
            role: "host",
            score: totalScore,
          }),
        });
      }

      const shortUrl = `${window.location.origin}/d/${room.code}`;
      await navigator.clipboard.writeText(shortUrl);
      setCopiedDuelLink(true);
      onNotify?.(
        "duel",
        `Short Duel Link Copied (/d/${room.code})`,
        "You'll get a live alert here as soon as your friend accepts or declines!"
      );
      setTimeout(() => setCopiedDuelLink(false), 2500);
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleAcceptInvite = async () => {
    if (!incomingDuel) return;
    if (incomingDuel.code) {
      await fetch("/api/duel", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: incomingDuel.code,
          action: "accept",
          guestName: resolvedIdentityName || "Challenger",
        }),
      }).catch(() => {});
    }
    setInviteDecision("accepted");
    onNotify?.(
      "duel",
      `1v1 Duel Accepted vs ${incomingDuel.challengerName}`,
      incomingDuel.timerSeconds
        ? `Timer set to ${incomingDuel.timerSeconds}s per round. Good luck!`
        : "No timer limit — beat their score!"
    );
  };

  const handleDeclineInvite = async () => {
    if (incomingDuel?.code) {
      await fetch("/api/duel", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: incomingDuel.code,
          action: "decline",
          guestName: resolvedIdentityName || "Your friend",
        }),
      }).catch(() => {});
    }
    setInviteDecision("declined");
    onNotify?.(
      "duel",
      `Declined ${incomingDuel?.challengerName ?? "Friend"}'s Duel`,
      "The host has been notified. You can still play Solo Daily anytime."
    );
  };

  const emojiGrid = results
    .map((r) =>
      r.status === "win" ? "🟩" : r.status === "partial" ? "🟨" : "🟥"
    )
    .join("");

  const handleCopyScore = async () => {
    if (!challenge) return;
    const text = `TailQuest (${DIFFICULTY_META[challenge.difficulty].label})\n${emojiGrid} ${totalScore}/1000\nPlay today's 60-second Solana market game!`;
    await navigator.clipboard.writeText(text);
    setCopiedScore(true);
    setTimeout(() => setCopiedScore(false), 2000);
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
      const baseName = resolvedIdentityName || "AnonGecko";
      const ix = await buildRecordScoreInstruction({
        authority: publicKey,
        nickname: baseName,
        score: totalScore,
        difficulty: challenge.difficulty,
      });
      const tx = new Transaction().add(ix);
      const sig = await sendTransaction(tx, devnetConn);
      setTxSig(sig);
      onNotify?.(
        "onchain",
        "On-Chain Trophy Saved on Solana Devnet!",
        `Score ${totalScore}/1,000 committed to your PlayerProfile PDA (tx ${sig.slice(0, 8)}…).`,
        "View Leaderboard",
        onGoToLeaderboard
      );
    } catch (e) {
      setTxError(
        e instanceof Error
          ? e.message
          : "Switch Phantom/Solflare to Devnet (with Devnet SOL) and try again."
      );
    } finally {
      setLockingChain(false);
    }
  };

  const handlePostToLeaderboard = async () => {
    if (!challenge || postingLb || postedLb) return;
    if (!hasRankedIdentity) {
      setIdentityError(
        "Enter a player name (2+ chars) or connect your Solana wallet to rank on the Global Leaderboard."
      );
      return;
    }
    setIdentityError(null);
    setPostingLb(true);
    try {
      const savedStreak = Number(localStorage.getItem("tq_streak") || "1");
      const baseName = resolvedIdentityName;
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
      if (res.ok || res.status === 409) {
        setPostedLb(true);
        try {
          localStorage.setItem(`tq_posted_${challenge.seed}`, "1");
        } catch {
          // ignore
        }
        if (res.ok) {
          onNotify?.(
            "leaderboard",
            `Ranked on Global Leaderboard!`,
            `${displayName} posted ${totalScore}/1,000 on ${challenge.difficulty} mode.`,
            "View Ranks",
            onGoToLeaderboard
          );
        }
      } else {
        const errData = await res.json().catch(() => ({}));
        if (errData?.error) setIdentityError(errData.error);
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

  // ================= INVITED FRIEND ACCEPT / DECLINE GATE =================
  if (inviteError) {
    return (
      <div className="mx-auto max-w-lg">
        <div className="tq-card p-6 text-center">
          <XCircle className="mx-auto size-10 text-red-500" />
          <h2 className="mt-3 text-lg font-black text-[#19412D]">
            Duel Invite Unavailable
          </h2>
          <p className="mt-1 text-sm text-slate-600">{inviteError}</p>
          <button
            type="button"
            onClick={() => {
              setInviteError(null);
              setPlayStyle("solo");
              window.history.replaceState({}, "", "/");
            }}
            className="tq-btn-green mt-5 rounded-2xl px-5 py-2.5 text-sm font-extrabold"
          >
            Play Solo Daily Instead
          </button>
        </div>
      </div>
    );
  }

  if (incomingDuel && inviteDecision === "pending") {
    return (
      <div className="mx-auto max-w-lg pt-10">
        <div className="tq-card tq-pop relative rounded-[2rem] bg-white px-6 pt-16 pb-7 text-center sm:px-8">
          <div className="absolute -top-14 left-1/2 -translate-x-1/2">
            <div className="size-28 overflow-hidden rounded-full border-4 border-[#4BCC00] bg-gradient-to-b from-[#4BCC00] to-[#15803D] shadow-lg ring-4 ring-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/mascots/gecko-duel.jpg"
                alt="1v1 Duel challenger mascot"
                className="size-full object-cover"
              />
            </div>
          </div>
          <span className="inline-block rounded-full bg-[#4BCC00]/15 px-3 py-1 text-xs font-black text-[#19412D]">
            ⚔️ 1V1 DUEL INVITATION
          </span>
          <h1 className="mt-2 text-2xl font-black text-[#19412D]">
            {incomingDuel.challengerName} challenged you!
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Compete head-to-head on the exact same 5 live Solana &amp; long-tail
            market questions.
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl border-2 border-[#D7E7DC] bg-[#F4FAF6] p-3 text-xs">
            <div>
              <p className="font-semibold text-slate-500">Level</p>
              <p className="font-black text-[#19412D] capitalize">
                {incomingDuel.difficulty}
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-500">Timer</p>
              <p className="font-black text-[#19412D]">
                {incomingDuel.timerSeconds
                  ? `${incomingDuel.timerSeconds}s / round`
                  : "No timer"}
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-500">Target</p>
              <p className="font-black text-[#19412D]">
                {incomingDuel.targetScore !== null
                  ? `${incomingDuel.targetScore} pts`
                  : "Live race"}
              </p>
            </div>
          </div>

          <div className="mt-5 text-left">
            <label className="text-xs font-extrabold text-[#19412D]">
              Your player name
            </label>
            <input
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              maxLength={20}
              placeholder="Enter your name so they know who accepted…"
              className="mt-1.5 w-full rounded-2xl border-2 border-[#D7E7DC] bg-[#F4FAF6] px-4 py-2.5 text-sm font-bold text-[#19412D] outline-none focus:border-[#4BCC00] focus:bg-white"
            />
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleDeclineInvite}
              className="rounded-2xl border-2 border-slate-200 border-b-4 bg-white py-3 text-sm font-extrabold text-slate-700 transition hover:bg-slate-50 active:translate-y-0.5 active:border-b-2"
            >
              Decline
            </button>
            <button
              type="button"
              onClick={handleAcceptInvite}
              className="tq-btn-green rounded-2xl py-3 text-sm font-black"
            >
              Accept Challenge ⚔️
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (incomingDuel && inviteDecision === "declined") {
    return (
      <div className="mx-auto max-w-lg">
        <div className="tq-card p-6 text-center">
          <h2 className="text-lg font-black text-[#19412D]">
            Challenge Declined
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            We let {incomingDuel.challengerName} know you declined this round.
          </p>
          <button
            type="button"
            onClick={() => {
              setIncomingDuel(null);
              setInviteDecision("none");
              onClearExternalDuel?.();
              setPlayStyle("solo");
              window.history.replaceState({}, "", "/");
            }}
            className="tq-btn-green mt-5 rounded-2xl px-5 py-2.5 text-sm font-extrabold"
          >
            Play Solo Daily
          </button>
        </div>
      </div>
    );
  }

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
            <strong>zero money risked</strong> and no wallet needed. Answers lock
            automatically so every Daily &amp; 1v1 Duel is 100% fair!
          </p>
        </div>
      )}

      {restoredFromLock && !finished && (
        <div className="flex items-center gap-2 rounded-xl border border-[#D7E7DC] bg-[#F4FAF6] px-3.5 py-2 text-xs font-semibold text-[#19412D]">
          <Lock className="size-3.5 text-[#2F8500]" />
          Progress restored — answered rounds are locked so you can&apos;t replay
          already-revealed questions.
        </div>
      )}

      {incomingDuel && inviteDecision === "accepted" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#19412D] border-b-4 bg-[#19412D] px-4 py-3 text-xs text-white">
          <div className="flex items-center gap-2">
            <Swords className="size-4 text-[#14F195]" />
            <span>
              <strong className="text-[#14F195]">⚔️ Live 1v1 Duel:</strong> vs{" "}
              {incomingDuel.challengerName}
              {incomingDuel.targetScore !== null
                ? ` (Target: ${incomingDuel.targetScore}/1,000)`
                : ""}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setIncomingDuel(null);
              setInviteDecision("none");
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

      {/* Chunky Mode & Level Pill Row */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-3 gap-1 rounded-2xl border-2 border-slate-200 border-b-4 bg-white p-1 text-xs font-extrabold sm:inline-flex">
          <button
            type="button"
            onClick={() => {
              setIncomingDuel(null);
              setInviteDecision("none");
              setHostedRoom(null);
              setPlayStyle("solo");
              setSoloSubMode("daily");
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 transition ${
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
              setInviteDecision("none");
              setHostedRoom(null);
              setPlayStyle("solo");
              setSoloSubMode("practice");
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 transition ${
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
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 transition ${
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

      {/* 1v1 Duel Host Setup Bar (Custom Timer + Short Link /d/XXXXXX + Live Status!) */}
      {playStyle === "duel" && !incomingDuel && challenge && !finished && (
        <div className="space-y-2.5 rounded-2xl border-2 border-[#D7E7DC] border-b-4 bg-white p-3.5 text-xs">
          {/* Host Identity Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            {publicKey ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-[#19412D]">
                  <ShieldCheck className="size-3.5 text-[#2F8500]" />
                  On-Chain Verified · {shortWallet}
                </span>
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => {
                    setPlayerName(e.target.value);
                    setIdentityError(null);
                  }}
                  maxLength={20}
                  placeholder="Optional nickname"
                  className="w-36 rounded-xl border border-[#D7E7DC] bg-[#F4FAF6] px-2.5 py-1 text-[11px] font-bold text-[#19412D] outline-none focus:border-[#4BCC00]"
                />
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 font-extrabold text-[#19412D]">
                  <User className="size-3.5 text-[#2F8500]" />
                  Your Name:
                </span>
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => {
                    setPlayerName(e.target.value);
                    setIdentityError(null);
                  }}
                  maxLength={20}
                  placeholder="Required for 1v1 Duel"
                  className="w-40 rounded-xl border-2 border-[#D7E7DC] bg-[#F4FAF6] px-2.5 py-1 text-[11px] font-bold text-[#19412D] outline-none focus:border-[#4BCC00]"
                />
                <span className="text-[11px] font-semibold text-slate-400">
                  or
                </span>
                <button
                  type="button"
                  onClick={() => setWalletModalVisible(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-[#19412D] transition hover:bg-emerald-100"
                >
                  <Wallet className="size-3 text-[#2F8500]" />
                  Connect Wallet
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 font-extrabold text-[#19412D]">
                <Clock className="size-3.5 text-[#2F8500]" />
                Round Timer:
              </span>
              <div className="inline-flex rounded-xl border border-[#D7E7DC] bg-[#F4FAF6] p-0.5 font-bold">
                {DUEL_TIMER_OPTIONS.map((sec) => (
                  <button
                    key={String(sec)}
                    type="button"
                    onClick={() => {
                      setHostedRoom(null);
                      setDuelTimer(sec);
                    }}
                    className={`rounded-lg px-2 py-1 text-[11px] transition ${
                      duelTimer === sec
                        ? "bg-[#19412D] text-[#14F195]"
                        : "text-slate-600 hover:text-[#19412D]"
                    }`}
                  >
                    {sec ? `${sec}s` : "Off"}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={creatingRoom}
              onClick={() => handleCreateAndCopyShortDuel(false)}
              className="tq-btn-indigo inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-extrabold disabled:opacity-50"
            >
              {copiedDuelLink ? (
                <Check className="size-3.5" />
              ) : (
                <Copy className="size-3.5" />
              )}
              {copiedDuelLink
                ? `Copied /d/${hostedRoom?.code}`
                : hostedRoom
                ? `Copy /d/${hostedRoom.code}`
                : "Create Short Invite Link"}
            </button>
          </div>

          {identityError && (
            <p className="rounded-xl bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-800">
              {identityError}
            </p>
          )}

          {hostedRoom && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F4FAF6] px-3 py-2 text-[11px]">
              <span className="font-mono font-bold text-[#19412D]">
                Room: /d/{hostedRoom.code}
              </span>
              <span className="font-extrabold text-[#2F8500]">
                {hostedRoom.status === "pending"
                  ? "⏳ Waiting for friend to accept…"
                  : hostedRoom.status === "accepted"
                  ? `⚔️ ${hostedRoom.guestName} accepted & is playing!`
                  : hostedRoom.status === "declined"
                  ? `❌ ${hostedRoom.guestName} declined`
                  : `🏆 ${hostedRoom.guestName} scored ${hostedRoom.guestScore}/1,000`}
              </span>
            </div>
          )}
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

    const opponentName =
      incomingDuel?.challengerName ?? hostedRoom?.guestName ?? null;
    const opponentScore =
      incomingDuel?.targetScore ?? hostedRoom?.guestScore ?? null;
    const duelWon =
      opponentScore !== null ? totalScore > opponentScore : null;
    const duelTie = opponentScore !== null ? totalScore === opponentScore : false;

    const victoryTitle =
      totalScore >= 900
        ? "Perfect Scorer!"
        : totalScore >= 650
        ? "Market Sharp!"
        : totalScore >= 400
        ? "Solid Run!"
        : "Nice Warmup!";

    return (
      <div className="mx-auto max-w-xl space-y-5 pt-10">
        <ConfettiBurst active={confettiOn} />
        <div className="tq-card tq-pop relative rounded-[2rem] bg-white px-6 pt-16 pb-7 text-center sm:px-8">
          {/* Popping 3D Trophy Mascot Avatar */}
          <div className="absolute -top-14 left-1/2 -translate-x-1/2">
            <div className="size-28 overflow-hidden rounded-full border-4 border-[#FBBF24] bg-gradient-to-b from-[#FDE047] to-[#F59E0B] shadow-lg ring-4 ring-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/mascots/gecko-trophy.jpg"
                alt="TailQuest victory mascot"
                className="size-full object-cover"
              />
            </div>
          </div>

          <p className="text-xs font-extrabold tracking-wider text-[#2F8500] uppercase">
            {incomingDuel || hostedRoom
              ? `1v1 Duel Complete · ${DIFFICULTY_META[challenge.difficulty].label}`
              : `${soloSubMode === "daily" ? "Daily Quest Locked" : "Practice Run Complete"} · ${DIFFICULTY_META[challenge.difficulty].label}`}
          </p>
          <h2 className="mt-1 text-2xl font-black tracking-tight text-[#19412D] sm:text-3xl">
            {victoryTitle}
          </h2>

          {opponentName && opponentScore !== null ? (
            <div className="mt-3 rounded-2xl border-2 border-[#19412D] bg-[#19412D] p-4 text-white">
              <p className="text-xl font-black text-[#14F195]">
                {duelWon
                  ? `🏆 You beat ${opponentName}!`
                  : duelTie
                  ? `🤝 Dead heat with ${opponentName}!`
                  : `😅 ${opponentName} took this round!`}
              </p>
              <div className="mt-2 flex items-center justify-center gap-6 text-sm font-black">
                <span className="text-[#4BCC00]">You: {totalScore}</span>
                <span className="text-emerald-200/60">vs</span>
                <span className="text-white">
                  {opponentName}: {opponentScore}
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-2">
              <p className="text-4xl font-black tracking-tight text-slate-900 sm:text-5xl">
                {totalScore}{" "}
                <span className="text-lg font-bold text-slate-400">/ 1,000</span>
              </p>
              <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-[#FEF3C7] px-4 py-1 text-xs font-black text-[#92400E]">
                🪙 +{totalScore} XP Coins Earned
              </span>
            </div>
          )}

          <div
            className="mt-4 text-3xl tracking-widest"
            aria-label="Round results"
          >
            {emojiGrid}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              onClick={() => handleCreateAndCopyShortDuel(true)}
              className="tq-btn-indigo inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold"
            >
              {copiedDuelLink ? (
                <Check className="size-4" />
              ) : (
                <Swords className="size-4" />
              )}
              {copiedDuelLink
                ? `Copied /d/${hostedRoom?.code}`
                : "Challenge a Friend (Short Link)"}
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

          {/* Post Score to Global Leaderboard (Required Wallet or Explicit Name + 1x per seed anti-cheat) */}
          <div className="mt-6 rounded-2xl border-2 border-[#D7E7DC] bg-[#F4FAF6] p-4 text-left">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#19412D]">
                Global Leaderboard Entry
              </span>
              {publicKey ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-[#19412D]">
                  <ShieldCheck className="size-3 text-[#2F8500]" />
                  On-Chain Verified · {shortWallet}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                  Name or Wallet Required for Ranked
                </span>
              )}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <Trophy className="size-4 shrink-0 text-[#2F8500]" />
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => {
                    setPlayerName(e.target.value);
                    setIdentityError(null);
                  }}
                  maxLength={20}
                  placeholder={
                    publicKey
                      ? `Display name (or ${shortWallet})`
                      : "Enter player name (min 2 chars)"
                  }
                  className="w-52 rounded-xl border-2 border-[#D7E7DC] bg-white px-3 py-1.5 text-xs font-bold text-[#19412D] outline-none focus:border-[#4BCC00]"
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
            {identityError && (
              <p className="mt-2 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800">
                {identityError}
              </p>
            )}
          </div>

          {/* Post-Round 5 On-Chain Trophy PDA Prompt */}
          <div className="mt-3 rounded-2xl border-2 border-emerald-300 bg-gradient-to-br from-emerald-50 to-[#EEF7F1] p-4 text-left">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-extrabold text-[#19412D]">
                    {publicKey
                      ? "🏅 Save your score PDA on Solana Devnet"
                      : "🏅 Claim Your On-Chain Trophy PDA"}
                  </p>
                  {publicKey && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-white px-2 py-0.5 text-[10px] font-extrabold text-[#2F8500]">
                      <ShieldCheck className="size-3" />
                      On-Chain Verified
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  {publicKey ? (
                    <>
                      Updates your on-chain PlayerProfile PDA via Anchor program{" "}
                      <span className="font-mono text-[11px] font-bold text-[#19412D]">
                        {TAILQUEST_PROGRAM_ID.toBase58().slice(0, 6)}…
                        {TAILQUEST_PROGRAM_ID.toBase58().slice(-4)}
                      </span>
                      .
                    </>
                  ) : (
                    <>
                      Connect your Solana wallet to earn the green{" "}
                      <strong className="text-[#19412D]">
                        On-Chain Verified
                      </strong>{" "}
                      badge and lock your {totalScore}/1,000 run into your
                      PlayerProfile PDA on Solana Devnet.
                    </>
                  )}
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
                <button
                  type="button"
                  onClick={() => setWalletModalVisible(true)}
                  className="tq-btn-green inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold"
                >
                  <Wallet className="size-4" />
                  Connect Wallet &amp; Claim Trophy
                </button>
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
                setInviteDecision("none");
                setHostedRoom(null);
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

  // Personalized explanation for the exact option(s) the player chose (right or wrong!)
  const choiceExplanation = (() => {
    if (!revealed || !lastResult) return null;
    if (currentRound.type === "beat-sol") {
      const picks = currentRound.options.filter((o) =>
        selectedBasket.includes(o.id)
      );
      if (picks.length === 0) {
        return "Time ran out before your basket was locked. Diversifying across coins with strong 24h momentum helps beat SOL.";
      }
      const breakdown = picks
        .map(
          (p) =>
            `${p.label} (${p.metricDisplay ?? `${(p.metricValue ?? 0).toFixed(1)}%`})`
        )
        .join(", ");
      return lastResult.status === "win"
        ? `Your picks — ${breakdown} — averaged ${basketAvgReturn >= 0 ? "+" : ""}${basketAvgReturn.toFixed(2)}%, beating SOL's benchmark.`
        : `Your picks — ${breakdown} — averaged ${basketAvgReturn >= 0 ? "+" : ""}${basketAvgReturn.toFixed(2)}%. One or more laggards pulled your basket average down.`;
    }

    const pickedOpt = currentRound.options.find((o) => o.id === selectedId);
    const correctOpt = currentRound.options.find(
      (o) => o.id === currentRound.correctOptionId
    );
    if (!pickedOpt) {
      return correctOpt
        ? `No pick was locked before the timer ended. The winning choice was ${correctOpt.label}${correctOpt.metricDisplay ? ` (${correctOpt.metricDisplay})` : ""}.`
        : null;
    }

    const isRight = pickedOpt.id === currentRound.correctOptionId;
    if (currentRound.type === "rug-or-real") {
      return isRight
        ? `You chose ${pickedOpt.label}${pickedOpt.metricDisplay ? ` (${pickedOpt.metricDisplay})` : ""}, which had the deepest, healthiest on-chain pool — much safer against rug pulls and heavy slippage.`
        : `You chose ${pickedOpt.label}${pickedOpt.metricDisplay ? ` (${pickedOpt.metricDisplay})` : ""}, which had thinner liquidity or higher risk than ${correctOpt?.label ?? "the safer pool"}${correctOpt?.metricDisplay ? ` (${correctOpt.metricDisplay})` : ""}.`;
    }
    if (currentRound.type === "chart-detective") {
      const coinLabel =
        currentRound.hiddenAssetSymbol ||
        currentRound.hiddenAssetName ||
        "this coin";
      return isRight
        ? `You picked "${pickedOpt.label}" — spot on! ${coinLabel} followed that exact trajectory in the second half of the 7-day CoinGecko chart.`
        : `You picked "${pickedOpt.label}", but ${coinLabel} actually finished "${correctOpt?.label ?? "differently"}" once the rest of the 7-day chart played out.`;
    }
    return isRight
      ? `You chose ${pickedOpt.label}${pickedOpt.metricDisplay ? ` (${pickedOpt.metricDisplay})` : ""}, which outperformed the other live options over the last 24 hours.`
      : `You chose ${pickedOpt.label}${pickedOpt.metricDisplay ? ` (${pickedOpt.metricDisplay})` : ""}, while ${correctOpt?.label ?? "the winner"} led at ${correctOpt?.metricDisplay ?? "a higher 24h return"}.`;
  })();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <ConfettiBurst active={confettiOn} />
      {controlsBar}

      {/* Live Game HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#D7E7DC] bg-white py-0.5 pr-3 pl-1 font-extrabold text-[#19412D] shadow-2xs">
            <span className="size-6 overflow-hidden rounded-full border border-[#4BCC00]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  playStyle === "duel"
                    ? "/mascots/gecko-duel.jpg"
                    : "/mascots/gecko-think.jpg"
                }
                alt="Player mascot"
                className="size-full object-cover"
              />
            </span>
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
                isHostWaitingForAccept
                  ? "border border-amber-300 bg-amber-50 text-amber-800"
                  : timeLeft <= 5
                  ? "animate-pulse bg-red-500 text-white"
                  : "bg-[#19412D] text-[#14F195]"
              }`}
            >
              <Clock className="size-3.5" />
              {isHostWaitingForAccept
                ? `${timeLeft}s · Waiting for accept`
                : `${timeLeft}s`}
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

                {choiceExplanation && (
                  <div
                    className={`mt-2.5 rounded-xl border-2 px-3 py-2 text-xs leading-relaxed ${
                      lastResult.status === "win"
                        ? "border-emerald-200 bg-white text-emerald-950"
                        : "border-amber-200 bg-white text-slate-800"
                    }`}
                  >
                    <strong
                      className={
                        lastResult.status === "win"
                          ? "text-[#2F8500]"
                          : "text-amber-700"
                      }
                    >
                      {lastResult.status === "win"
                        ? "✓ Why your pick was right:"
                        : "✗ Why your pick missed:"}
                    </strong>{" "}
                    {choiceExplanation}
                  </div>
                )}

                <div className="mt-2.5 rounded-xl border-2 border-slate-200/80 bg-white px-3 py-2 text-xs text-slate-700">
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
