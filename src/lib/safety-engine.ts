/**
 * Deterministic Plain-English Token Safety Engine.
 * Turns raw CoinGecko onchain pool, security, holder, and trade metrics
 * into a Green / Yellow / Red verdict anyone new to crypto can understand.
 */

import {
  getPoolOhlcv,
  getTokenInfo,
  getTokenPools,
  type CGPoolItem,
} from "./coingecko";

export type TrafficLight = "safe" | "caution" | "risk";

export interface SafetyCard {
  id: "liquidity" | "age" | "holders" | "pressure";
  question: string;
  answer: string;
  detail: string;
  status: TrafficLight;
  rawLabel: string;
  rawValue: string;
}

export interface TokenSafetyReport {
  mint: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: number | null;
  change24h: number | null;
  verdict: TrafficLight;
  verdictTitle: string;
  verdictSummary: string;
  isCanonicalOrRegulated: boolean;
  topPoolAddress: string | null;
  dexName: string | null;
  liquidityUsd: number;
  volume24hUsd: number;
  poolAgeDays: number | null;
  top10HolderPct: number | null;
  buys24h: number;
  sells24h: number;
  sparkline: number[];
  cards: SafetyCard[];
  dataSource: "coingecko-analyst" | "coingecko-public" | "fallback";
  checkedAt: string;
}

// Well-known canonical Solana assets & regulated RWAs/stablecoins
// (Regulated issuers retain freeze authority for compliance — not a rug signal)
const CANONICAL_MINTS: Record<
  string,
  { name: string; symbol: string; note: string }
> = {
  So11111111111111111111111111111111111111112: {
    name: "Solana",
    symbol: "SOL",
    note: "Native Solana asset.",
  },
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: {
    name: "USD Coin",
    symbol: "USDC",
    note: "Regulated stablecoin — issuer compliance controls apply.",
  },
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: {
    name: "Tether USD",
    symbol: "USDT",
    note: "Regulated stablecoin — issuer compliance controls apply.",
  },
  JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN: {
    name: "Jupiter",
    symbol: "JUP",
    note: "Major Solana ecosystem token.",
  },
  DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: {
    name: "Bonk",
    symbol: "BONK",
    note: "Established Solana community token.",
  },
  jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL: {
    name: "Jito",
    symbol: "JTO",
    note: "Major Solana staking & MEV protocol token.",
  },
  HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3: {
    name: "Pyth Network",
    symbol: "PYTH",
    note: "Major Solana oracle network token.",
  },
};

