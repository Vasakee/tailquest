"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Flame,
  Gamepad2,
  Gift,
  Home,
  Search,
  Trophy,
  Volume2,
  VolumeX,
  Wallet,
} from "lucide-react";
import { getRankFromXp } from "@/lib/game-fx";
import { useWallet } from "@solana/wallet-adapter-react";
import type { LeaderboardEntry } from "@/app/api/leaderboard/route";
import { WelcomeHero } from "./WelcomeHero";
import { PlayView, type IncomingDuel } from "./PlayView";
import { LeaderboardView } from "./LeaderboardView";
import { XRayView } from "./XRayView";
import { WalletView } from "./WalletView";
import { RewardsModal, type RewardsInventory } from "./RewardsModal";
import {
  NotificationBell,
  ToastBanner,
  type AppNotification,
  type NotificationKind,
  type NotificationTarget,
} from "./NotificationCenter";

const WalletMultiButton = dynamic(
  async () =>
    (await import("@solana/wallet-adapter-react-ui")).WalletMultiButton,
  { ssr: false }
);

type TabId = "home" | "play" | "ranks" | "xray" | "wallet";

export function TailQuestApp() {
  const { publicKey } = useWallet();
  const prevWalletRef = useRef<string | null>(null);
  const walletInitRef = useRef(false);
  const [activeTab, setActiveTab] = useState<TabId>("home");
  const [username, setUsername] = useState<string>("");
  const [xrayMint, setXrayMint] = useState<string | null>(null);
  const [pendingDuel, setPendingDuel] = useState<IncomingDuel | null>(null);
  const [streak, setStreak] = useState<number>(0);
  const [totalXp, setTotalXp] = useState<number>(0);
  const [spentXp, setSpentXp] = useState<number>(0);
  const [rewardsOpen, setRewardsOpen] = useState<boolean>(false);
  const [inventory, setInventory] = useState<RewardsInventory>({
    streakFreezes: 0,
    lifelines5050: 1, // 1 free starter lifeline for new players!
    unlockedBadges: [],
    equippedBadge: null,
  });
  const [muted, setMuted] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notifOpen, setNotifOpen] = useState<boolean>(false);
  const [activeToast, setActiveToast] = useState<AppNotification | null>(null);
  const seenLeaderboardIdsRef = useRef<Set<string> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persistNotifs = useCallback((list: AppNotification[]) => {
    try {
      const serializable = list.map(({ onAction: _omit, ...rest }) => rest);
      localStorage.setItem("tq_notifications", JSON.stringify(serializable));
    } catch {
      // ignore
    }
  }, []);

  const inferTarget = (
    kind: NotificationKind,
    title: string
  ): NotificationTarget => {
    if (kind === "duel") return "play";
    if (kind === "leaderboard" || kind === "onchain") return "ranks";
    if (kind === "wallet") return "wallet";
    if (kind === "reward" || kind === "level-up") return "rewards";
    if (kind === "safety") {
      return title.toLowerCase().includes("wallet") ? "wallet" : "xray";
    }
    return "play";
  };

  const pushNotification = useCallback(
    (
      kind: NotificationKind,
      title: string,
      body: string,
      actionLabel?: string,
      onAction?: () => void
    ) => {
      const item: AppNotification = {
        id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind,
        title,
        body,
        createdAt: new Date().toISOString(),
        read: false,
        target: inferTarget(kind, title),
        actionLabel,
        onAction,
      };
      setNotifications((prev) => {
        const next = [item, ...prev].slice(0, 25);
        persistNotifs(next);
        return next;
      });
      setActiveToast(item);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setActiveToast(null), 4500);
    },
    [persistNotifs]
  );

  const handleMarkRead = useCallback(
    (id: string) => {
      setNotifications((prev) => {
        const next = prev.map((n) => (n.id === id ? { ...n, read: true } : n));
        persistNotifs(next);
        return next;
      });
    },
    [persistNotifs]
  );

  const handleMarkAllRead = useCallback(() => {
    setNotifications((prev) => {
      const next = prev.map((n) => ({ ...n, read: true }));
      persistNotifs(next);
      return next;
    });
  }, [persistNotifs]);

  const handleSelectNotification = useCallback(
    (item: AppNotification) => {
      handleMarkRead(item.id);
      setNotifOpen(false);
      if (item.onAction) {
        item.onAction();
        return;
      }
      const target = item.target ?? inferTarget(item.kind, item.title);
      if (target === "rewards") {
        setRewardsOpen(true);
      } else {
        setActiveTab(target);
      }
    },
    [handleMarkRead]
  );

  // Restore saved notifications & notify on wallet connect / disconnect
  useEffect(() => {
    try {
      const saved = localStorage.getItem("tq_notifications");
      if (saved) {
        const parsed = JSON.parse(saved) as AppNotification[];
        if (Array.isArray(parsed)) setNotifications(parsed.slice(0, 25));
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const current = publicKey ? publicKey.toBase58() : null;
    if (!walletInitRef.current) {
      walletInitRef.current = true;
      prevWalletRef.current = current;
      return;
    }
    if (current && current !== prevWalletRef.current) {
      const short = `${current.slice(0, 4)}…${current.slice(-4)}`;
      pushNotification(
        "wallet",
        `Wallet Connected (${short})`,
        "You now have the On-Chain Verified badge and can save Trophy PDAs on Solana Devnet."
      );
    } else if (!current && prevWalletRef.current) {
      pushNotification(
        "wallet",
        "Wallet Disconnected",
        "Playing in Guest Mode. Reconnect anytime to claim On-Chain Trophies."
      );
    }
    prevWalletRef.current = current;
  }, [publicKey, pushNotification]);

  // Real-time leaderboard polling (every 25s) for real new players & challengers
  useEffect(() => {
    let cancelled = false;
    const pollLeaderboard = async () => {
      try {
        const res = await fetch("/api/leaderboard");
        if (!res.ok) return;
        const json = await res.json();
        const entries = (json.entries ?? []) as LeaderboardEntry[];
        if (cancelled) return;

        if (seenLeaderboardIdsRef.current === null) {
          seenLeaderboardIdsRef.current = new Set(entries.map((e) => e.id));
          return;
        }

        for (const entry of entries) {
          if (!seenLeaderboardIdsRef.current.has(entry.id)) {
            seenLeaderboardIdsRef.current.add(entry.id);
            pushNotification(
              "leaderboard",
              `New Ranked Player: ${entry.name}`,
              `Scored ${entry.score}/1,000 on ${entry.difficulty} mode!`,
              "Challenge 1v1",
              () => {
                setPendingDuel({
                  seed: entry.seed,
                  difficulty: entry.difficulty,
                  challengerName: entry.name,
                  targetScore: entry.score,
                });
                setActiveTab("play");
              }
            );
          }
        }
      } catch {
        // ignore transient polling errors
      }
    };

    pollLeaderboard();
    const interval = setInterval(pollLeaderboard, 25_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [pushNotification]);

  useEffect(() => {
    try {
      const savedStreak = Number(localStorage.getItem("tq_streak") || "0");
      const savedXp = Number(localStorage.getItem("tq_xp") || "0");
      const savedSpent = Number(localStorage.getItem("tq_spent_xp") || "0");
      const savedInv = localStorage.getItem("tq_inventory");
      const savedMuted = localStorage.getItem("tq_muted") === "1";
      const savedName = localStorage.getItem("tq_username") || "";
      if (Number.isFinite(savedStreak)) setStreak(savedStreak);
      if (Number.isFinite(savedXp)) setTotalXp(savedXp);
      if (Number.isFinite(savedSpent)) setSpentXp(savedSpent);
      if (savedInv) {
        setInventory(JSON.parse(savedInv) as RewardsInventory);
      }
      if (savedName) setUsername(savedName);
      setMuted(savedMuted);

      const params = new URLSearchParams(window.location.search);
      if (params.get("duel") || params.get("d")) {
        setActiveTab("play");
      }
    } catch {
      // ignore
    }
  }, []);

  const spendableXp = Math.max(0, totalXp - spentXp);

  const persistInventory = (nextInv: RewardsInventory, nextSpent?: number) => {
    setInventory(nextInv);
    try {
      localStorage.setItem("tq_inventory", JSON.stringify(nextInv));
      if (nextSpent !== undefined) {
        setSpentXp(nextSpent);
        localStorage.setItem("tq_spent_xp", String(nextSpent));
      }
    } catch {
      // ignore
    }
  };

  const handleBuyPowerup = (kind: "freeze" | "lifeline", cost: number) => {
    if (spendableXp < cost) return;
    const nextInv: RewardsInventory = {
      ...inventory,
      streakFreezes:
        kind === "freeze" ? inventory.streakFreezes + 1 : inventory.streakFreezes,
      lifelines5050:
        kind === "lifeline"
          ? inventory.lifelines5050 + 1
          : inventory.lifelines5050,
    };
    persistInventory(nextInv, spentXp + cost);
    pushNotification(
      "reward",
      kind === "freeze"
        ? "Streak Freeze Shield Unlocked!"
        : "50/50 Lifeline Added!",
      kind === "freeze"
        ? "Your daily streak is protected if you miss a day."
        : "Use it inside any 3+ option round to remove a wrong choice."
    );
  };

  const handleBuyOrEquipBadge = (
    badgeId: string,
    label: string,
    cost: number
  ) => {
    const alreadyUnlocked = inventory.unlockedBadges.includes(badgeId);
    if (!alreadyUnlocked && spendableXp < cost) return;
    const equipping = inventory.equippedBadge !== label;
    const nextInv: RewardsInventory = {
      ...inventory,
      unlockedBadges: alreadyUnlocked
        ? inventory.unlockedBadges
        : [...inventory.unlockedBadges, badgeId],
      equippedBadge: equipping ? label : null,
    };
    persistInventory(nextInv, alreadyUnlocked ? spentXp : spentXp + cost);
    pushNotification(
      "reward",
      alreadyUnlocked
        ? equipping
          ? `Equipped ${label}`
          : "Badge Unequipped"
        : `Unlocked ${label}!`,
      equipping
        ? "Your badge now appears in the Play HUD and Leaderboard posts."
        : "You can re-equip it anytime in the Rewards Shop."
    );
  };

  const handleUseLifeline = () => {
    if (inventory.lifelines5050 <= 0) return;
    persistInventory({
      ...inventory,
      lifelines5050: Math.max(0, inventory.lifelines5050 - 1),
    });
  };

  const handleChangeUsername = (next: string) => {
    const clean = next.slice(0, 20);
    setUsername(clean);
    try {
      localStorage.setItem("tq_username", clean);
    } catch {
      // ignore
    }
  };

  const handleEarnXp = (amount: number) => {
    if (amount <= 0) return;
    setTotalXp((prev) => {
      const next = prev + amount;
      const oldRank = getRankFromXp(prev);
      const newRank = getRankFromXp(next);
      if (newRank.level > oldRank.level) {
        pushNotification(
          "level-up",
          `Level Up! Lv.${newRank.level} ${newRank.title}`,
          `You crossed ${next} lifetime XP — check the Rewards Shop to spend XP!`,
          "Open Rewards",
          () => setRewardsOpen(true)
        );
      }
      try {
        localStorage.setItem("tq_xp", String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("tq_muted", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleInspectToken = (mint: string) => {
    setXrayMint(mint);
    setActiveTab("xray");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleChallengePlayer = (entry: LeaderboardEntry) => {
    setPendingDuel({
      seed: entry.seed,
      difficulty: entry.difficulty,
      challengerName: entry.name,
      targetScore: entry.score,
    });
    setActiveTab("play");
    pushNotification(
      "duel",
      `1v1 Duel vs ${entry.name}`,
      `Beat ${entry.score}/1,000 on ${entry.difficulty} mode!`
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const rank = getRankFromXp(totalXp);

  const navItems: Array<{ id: TabId; label: string; icon: typeof Home }> = [
    { id: "home", label: "Home", icon: Home },
    { id: "play", label: "Play", icon: Gamepad2 },
    { id: "ranks", label: "Ranks", icon: Trophy },
    { id: "xray", label: "X-Ray", icon: Search },
    { id: "wallet", label: "Wallet", icon: Wallet },
  ];

  return (
    <div className="flex min-h-screen flex-col text-slate-900">
      {/* Gamified Sticky Top HUD */}
      <header className="sticky top-0 z-30 border-b-2 border-[#D7E7DC] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
          {/* Brand + Rank Pill */}
          <button
            type="button"
            onClick={() => setActiveTab("home")}
            className="flex shrink-0 items-center gap-2.5 text-left transition active:scale-[0.98]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon.svg"
              alt="TailQuest"
              className="size-9 shrink-0 rounded-xl border-2 border-[#19412D] shadow-xs"
            />
            <div className="leading-tight whitespace-nowrap">
              <span className="block text-base font-black tracking-tight text-[#19412D]">
                TailQuest
              </span>
              <span className="hidden text-[11px] font-bold text-[#2F8500] lg:block">
                {username.trim()
                  ? `${username.trim()} · Lv.${rank.level}`
                  : `Lv.${rank.level} · ${rank.title}`}
              </span>
            </div>
          </button>

          {/* Desktop Tactile Switcher */}
          <nav
            aria-label="Primary navigation"
            className="hidden shrink-0 items-center gap-1 rounded-full border-2 border-[#D7E7DC] bg-[#FAF8F2] p-1 md:flex"
          >
            {navItems.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold whitespace-nowrap transition ${
                    active
                      ? "border-2 border-[#2F8500] border-b-3 bg-[#4BCC00] text-[#0E281A]"
                      : "border-2 border-transparent text-[#19412D]/75 hover:bg-white hover:text-[#19412D]"
                  }`}
                >
                  <Icon className="size-3.5 shrink-0" />
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Right HUD: Rewards XP, Streak, Sound, Wallet */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setRewardsOpen(true)}
              title="Open XP Rewards Shop"
              className="inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-amber-300 bg-[#FEF3C7] px-2.5 py-1.5 text-xs font-black whitespace-nowrap text-[#92400E] transition hover:bg-amber-200/80 active:scale-95 sm:gap-1.5 sm:px-3"
            >
              <Gift className="size-3.5 shrink-0 text-[#D97706]" />
              <span>{spendableXp} XP</span>
            </button>

            <span
              title="Daily streak"
              className="hidden shrink-0 items-center gap-1 rounded-full border-2 border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-black whitespace-nowrap text-orange-700 sm:inline-flex"
            >
              <Flame className="size-3.5 shrink-0 fill-orange-500 text-orange-500" />
              {streak}
            </span>

            <NotificationBell
              items={notifications}
              open={notifOpen}
              onToggle={() => setNotifOpen((o) => !o)}
              onSelect={handleSelectNotification}
              onMarkRead={handleMarkRead}
              onMarkAllRead={handleMarkAllRead}
              onClearAll={() => {
                setNotifications([]);
                setNotifOpen(false);
                try {
                  localStorage.removeItem("tq_notifications");
                } catch {
                  // ignore
                }
              }}
            />

            <button
              type="button"
              onClick={toggleMute}
              title={muted ? "Unmute game sounds" : "Mute game sounds"}
              aria-label={muted ? "Unmute game sounds" : "Mute game sounds"}
              className="hidden size-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#D7E7DC] bg-white text-slate-600 transition hover:bg-[#F4FAF6] active:translate-y-0.5 sm:inline-flex"
            >
              {muted ? (
                <VolumeX className="size-4 text-slate-400" />
              ) : (
                <Volume2 className="size-4 text-[#2F8500]" />
              )}
            </button>

            <div className="tq-wallet-btn shrink-0">
              <WalletMultiButton />
            </div>
          </div>
        </div>

        {/* Mint x CoinGecko XP Progress Strip */}
        <div className="h-1.5 w-full bg-[#E5F2E9]">
          <div
            className="tq-sol-gradient h-full transition-all duration-500"
            style={{ width: `${Math.max(6, rank.progressPct)}%` }}
          />
        </div>
      </header>

      {/* Main Game Arena */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-8">
        {activeTab === "home" && (
          <WelcomeHero
            username={username}
            onChangeUsername={handleChangeUsername}
            onStartPlay={() => setActiveTab("play")}
            onGoToXRay={() => setActiveTab("xray")}
            onGoToWallet={() => setActiveTab("wallet")}
          />
        )}
        {activeTab === "play" && (
          <PlayView
            username={username}
            onChangeUsername={handleChangeUsername}
            onInspectToken={handleInspectToken}
            onGoToWallet={() => setActiveTab("wallet")}
            onGoToLeaderboard={() => setActiveTab("ranks")}
            onOpenRewards={() => setRewardsOpen(true)}
            onStreakChange={setStreak}
            onEarnXp={handleEarnXp}
            onNotify={pushNotification}
            lifelinesAvailable={inventory.lifelines5050}
            onUseLifeline={handleUseLifeline}
            equippedBadge={inventory.equippedBadge}
            externalDuel={pendingDuel}
            onClearExternalDuel={() => setPendingDuel(null)}
            muted={muted}
          />
        )}
        {activeTab === "ranks" && (
          <LeaderboardView
            onChallengePlayer={handleChallengePlayer}
            onStartPlay={() => setActiveTab("play")}
          />
        )}
        {activeTab === "xray" && (
          <XRayView initialMint={xrayMint} onNotify={pushNotification} />
        )}
        {activeTab === "wallet" && (
          <WalletView
            onInspectToken={handleInspectToken}
            onNotify={pushNotification}
          />
        )}
      </main>

      <RewardsModal
        open={rewardsOpen}
        onClose={() => setRewardsOpen(false)}
        spendableXp={spendableXp}
        totalXp={totalXp}
        inventory={inventory}
        onBuyPowerup={handleBuyPowerup}
        onBuyOrEquipBadge={handleBuyOrEquipBadge}
      />

      <ToastBanner
        toast={activeToast}
        onDismiss={() => setActiveToast(null)}
        onSelect={handleSelectNotification}
      />

      {/* Clean Attribution Footer (extra bottom padding on mobile for fixed nav) */}
      <footer className="border-t-2 border-[#D7E7DC] bg-white pt-4 pb-24 md:py-4">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-slate-500">
          <span>
            <strong className="font-bold text-[#19412D]">TailQuest</strong> ·
            Lv.{rank.level} {rank.title} · Long Tail Solana Hackathon
          </span>
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-[#2F8500] hover:underline"
          >
            Market &amp; onchain data by CoinGecko API
          </a>
        </div>
      </footer>

      {/* Fixed Bottom Mobile Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 gap-1 border-t-2 border-[#D7E7DC] bg-white/95 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
      >
        {navItems.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-extrabold transition active:scale-95 ${
                active
                  ? "border-2 border-[#2F8500] border-b-3 bg-[#4BCC00] text-[#0E281A]"
                  : "border-2 border-transparent text-[#19412D]/75 hover:bg-[#F4FAF6]"
              }`}
            >
              <Icon className="size-4" />
              {tab.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
