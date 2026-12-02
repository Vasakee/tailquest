import { NextRequest, NextResponse } from "next/server";
import type { Difficulty } from "@/lib/challenge-engine";
import { fetchOnChainProfiles } from "@/lib/solana-program";

export interface LeaderboardEntry {
  id: string;
  name: string;
  wallet: string | null;
  score: number;
  totalPoints: number;
  streak: number;
  difficulty: Difficulty;
  seed: string;
  verifiedOnChain: boolean;
  updatedAt: string;
}

const today = () => new Date().toISOString().slice(0, 10);

// In-memory store (seeded with initial Season 1 challengers so users can
// immediately browse rankings and challenge any player to a 1v1 Duel)
const globalStore = globalThis as unknown as {
  __tqLeaderboard?: LeaderboardEntry[];
};

function getInitialEntries(): LeaderboardEntry[] {
  const d = today();
  return [
    {
      id: "lb-1",
      name: "SolGecko.sol",
      wallet: "7xKX...9pQz",
      score: 940,
      totalPoints: 4820,
      streak: 12,
      difficulty: "advanced",
      seed: `${d}-advanced`,
      verifiedOnChain: true,
      updatedAt: new Date(Date.now() - 1000 * 60 * 14).toISOString(),
    },
    {
      id: "lb-2",
      name: "TundeBuilds",
      wallet: "4mNp...2kLw",
      score: 880,
      totalPoints: 3910,
      streak: 9,
      difficulty: "intermediate",
      seed: `${d}-intermediate`,
      verifiedOnChain: true,
      updatedAt: new Date(Date.now() - 1000 * 60 * 32).toISOString(),
    },
    {
      id: "lb-3",
      name: "LunaTrader",
      wallet: "9qVb...5rTx",
      score: 840,
      totalPoints: 3450,
      streak: 7,
      difficulty: "beginner",
      seed: `${d}-beginner`,
      verifiedOnChain: true,
      updatedAt: new Date(Date.now() - 1000 * 60 * 55).toISOString(),
    },
    {
      id: "lb-4",
      name: "JupScout",
      wallet: "2cDf...8wYa",
      score: 780,
      totalPoints: 2640,
      streak: 5,
      difficulty: "intermediate",
      seed: `${d}-intermediate`,
      verifiedOnChain: false,
      updatedAt: new Date(Date.now() - 1000 * 60 * 90).toISOString(),
    },
    {
      id: "lb-5",
      name: "MintRunner",
      wallet: null,
      score: 720,
      totalPoints: 1890,
      streak: 4,
      difficulty: "beginner",
      seed: `${d}-beginner`,
      verifiedOnChain: false,
      updatedAt: new Date(Date.now() - 1000 * 60 * 140).toISOString(),
    },
    {
      id: "lb-6",
      name: "BonkWatcher",
      wallet: "6hJk...1vBn",
      score: 640,
      totalPoints: 1420,
      streak: 3,
      difficulty: "beginner",
      seed: `${d}-beginner`,
      verifiedOnChain: true,
      updatedAt: new Date(Date.now() - 1000 * 60 * 210).toISOString(),
    },
  ];
}

function getEntries(): LeaderboardEntry[] {
  if (!globalStore.__tqLeaderboard) {
    globalStore.__tqLeaderboard = getInitialEntries();
  }
  return globalStore.__tqLeaderboard;
}

export async function GET(req: NextRequest) {
  const diff = req.nextUrl.searchParams.get("difficulty");
  const d = today();

  // Merge live on-chain Anchor PlayerProfile PDAs from Solana Devnet
  const onChainProfiles = await fetchOnChainProfiles();
  const onChainEntries: LeaderboardEntry[] = onChainProfiles.map((p) => ({
    id: `pda-${p.pda}`,
    name: p.nickname,
    wallet: `${p.authority.slice(0, 4)}...${p.authority.slice(-4)}`,
    score: p.bestScore,
    totalPoints: p.totalPoints,
    streak: p.streak,
    difficulty: p.difficulty,
    seed: `${d}-${p.difficulty}`,
    verifiedOnChain: true,
    updatedAt: new Date().toISOString(),
  }));

  const localEntries = getEntries().filter(
    (local) =>
      !onChainEntries.some(
        (oc) => oc.name.toLowerCase() === local.name.toLowerCase()
      )
  );

  const list = [...onChainEntries, ...localEntries]
    .filter((e) => (diff && diff !== "all" ? e.difficulty === diff : true))
    .sort((a, b) => b.totalPoints - a.totalPoints || b.score - a.score);

  return NextResponse.json({
    entries: list,
    onChainCount: onChainEntries.length,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawName = String(body?.name ?? "").trim().slice(0, 20);
    const name = rawName || "AnonGecko";
    const score = Math.max(0, Math.min(1000, Math.round(Number(body?.score ?? 0))));
    const difficulty: Difficulty =
      body?.difficulty === "advanced"
        ? "advanced"
        : body?.difficulty === "intermediate"
        ? "intermediate"
        : "beginner";
    const seed = String(body?.seed ?? `${today()}-${difficulty}`).slice(0, 64);
    const streak = Math.max(0, Math.min(365, Math.round(Number(body?.streak ?? 1))));
    const wallet =
      typeof body?.wallet === "string" && body.wallet.length >= 8
        ? `${body.wallet.slice(0, 4)}...${body.wallet.slice(-4)}`
        : null;
    const verifiedOnChain = Boolean(body?.verifiedOnChain);

    const entries = getEntries();
    const existing = entries.find(
      (e) => e.name.toLowerCase() === name.toLowerCase()
    );

    if (existing) {
      existing.score = Math.max(existing.score, score);
      existing.totalPoints += score;
      existing.streak = Math.max(existing.streak, streak);
      existing.difficulty = difficulty;
      existing.seed = seed;
      existing.wallet = wallet ?? existing.wallet;
      existing.verifiedOnChain = existing.verifiedOnChain || verifiedOnChain;
      existing.updatedAt = new Date().toISOString();
      return NextResponse.json({ entry: existing, updated: true });
    }

    const newEntry: LeaderboardEntry = {
      id: `lb-${Date.now()}`,
      name,
      wallet,
      score,
      totalPoints: score,
      streak,
      difficulty,
      seed,
      verifiedOnChain,
      updatedAt: new Date().toISOString(),
    };
    entries.push(newEntry);
    return NextResponse.json({ entry: newEntry, created: true });
  } catch {
    return NextResponse.json(
      { error: "Invalid leaderboard payload" },
      { status: 400 }
    );
  }
}