export function formatUsdCompact(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "$0";
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

function parseNumber(val: string | number | null | undefined): number | null {
  if (val === null || val === undefined || val === "") return null;
  const num = typeof val === "number" ? val : Number(val);
  return Number.isFinite(num) ? num : null;
}

function pickBestPool(pools: CGPoolItem[]): CGPoolItem | null {
  if (!pools.length) return null;
  return [...pools].sort((a, b) => {
    const liqA = parseNumber(a.attributes.reserve_in_usd) ?? 0;
    const liqB = parseNumber(b.attributes.reserve_in_usd) ?? 0;
    return liqB - liqA;
  })[0];
}

export async function analyzeSolanaToken(
  mint: string
): Promise<TokenSafetyReport> {
  const cleanMint = mint.trim();
  const canonical = CANONICAL_MINTS[cleanMint];

  const [infoRes, poolsRes] = await Promise.allSettled([
    getTokenInfo(cleanMint),
    getTokenPools(cleanMint),
  ]);

  let source: TokenSafetyReport["dataSource"] = "coingecko-analyst";
  const infoAttrs =
    infoRes.status === "fulfilled"
      ? ((source = infoRes.value.source), infoRes.value.data?.data?.attributes)
      : undefined;

  const pools =
    poolsRes.status === "fulfilled"
      ? ((source = poolsRes.value.source), poolsRes.value.data?.data ?? [])
      : [];

  const includedTokens =
    poolsRes.status === "fulfilled" ? poolsRes.value.data?.included ?? [] : [];
  const matchedIncluded = includedTokens.find(
    (t) => t.attributes?.address?.toLowerCase() === cleanMint.toLowerCase()
  );

  const topPool = pickBestPool(pools);

  const name =
    infoAttrs?.name ||
    matchedIncluded?.attributes?.name ||
    canonical?.name ||
    `Token ${cleanMint.slice(0, 4)}…${cleanMint.slice(-4)}`;
  const symbol =
    infoAttrs?.symbol ||
    matchedIncluded?.attributes?.symbol ||
    canonical?.symbol ||
    "TOKEN";
  const imageUrl =
    infoAttrs?.image_url || matchedIncluded?.attributes?.image_url || null;

  const liquidityUsd =
    parseNumber(topPool?.attributes.reserve_in_usd) ??
    parseNumber(infoAttrs?.total_reserve_in_usd) ??
    0;
  const volume24hUsd =
    parseNumber(topPool?.attributes.volume_usd?.h24) ??
    parseNumber(infoAttrs?.volume_usd?.h24) ??
    0;
  const priceUsd =
    parseNumber(infoAttrs?.price_usd) ??
    parseNumber(topPool?.attributes.base_token_price_usd) ??
    null;
  const change24h =
    parseNumber(topPool?.attributes.price_change_percentage?.h24) ?? null;

  const createdAtStr = topPool?.attributes.pool_created_at;
  const poolAgeDays = createdAtStr
    ? Math.max(
        0,
        Math.floor(
          (Date.now() - new Date(createdAtStr).getTime()) / (1000 * 60 * 60 * 24)
        )
      )
    : null;

  const top10HolderPct = parseNumber(
    infoAttrs?.holders?.distribution_percentage?.top_10
  );
  const hasMintAuthority = Boolean(
    infoAttrs?.mint_authority && infoAttrs.mint_authority !== "null"
  );
  const hasFreezeAuthority = Boolean(
    infoAttrs?.freeze_authority && infoAttrs.freeze_authority !== "null"
  );

  const buys24h = topPool?.attributes.transactions?.h24?.buys ?? 0;
  const sells24h = topPool?.attributes.transactions?.h24?.sells ?? 0;

  // Fetch 7-day sparkline from top pool if available
  let sparkline: number[] = [];
  if (topPool?.attributes.address) {
    try {
      const ohlcv = await getPoolOhlcv(topPool.attributes.address, "day", 14);
      const list = ohlcv.data?.data?.attributes?.ohlcv_list ?? [];
      sparkline = [...list].reverse().map((c) => c[4]); // close price
    } catch {
      sparkline = [];
    }
  }

  // ---- Card 1: Liquidity Depth ----
  let liqStatus: TrafficLight = "safe";
  let liqAnswer = "Easy to buy and sell";
  let liqDetail =
    liquidityUsd > 0
      ? `Deep pool with ${formatUsdCompact(liquidityUsd)} available for smooth swaps.`
      : "Deep global liquidity across major Solana DEXs (verified ecosystem asset).";
  if (!canonical && liquidityUsd < 10_000) {
    liqStatus = "risk";
    liqAnswer = "Very thin market";
    liqDetail =
      liquidityUsd === 0
        ? "No active DEX liquidity found on Solana."
        : `Only ${formatUsdCompact(liquidityUsd)} in the main pool — even small swaps face heavy slippage.`;
  } else if (!canonical && liquidityUsd < 50_000) {
    liqStatus = "caution";
    liqAnswer = "Moderate liquidity";
    liqDetail = `${formatUsdCompact(liquidityUsd)} in the main pool. Stick to smaller trade sizes.`;
  }

  // ---- Card 2: Pool Age ----
  let ageStatus: TrafficLight = "safe";
  let ageAnswer =
    poolAgeDays !== null ? `${poolAgeDays} days active` : "Established market";
  let ageDetail = "This market has been trading long enough to build history.";
  if (poolAgeDays !== null) {
    if (poolAgeDays < 3) {
      ageStatus = "risk";
      ageAnswer = poolAgeDays === 0 ? "Brand new (< 24h)" : `${poolAgeDays} days old`;
      ageDetail = "Very new pools carry the highest rug-pull and volatility risk.";
    } else if (poolAgeDays < 30) {
      ageStatus = "caution";
      ageAnswer = `${poolAgeDays} days old`;
      ageDetail = "Still young — watch liquidity closely before sizing up.";
    }
  } else if (!canonical && liquidityUsd < 50_000) {
    ageStatus = "caution";
    ageAnswer = "Age unverified";
    ageDetail = "Pool creation timestamp wasn't reported by the DEX.";
  }

  // ---- Card 3: Creator & Whale Risk ----
  let holderStatus: TrafficLight = "safe";
  let holderAnswer = canonical ? "Verified ecosystem asset" : "Healthy distribution";
  let holderDetail = canonical
    ? canonical.note
    : top10HolderPct !== null
    ? `Top 10 wallets hold ${top10HolderPct.toFixed(1)}% of supply.`
    : "No obvious creator freeze or extreme whale red flags detected.";

  if (!canonical) {
    if (hasFreezeAuthority || (top10HolderPct !== null && top10HolderPct > 60)) {
      holderStatus = "risk";
      holderAnswer = hasFreezeAuthority
        ? "Creator can freeze tokens"
        : "Heavily concentrated";
      holderDetail = hasFreezeAuthority
        ? "Freeze authority is still enabled — wallets holding this token could be locked."
        : `Top 10 wallets control ${top10HolderPct?.toFixed(1)}% of supply, creating high dump risk.`;
    } else if (
      hasMintAuthority ||
      (top10HolderPct !== null && top10HolderPct >= 35)
    ) {
      holderStatus = "caution";
      holderAnswer = hasMintAuthority
        ? "More tokens can be minted"
        : "Moderately concentrated";
      holderDetail = hasMintAuthority
        ? "Mint authority is active, meaning supply can still be increased."
        : `Top 10 wallets hold ${top10HolderPct?.toFixed(1)}% of supply.`;
    }
  }

  // ---- Card 4: Buying vs. Selling Pressure ----
  const totalTrades = buys24h + sells24h;
  const buyRatio = totalTrades > 0 ? buys24h / Math.max(1, sells24h) : null;
  let pressureStatus: TrafficLight = "safe";
  let pressureAnswer = "Balanced trading";
  let pressureDetail =
    totalTrades > 0
      ? `${buys24h.toLocaleString()} buys vs ${sells24h.toLocaleString()} sells in the last 24h.`
      : "Steady market activity.";

  if (
    (buyRatio !== null && buyRatio < 0.4 && totalTrades >= 20) ||
    (change24h !== null && change24h <= -50)
  ) {
    pressureStatus = "risk";
    pressureAnswer = "Heavy selling pressure";
    pressureDetail = `Sellers heavily outnumber buyers (${buys24h} buys vs ${sells24h} sells, ${change24h?.toFixed(1) ?? "0"}% 24h).`;
  } else if (
    (buyRatio !== null && buyRatio < 0.7 && totalTrades >= 20) ||
    (change24h !== null && change24h <= -25)
  ) {
    pressureStatus = "caution";
    pressureAnswer = "More sellers than buyers";
    pressureDetail = `${buys24h.toLocaleString()} buys vs ${sells24h.toLocaleString()} sells over 24h.`;
  } else if (buyRatio !== null && buyRatio > 1.25 && totalTrades >= 20) {
    pressureAnswer = "Strong buyer demand";
  }

  const cards: SafetyCard[] = [
    {
      id: "liquidity",
      question: "Can I trade this easily?",
      answer: liqAnswer,
      detail: liqDetail,
      status: liqStatus,
      rawLabel: "Top pool reserve_in_usd",
      rawValue: formatUsdCompact(liquidityUsd),
    },
    {
      id: "age",
      question: "How old is this market?",
      answer: ageAnswer,
      detail: ageDetail,
      status: ageStatus,
      rawLabel: "pool_created_at",
      rawValue: createdAtStr
        ? new Date(createdAtStr).toISOString().slice(0, 10)
        : "Unknown",
    },
    {
      id: "holders",
      question: "Creator & whale risk?",
      answer: holderAnswer,
      detail: holderDetail,
      status: holderStatus,
      rawLabel: "top_10_holders / authorities",
      rawValue:
        top10HolderPct !== null
          ? `${top10HolderPct.toFixed(1)}% · mint:${hasMintAuthority ? "on" : "off"} · freeze:${hasFreezeAuthority ? "on" : "off"}`
          : `mint:${hasMintAuthority ? "on" : "off"} · freeze:${hasFreezeAuthority ? "on" : "off"}`,
    },
    {
      id: "pressure",
      question: "Buying vs. selling right now?",
      answer: pressureAnswer,
      detail: pressureDetail,
      status: pressureStatus,
      rawLabel: "24h buys / sells",
      rawValue: `${buys24h} buys / ${sells24h} sells`,
    },
  ];

  // Aggregate overall verdict
  const riskCount = cards.filter((c) => c.status === "risk").length;
  const cautionCount = cards.filter((c) => c.status === "caution").length;

  let verdict: TrafficLight = "safe";
  let verdictTitle = "Safe to Trade";
  let verdictSummary =
    "Deep liquidity, established market history, and no major security red flags.";

  if (
    !canonical &&
    (liqStatus === "risk" || holderStatus === "risk" || riskCount >= 2)
  ) {
    verdict = "risk";
    verdictTitle = "High Risk — Be Careful";
    verdictSummary =
      liqStatus === "risk"
        ? "Liquidity is too thin for safe everyday swaps — high chance of heavy slippage or loss."
        : "Major security or whale-concentration risk detected. Double-check before buying.";
  } else if (cautionCount >= 1 || riskCount >= 1) {
    verdict = "caution";
    verdictTitle = "Proceed with Caution";
    verdictSummary =
      "Tradable, but one or more market checks flagged moderate risk. Keep position size small.";
  }

  return {
    mint: cleanMint,
    name,
    symbol,
    imageUrl,
    priceUsd,
    change24h,
    verdict,
    verdictTitle,
    verdictSummary,
    isCanonicalOrRegulated: Boolean(canonical),
    topPoolAddress: topPool?.attributes.address ?? null,
    dexName: topPool?.relationships?.dex?.data?.id ?? null,
    liquidityUsd,
    volume24hUsd,
    poolAgeDays,
    top10HolderPct,
    buys24h,
    sells24h,
    sparkline,
    cards,
    dataSource: source,
    checkedAt: new Date().toISOString(),
  };
}
