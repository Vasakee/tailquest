/**
 * TailQuest Challenge Engine.
 * Supports Solo (Daily & Practice) and 1v1 Friend Duels across
 * Beginner, Intermediate, and Advanced difficulty levels — with deterministic
 * Fisher-Yates shuffling of both rounds and answer options.
 */

import {
  getCategories,
  getFeaturedMarkets,
  getNewSolanaPools,
  getTrendingSolanaPools,
  type CGCategory,
  type CGMarketCoin,
  type CGPoolItem,
  type CGPoolsResponse,
} from "./coingecko";
import { formatUsdCompact } from "./safety-engine";

export type Difficulty = "beginner" | "intermediate" | "advanced";

export type RoundType =
  | "rug-or-real"
  | "higher-lower"
  | "sector-sprint"
  | "chart-detective"
  | "beat-sol";

export interface ChallengeOption {
  id: string;
  label: string;
  sublabel?: string;
  imageUrl?: string | null;
  mint?: string | null;
  clues?: Array<{ label: string; value: string }>;
  metricValue?: number;
  metricDisplay?: string;
  sparkline?: number[];
}

export interface ChallengeRound {
  roundNumber: number;
  type: RoundType;
  badge: string;
  title: string;
  prompt: string;
  hint: string;
  beginnerTakeaway: string;
  maxPoints: number;
  options: ChallengeOption[];
  correctOptionId?: string;
  chartVisible?: number[];
  chartFull?: number[];
  hiddenAssetName?: string;
  hiddenAssetSymbol?: string;
  hiddenAssetMint?: string | null;
  benchmarkLabel?: string;
  benchmarkReturnPct?: number;
  pickCount?: number;
  revealHeadline: string;
  revealDetail: string;
  endpointUsed: string;
}

export interface DailyChallenge {
  seed: string;
  mode: "daily" | "practice" | "duel";
  difficulty: Difficulty;
  timeLimitSeconds: number | null;
  generatedAt: string;
  dataSource: "coingecko-analyst" | "coingecko-public" | "fallback";
  rounds: ChallengeRound[];
}

const COINGECKO_TO_SOLANA_MINT: Record<string, string> = {
  solana: "So11111111111111111111111111111111111111112",
  bonk: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  "jupiter-exchange-solana": "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  "jito-governance-token": "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL",
  "pyth-network": "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3",
  helium: "hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux",
  "render-token": "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof",
  dogwifcoin: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
  raydium: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R",
  orca: "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE",
  "drift-protocol": "DriFtupJYLTosbwoN8koMbEYSx54aFAVLddWsbksjwg7",
  kamino: "KMNo3nJsBXfcpJTVhZcXLW7RmTwTt4GVFE7suUBo9sS",
  wormhole: "85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ",
  popcat: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr",
  "cat-in-a-dogs-world": "MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5",
  "pudgy-penguins": "2zMMhcVQEXDtdE4vsFS7S7D5oUodfJHE8vd1gnBouauv",
  "marinade-staked-sol": "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So",
  "jito-staked-sol": "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn",
};

