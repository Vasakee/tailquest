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

// Stores real player submissions persistently in Upstash Redis / Vercel KV
// when configured, with automatic in-memory fallback, merged with live
// on-chain Solana Devnet PlayerProfile PDAs. Zero fake/seeded entries.
const globalStore = globalThis as unknown as {
  __tqLeaderboardReal?: LeaderboardEntry[];
  __tqPostedSeeds?: Set<string>;
};

function getMemEntries(): LeaderboardEntry[] {
  if (!globalStore.__tqLeaderboardReal) {
    globalStore.__tqLeaderboardReal = [];
  }
  return globalStore.__tqLeaderboardReal;
}

function getMemSeeds(): Set<string> {
  if (!globalStore.__tqPostedSeeds) {
    globalStore.__tqPostedSeeds = new Set<string>();
  }
  return globalStore.__tqPostedSeeds;
}

function getKvConfig(): { url: string; token: string } | null {
  const url =
    process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
  const token =
    process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
  if (!url || !token) return null;
  return { url: url.replace(/\/$/, ""), token };
}

async function readStoredEntries(): Promise<LeaderboardEntry[]> {
  const kv = getKvConfig();
  if (kv) {
    try {
      const res = await fetch(`${kv.url}/get/tq_leaderboard_entries`, {
        headers: { Authorization: `Bearer ${kv.token}` },
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data?.result === "string") {
          const parsed = JSON.parse(data.result);
          if (Array.isArray(parsed)) {
            globalStore.__tqLeaderboardReal = parsed as LeaderboardEntry[];
            return globalStore.__tqLeaderboardReal;
          }
        }
      }
    } catch {
      // fall through to memory store
    }
  }
  return getMemEntries();
}

async function writeStoredEntries(entries: LeaderboardEntry[]): Promise<void> {
  globalStore.__tqLeaderboardReal = entries;
  const kv = getKvConfig();
  if (kv) {
    try {
      await fetch(`${kv.url}/set/tq_leaderboard_entries`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${kv.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(entries),
        cache: "no-store",
      });
    } catch {
      // memory store already updated
    }
  }
}

async function hasPostedSeed(dedupeKey: string): Promise<boolean> {
  if (getMemSeeds().has(dedupeKey)) return true;
  const kv = getKvConfig();
  if (kv) {
    try {
      const res = await fetch(
        `${kv.url}/get/tq_lb_seed:${encodeURIComponent(dedupeKey)}`,
        {
          headers: { Authorization: `Bearer ${kv.token}` },
          cache: "no-store",
        }
      );
      if (res.ok) {
        const data = await res.json();
        if (data?.result) {
          getMemSeeds().add(dedupeKey);
          return true;
        }
      }
    } catch {
      // ignore
    }
  }
  return false;
}

async function markSeedPosted(dedupeKey: string): Promise<void> {
  getMemSeeds().add(dedupeKey);
  const kv = getKvConfig();
  if (kv) {
    try {
      // Keep dedupe lock for 7 days (604800s)
      await fetch(
        `${kv.url}/set/tq_lb_seed:${encodeURIComponent(dedupeKey)}/1?EX=604800`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${kv.token}` },
          cache: "no-store",
        }
      );
    } catch {
      // ignore
    }
  }
}

export async function GET(req: NextRequest) {
  const diff = req.nextUrl.searchParams.get("difficulty");
  const d = today();

  // Fetch 100% real on-chain Anchor PlayerProfile PDAs from Solana Devnet
  const [onChainProfiles, storedEntries] = await Promise.all([
    fetchOnChainProfiles(),
    readStoredEntries(),
  ]);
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

  const localEntries = storedEntries.filter(
    (local) =>
      !onChainEntries.some(
        (oc) => oc.name.toLowerCase() === local.name.toLowerCase()
      )
  );

  const list = [...onChainEntries, ...localEntries]
    .filter((e) => (diff && diff !== "all" ? e.difficulty === diff : true))
    .sort((a, b) => b.totalPoints - a.totalPoints || b.score - a.score);

  return NextResponse.json(
    {
      entries: list,
      onChainCount: onChainEntries.length,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

const GENERIC_NAMES = new Set(["player", "guest", "anon", "anongecko"]);
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawName = String(body?.name ?? "").trim().slice(0, 24);
    const rawWallet = typeof body?.wallet === "string" ? body.wallet.trim() : "";
    const wallet = BASE58_RE.test(rawWallet)
      ? `${rawWallet.slice(0, 4)}...${rawWallet.slice(-4)}`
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

    // Block Practice runs from farming infinite leaderboard points
    if (seed.toLowerCase().startsWith("practice")) {
      return NextResponse.json(
        {
          error:
            "Practice runs are for training only. Play Solo Daily or a 1v1 Duel to post to the Global Leaderboard.",
        },
        { status: 400 }
      );
    }

    const streak = Math.max(0, Math.min(365, Math.round(Number(body?.streak ?? 1))));
    // Never trust client-supplied verifiedOnChain; true verified entries come strictly from Solana Devnet PDAs in GET
    const verifiedOnChain = false;

    const dedupeKey = `${name.toLowerCase()}::${seed}`;
    if (await hasPostedSeed(dedupeKey)) {
      return NextResponse.json(
        { error: "Score already posted for this challenge run." },
        { status: 409 }
      );
    }
    await markSeedPosted(dedupeKey);

    const entries = await readStoredEntries();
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
      await writeStoredEntries(entries);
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
    await writeStoredEntries(entries);
    return NextResponse.json({ entry: newEntry, created: true });
  } catch {
    return NextResponse.json(
      { error: "Invalid leaderboard payload" },
      { status: 400 }
    );
  }
}
