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

// Stores real player submissions for this server instance, merged with
// live on-chain Solana Devnet PlayerProfile PDAs. Zero fake/seeded entries.
const globalStore = globalThis as unknown as {
  __tqLeaderboardReal?: LeaderboardEntry[];
  __tqPostedSeeds?: Set<string>;
};

function getEntries(): LeaderboardEntry[] {
  if (!globalStore.__tqLeaderboardReal) {
    globalStore.__tqLeaderboardReal = [];
  }
  return globalStore.__tqLeaderboardReal;
}

function getPostedSeeds(): Set<string> {
  if (!globalStore.__tqPostedSeeds) {
    globalStore.__tqPostedSeeds = new Set<string>();
  }
  return globalStore.__tqPostedSeeds;
}

export async function GET(req: NextRequest) {
  const diff = req.nextUrl.searchParams.get("difficulty");
  const d = today();

  // Fetch 100% real on-chain Anchor PlayerProfile PDAs from Solana Devnet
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

const GENERIC_NAMES = new Set(["player", "guest", "anon", "anongecko"]);

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawName = String(body?.name ?? "").trim().slice(0, 24);
    const wallet =
      typeof body?.wallet === "string" && body.wallet.length >= 8
        ? `${body.wallet.slice(0, 4)}...${body.wallet.slice(-4)}`
        : null;

    const hasExplicitName =
      rawName.length >= 2 && !GENERIC_NAMES.has(rawName.toLowerCase());

    if (!wallet && !hasExplicitName) {
      return NextResponse.json(
        {
          error:
            "Connect a Solana wallet or enter a player name (min 2 characters) to rank on the Global Leaderboard.",
        },
        { status: 400 }
      );
    }

    const name = hasExplicitName ? rawName : wallet!;
    const score = Math.max(0, Math.min(1000, Math.round(Number(body?.score ?? 0))));
    const difficulty: Difficulty =
      body?.difficulty === "advanced"
        ? "advanced"
        : body?.difficulty === "intermediate"
        ? "intermediate"
        : "beginner";
    const seed = String(body?.seed ?? `${today()}-${difficulty}`).slice(0, 64);
    const streak = Math.max(0, Math.min(365, Math.round(Number(body?.streak ?? 1))));
    const verifiedOnChain = Boolean(body?.verifiedOnChain);

    const dedupeKey = `${name.toLowerCase()}::${seed}`;
    const postedSeeds = getPostedSeeds();
    if (postedSeeds.has(dedupeKey)) {
      return NextResponse.json(
        { error: "Score already posted for this challenge run." },
        { status: 409 }
      );
    }
    postedSeeds.add(dedupeKey);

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