const FEATURED_COIN_IDS = [
  // Core Solana ecosystem & liquid staking
  "solana",
  "jupiter-exchange-solana",
  "jito-governance-token",
  "pyth-network",
  "raydium",
  "orca",
  "drift-protocol",
  "kamino",
  "wormhole",
  "helium",
  "render-token",
  "marinade-staked-sol",
  "jito-staked-sol",
  // Solana memecoins & culture
  "bonk",
  "dogwifcoin",
  "popcat",
  "cat-in-a-dogs-world",
  "pudgy-penguins",
  // Tokenized RWAs & Gold
  "pax-gold",
  "tether-gold",
  "ondo-finance",
  // Major benchmarks & DeFi
  "bitcoin",
  "ethereum",
  "chainlink",
  "sui",
  "aave",
  "uniswap",
  "pendle",
  "ethena",
  "arbitrum",
];

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Deterministic PRNG (Mulberry32) so Daily & Duel seeds produce identical shuffles */
function createRng(seedNum: number) {
  let a = seedNum >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function parsePoolToken(pool: CGPoolItem, resp: CGPoolsResponse) {
  const baseId = pool.relationships?.base_token?.data?.id ?? "";
  const mint = baseId.startsWith("solana_")
    ? baseId.slice("solana_".length)
    : null;
  const inc = resp.included?.find((t) => t.id === baseId);
  const symbol =
    inc?.attributes?.symbol ||
    pool.attributes.name.split("/")[0]?.trim() ||
    "TOKEN";
  const name = inc?.attributes?.name || symbol;
  const imageUrl = inc?.attributes?.image_url || null;
  const liquidity = Number(pool.attributes.reserve_in_usd ?? 0);
  const volume24h = Number(pool.attributes.volume_usd?.h24 ?? 0);
  const buys = pool.attributes.transactions?.h24?.buys ?? 0;
  const sells = pool.attributes.transactions?.h24?.sells ?? 0;
  const createdAt = pool.attributes.pool_created_at;
  const ageDays = createdAt
    ? Math.max(
        0,
        Math.floor((Date.now() - new Date(createdAt).getTime()) / 86400000)
      )
    : 0;
  return {
    mint,
    symbol,
    name,
    imageUrl,
    liquidity,
    volume24h,
    buys,
    sells,
    ageDays,
  };
}

function buildRugOrReal(
  trendingResp: CGPoolsResponse | null,
  newResp: CGPoolsResponse | null,
  difficulty: Difficulty,
  rng: () => number
): ChallengeRound {
  const minSafeLiq = difficulty === "beginner" ? 150_000 : 60_000;
  const maxRiskLiq = difficulty === "advanced" ? 45_000 : 20_000;

  const healthyPools = seededShuffle(
    (trendingResp?.data ?? []).filter(
      (p) => Number(p.attributes.reserve_in_usd ?? 0) >= minSafeLiq
    ),
    rng
  );
  const riskyPools = seededShuffle(
    (newResp?.data ?? []).filter((p) => {
      const liq = Number(p.attributes.reserve_in_usd ?? 0);
      return liq > 0 && liq < maxRiskLiq;
    }),
    rng
  );

  if (healthyPools.length > 0 && riskyPools.length > 0 && trendingResp && newResp) {
    const safe = parsePoolToken(healthyPools[0], trendingResp);
    const risky = parsePoolToken(riskyPools[0], newResp);

    const makeClues = (t: ReturnType<typeof parsePoolToken>) => [
      { label: "Money in the pool", value: formatUsdCompact(t.liquidity) },
      {
        label: "How long it's existed",
        value: t.ageDays === 0 ? "Under 24 hours" : `${t.ageDays} days`,
      },
      { label: "24h Trading Activity", value: formatUsdCompact(t.volume24h) },
      { label: "Buyers vs Sellers", value: `${t.buys} buys / ${t.sells} sells` },
    ];

    const rawOptions: ChallengeOption[] = [
      {
        id: "safe_pool",
        label: "Option A",
        sublabel: `${safe.symbol} (${safe.name})`,
        imageUrl: safe.imageUrl,
        mint: safe.mint,
        clues: makeClues(safe),
        metricValue: safe.liquidity,
        metricDisplay: formatUsdCompact(safe.liquidity),
      },
      {
        id: "risk_pool",
        label: "Option B",
        sublabel: `${risky.symbol} (${risky.name})`,
        imageUrl: risky.imageUrl,
        mint: risky.mint,
        clues: makeClues(risky),
        metricValue: risky.liquidity,
        metricDisplay: formatUsdCompact(risky.liquidity),
      },
    ];

    const shuffled = seededShuffle(rawOptions, rng).map((opt, idx) => ({
      ...opt,
      label: idx === 0 ? "Mystery Coin A" : "Mystery Coin B",
    }));

    return {
      roundNumber: 1,
      type: "rug-or-real",
      badge: "Spot the Survivor",
      title: "Which Solana coin is safer to buy and cash out?",
      prompt:
        "Both coins are trading on Solana right now. Read the plain-English clues and pick the healthier market.",
      hint: "More money in the pool + an older market usually means you can sell easily without losing money to bad prices.",
      beginnerTakeaway:
        "Rule of thumb: Be very careful with brand-new coins that have under $10K in their pool — you might not be able to sell.",
      maxPoints: 200,
      options: shuffled,
      correctOptionId: "safe_pool",
      revealHeadline: `${safe.symbol} is the healthier market (${formatUsdCompact(safe.liquidity)} in the pool)`,
      revealDetail: `${safe.symbol} has ${formatUsdCompact(safe.liquidity)} available for trading and ${formatUsdCompact(safe.volume24h)} in 24h volume, while ${risky.symbol} has a very thin pool (${formatUsdCompact(risky.liquidity)}).`,
      endpointUsed: "/onchain/networks/solana/trending_pools & new_pools",
    };
  }

  const fallbackOptions = seededShuffle<ChallengeOption>(
    [
      {
        id: "safe_pool",
        label: "Mystery Coin A",
        sublabel: "JUP (Jupiter)",
        mint: COINGECKO_TO_SOLANA_MINT["jupiter-exchange-solana"],
        clues: [
          { label: "Money in the pool", value: "$4.8M" },
          { label: "How long it's existed", value: "310 days" },
          { label: "24h Trading Activity", value: "$12.4M" },
          { label: "Buyers vs Sellers", value: "3,420 buys / 3,110 sells" },
        ],
        metricValue: 4800000,
        metricDisplay: "$4.8M",
      },
      {
        id: "risk_pool",
        label: "Mystery Coin B",
        sublabel: "MOONX (Microcap)",
        mint: null,
        clues: [
          { label: "Money in the pool", value: "$3.2K" },
          { label: "How long it's existed", value: "Under 24 hours" },
          { label: "24h Trading Activity", value: "$18.5K" },
          { label: "Buyers vs Sellers", value: "14 buys / 49 sells" },
        ],
        metricValue: 3200,
        metricDisplay: "$3.2K",
      },
    ],
    rng
  ).map((o, idx) => ({
    ...o,
    label: idx === 0 ? "Mystery Coin A" : "Mystery Coin B",
  }));

  return {
    roundNumber: 1,
    type: "rug-or-real",
    badge: "Spot the Survivor",
    title: "Which Solana coin is safer to buy and cash out?",
    prompt:
      "Compare how much money is in each pool and how long it has existed to pick the safer coin.",
    hint: "More money in the pool + an older market makes it much safer to buy and sell.",
    beginnerTakeaway:
      "Rule of thumb: Avoid brand-new coins with under $10K in their pool — even small trades can crash the price.",
    maxPoints: 200,
    options: fallbackOptions,
    correctOptionId: "safe_pool",
    revealHeadline: "JUP is the established, liquid market ($4.8M in the pool)",
    revealDetail:
      "Deep liquidity and months of trading history protect everyday users from sudden crashes or scams.",
    endpointUsed: "/onchain/networks/solana/trending_pools",
  };
}

function buildHigherLower(
  markets: CGMarketCoin[],
  difficulty: Difficulty,
  rng: () => number
): ChallengeRound {
  const rwas = seededShuffle(
    markets.filter((c) => c.id === "pax-gold" || c.id === "ondo-finance"),
    rng
  );
  const solTokens = seededShuffle(
    markets.filter(
      (c) => c.id !== "pax-gold" && c.id !== "ondo-finance" && c.id !== "solana"
    ),
    rng
  );

  let asset1: CGMarketCoin;
  let asset2: CGMarketCoin;

  if (difficulty === "advanced" && solTokens.length >= 2) {
    // Tighter Solana-vs-Solana matchup on Advanced
    asset1 = solTokens[0];
    asset2 = solTokens[1];
  } else {
    asset1 = rwas[0] ?? markets[0];
    asset2 = solTokens[0] ?? markets[1];
  }

  const r1 =
    asset1.price_change_percentage_7d_in_currency ??
    asset1.price_change_percentage_24h ??
    0;
  const r2 =
    asset2.price_change_percentage_7d_in_currency ??
    asset2.price_change_percentage_24h ??
    0;
  const winner = r1 >= r2 ? asset1 : asset2;

  const opts = seededShuffle<ChallengeOption>(
    [
      {
        id: asset1.id,
        label: asset1.name,
        sublabel: asset1.symbol.toUpperCase(),
        imageUrl: asset1.image,
        mint: COINGECKO_TO_SOLANA_MINT[asset1.id] ?? null,
        metricValue: r1,
        metricDisplay: `${r1 >= 0 ? "+" : ""}${r1.toFixed(2)}%`,
        sparkline: asset1.sparkline_in_7d?.price?.slice(-28) ?? [],
      },
      {
        id: asset2.id,
        label: asset2.name,
        sublabel: asset2.symbol.toUpperCase(),
        imageUrl: asset2.image,
        mint: COINGECKO_TO_SOLANA_MINT[asset2.id] ?? null,
        metricValue: r2,
        metricDisplay: `${r2 >= 0 ? "+" : ""}${r2.toFixed(2)}%`,
        sparkline: asset2.sparkline_in_7d?.price?.slice(-28) ?? [],
      },
    ],
    rng
  );

  return {
    roundNumber: 2,
    type: "higher-lower",
    badge: "Long-Tail Showdown",
    title: "Which asset grew more over the last 7 days?",
    prompt:
      "Compare real-world tokenized assets and Solana tokens — pick the 7-day winner.",
    hint: "Tokenized gold and real-world assets move steadily; smaller Solana coins swing much faster up or down.",
    beginnerTakeaway:
      "Crypto isn't just memecoins — you can also track and hold tokenized gold and real-world assets on Solana for steadier moves.",
    maxPoints: 200,
    options: opts,
    correctOptionId: winner.id,
    revealHeadline: `${winner.name} (${winner.symbol.toUpperCase()}) won the 7-day showdown`,
    revealDetail: `${asset1.symbol.toUpperCase()} moved ${r1 >= 0 ? "+" : ""}${r1.toFixed(2)}% vs ${asset2.symbol.toUpperCase()} at ${r2 >= 0 ? "+" : ""}${r2.toFixed(2)}% over the past 7 days.`,
    endpointUsed: "/coins/markets?price_change_percentage=7d&sparkline=true",
  };
}

function buildSectorSprint(
  categories: CGCategory[],
  difficulty: Difficulty,
  rng: () => number
): ChallengeRound {
  const preferredKeywords = [
    "solana",
    "depin",
    "artificial intelligence",
    "real world assets",
    "meme",
    "decentralized finance",
    "gaming",
    "layer 1",
  ];

  const valid = categories.filter(
    (c) =>
      typeof c.market_cap_change_24h === "number" &&
      c.market_cap &&
      c.market_cap > 500_000_000
  );

  const curated = valid.filter((c) =>
    preferredKeywords.some((kw) => c.name.toLowerCase().includes(kw))
  );

  const choiceCount = difficulty === "beginner" ? 3 : 4;
  const pool = seededShuffle(curated.length >= choiceCount ? curated : valid, rng);
  const picked = pool.slice(0, choiceCount);

  const sorted = [...picked].sort(
    (a, b) => (b.market_cap_change_24h ?? -999) - (a.market_cap_change_24h ?? -999)
  );
  const winner = sorted[0];

  return {
    roundNumber: 3,
    type: "sector-sprint",
    badge: "Sector Sprint",
    title: "Which crypto theme led the last 24 hours?",
    prompt:
      "Money rotates between themes like AI, Gaming, and Real-World Assets every day. Pick today's top mover.",
    hint: "Watch which theme has fresh momentum — strong themes often pull up multiple coins at once.",
    beginnerTakeaway:
      "Checking which sector is heating up helps you understand *why* coins are moving instead of guessing randomly.",
    maxPoints: 200,
    options: seededShuffle(picked, rng).map((cat) => {
      const chg = cat.market_cap_change_24h ?? 0;
      return {
        id: cat.id,
        label: cat.name,
        sublabel: cat.market_cap
          ? `${formatUsdCompact(cat.market_cap)} total size`
          : undefined,
        metricValue: chg,
        metricDisplay: `${chg >= 0 ? "+" : ""}${chg.toFixed(2)}%`,
      };
    }),
    correctOptionId: winner.id,
    revealHeadline: `${winner.name} led with ${(winner.market_cap_change_24h ?? 0) >= 0 ? "+" : ""}${(winner.market_cap_change_24h ?? 0).toFixed(2)}%`,
    revealDetail:
      "Tracking category moves via CoinGecko shows where buyers are rotating across the wider market.",
    endpointUsed: "/coins/categories",
  };
}

function buildChartDetective(
  markets: CGMarketCoin[],
  difficulty: Difficulty,
  rng: () => number
): ChallengeRound {
  const withCharts = seededShuffle(
    markets.filter((c) => (c.sparkline_in_7d?.price?.length ?? 0) >= 24),
    rng
  );
  const target = withCharts[0];
  const full = target.sparkline_in_7d?.price ?? [];
  const step = Math.max(1, Math.floor(full.length / 36));
  const cleanFull = full.filter((_, idx) => idx % step === 0);

  // Beginner sees 65% of the week; Intermediate 55%; Advanced only 45%!
  const ratio =
    difficulty === "beginner" ? 0.65 : difficulty === "advanced" ? 0.45 : 0.55;
  const splitIdx = Math.max(6, Math.floor(cleanFull.length * ratio));
  const visible = cleanFull.slice(0, splitIdx);

  const midPrice = visible[visible.length - 1];
  const endPrice = cleanFull[cleanFull.length - 1];
  const pctMove = midPrice > 0 ? ((endPrice - midPrice) / midPrice) * 100 : 0;

  let correctId = "flat";
  if (pctMove >= 2) correctId = "up";
  else if (pctMove <= -2) correctId = "down";

  return {
    roundNumber: 4,
    type: "chart-detective",
    badge: "Chart Detective",
    title: "What happened next on this real 7-day chart?",
    prompt:
      "We hid the coin name and the rest of the week. Predict how the price finished.",
    hint: "Look at whether the line is making higher bumps (uptrend) or sliding down before the cutoff.",
    beginnerTakeaway:
      "Short-term charts can flip fast — never judge a coin by a price chart alone without checking its liquidity and safety.",
    maxPoints: 200,
    chartVisible: visible,
    chartFull: cleanFull,
    hiddenAssetName: target.name,
    hiddenAssetSymbol: target.symbol.toUpperCase(),
    hiddenAssetMint: COINGECKO_TO_SOLANA_MINT[target.id] ?? null,
    options: [
      { id: "up", label: "Went Up (+2% or more)", sublabel: "Buyers pushed it higher" },
      { id: "flat", label: "Stayed Mostly Flat (-2% to +2%)", sublabel: "Calm sideways trading" },
      { id: "down", label: "Dropped (-2% or more)", sublabel: "Sellers pushed it lower" },
    ],
    correctOptionId: correctId,
    revealHeadline: `It was ${target.name} (${target.symbol.toUpperCase()}) — finished ${pctMove >= 0 ? "+" : ""}${pctMove.toFixed(2)}%`,
    revealDetail: `After the dotted cutoff, ${target.symbol.toUpperCase()} moved ${pctMove >= 0 ? "+" : ""}${pctMove.toFixed(2)}% to $${target.current_price.toLocaleString("en-US", { maximumFractionDigits: 4 })}.`,
    endpointUsed: "/coins/markets?sparkline=true",
  };
}

function buildBeatSol(
  markets: CGMarketCoin[],
  difficulty: Difficulty,
  rng: () => number
): ChallengeRound {
  const sol = markets.find((c) => c.id === "solana");
  const solReturn =
    sol?.price_change_percentage_7d_in_currency ??
    sol?.price_change_percentage_24h ??
    0;

  const pickCount = difficulty === "advanced" ? 4 : 3;
  const candidates = seededShuffle(
    markets.filter((c) => c.id !== "solana"),
    rng
  ).slice(0, 6);

  return {
    roundNumber: 5,
    type: "beat-sol",
    badge: "Beat SOL Basket",
    title: `Pick ${pickCount} coins to beat holding 100% SOL`,
    prompt: `Build a pretend ${pickCount}-coin basket (zero money risked!). Score full points if your 7-day average beats SOL.`,
    hint: "Mixing a steady asset (like Tokenized Gold) with 2 strong Solana coins reduces wild swings.",
    beginnerTakeaway:
      "Spreading across a few different assets (diversification) helps protect you when one single coin has a bad week.",
    maxPoints: 200,
    pickCount,
    benchmarkLabel: "SOL (7d)",
    benchmarkReturnPct: solReturn,
    options: candidates.map((c) => {
      const r7 =
        c.price_change_percentage_7d_in_currency ??
        c.price_change_percentage_24h ??
        0;
      return {
        id: c.id,
        label: c.name,
        sublabel: `${c.symbol.toUpperCase()} · $${c.current_price < 0.01 ? c.current_price.toFixed(6) : c.current_price.toLocaleString("en-US", { maximumFractionDigits: 2 })}`,
        imageUrl: c.image,
        mint: COINGECKO_TO_SOLANA_MINT[c.id] ?? null,
        metricValue: r7,
        metricDisplay: `${r7 >= 0 ? "+" : ""}${r7.toFixed(2)}%`,
        sparkline: c.sparkline_in_7d?.price?.slice(-24) ?? [],
      };
    }),
    revealHeadline: `SOL 7-day benchmark: ${solReturn >= 0 ? "+" : ""}${solReturn.toFixed(2)}%`,
    revealDetail:
      "Comparing your picks against holding SOL is a simple way to test whether extra risk actually paid off.",
    endpointUsed: "/coins/markets?price_change_percentage=7d",
  };
}

export async function generateChallenge(
  mode: "daily" | "practice" | "duel" = "daily",
  difficulty: Difficulty = "beginner",
  customSeed?: string
): Promise<DailyChallenge> {
  const todaySeed = new Date().toISOString().slice(0, 10);
  const seed =
    mode === "daily"
      ? `${todaySeed}-${difficulty}`
      : customSeed ||
        `${todaySeed}-${mode}-${Math.floor(Math.random() * 1000000)}`;

  const rng = createRng(hashSeed(`${seed}:${difficulty}`));

  const [trendingRes, newRes, marketsRes, catsRes] = await Promise.allSettled([
    getTrendingSolanaPools(),
    getNewSolanaPools(),
    getFeaturedMarkets(FEATURED_COIN_IDS),
    getCategories(),
  ]);

  let dataSource: DailyChallenge["dataSource"] = "coingecko-analyst";
  const trendingResp =
    trendingRes.status === "fulfilled"
      ? ((dataSource = trendingRes.value.source), trendingRes.value.data)
      : null;
  const newResp = newRes.status === "fulfilled" ? newRes.value.data : null;
  const markets =
    marketsRes.status === "fulfilled"
      ? ((dataSource = marketsRes.value.source), marketsRes.value.data)
      : [];
  const categories = catsRes.status === "fulfilled" ? catsRes.value.data : [];

  if (markets.length < 4) {
    throw new Error("Insufficient live CoinGecko market data to build challenge");
  }

  const rawRounds: ChallengeRound[] = [
    buildRugOrReal(trendingResp, newResp, difficulty, rng),
    buildHigherLower(markets, difficulty, rng),
    buildSectorSprint(categories, difficulty, rng),
    buildChartDetective(markets, difficulty, rng),
    buildBeatSol(markets, difficulty, rng),
  ];

  // Shuffle round order deterministically so every Practice & Duel feels fresh,
  // while keeping Daily & Duel identical for anyone sharing the same seed!
  const shuffledRounds = seededShuffle(rawRounds, rng).map((r, idx) => ({
    ...r,
    roundNumber: idx + 1,
    badge: `Round ${idx + 1} · ${r.badge}`,
  }));

  return {
    seed,
    mode,
    difficulty,
    timeLimitSeconds: difficulty === "advanced" ? 20 : null,
    generatedAt: new Date().toISOString(),
    dataSource,
    rounds: shuffledRounds,
  };
}
