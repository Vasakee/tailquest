import { NextRequest, NextResponse } from "next/server";
import { Connection, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import {
  getSolanaTokenPrices,
  getSolanaWalletBalances,
  getSolanaWalletPnl,
} from "@/lib/coingecko";
import { analyzeSolanaToken, type TrafficLight } from "@/lib/safety-engine";

const TOKEN_PROGRAM_ID = new PublicKey(
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
);
const SOL_MINT = "So11111111111111111111111111111111111111112";

export interface GradedHolding {
  mint: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  balance: number;
  priceUsd: number;
  valueUsd: number;
  change24h: number | null;
  verdict: TrafficLight;
  verdictSummary: string;
  category: "major" | "long-tail" | "rwa";
}

export interface WalletGradeReport {
  address: string;
  isDemo: boolean;
  totalValueUsd: number;
  realizedPnlUsd?: number | null;
  unrealizedPnlUsd?: number | null;
  totalHoldings?: number;
  dataSource?: "coingecko-wallet-api" | "solana-rpc";
  grade: "A+" | "A" | "B+" | "B" | "C" | "D";
  score: number;
  headline: string;
  summary: string;
  safePct: number;
  cautionPct: number;
  riskPct: number;
  holdings: GradedHolding[];
  checkedAt: string;
}

const MAJOR_MINTS = new Set([
  SOL_MINT,
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
]);

const DEMO_HOLDINGS_INPUT = [
  { mint: SOL_MINT, balance: 6.4 },
  { mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", balance: 420 },
  { mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", balance: 310 },
  { mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", balance: 14_500_000 },
  { mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3", balance: 280 },
];

const FALLBACK_PRICES: Record<string, number> = {
  [SOL_MINT]: 185,
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: 1,
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: 1,
  JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN: 0.95,
  DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: 0.000032,
  HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3: 0.42,
};

function computeGrade(
  safePct: number,
  cautionPct: number,
  riskPct: number,
  count: number
) {
  let score = Math.round(
    safePct * 0.95 + cautionPct * 0.65 + Math.max(0, 100 - riskPct * 2) * 0.05
  );
  if (count >= 3 && riskPct < 10) score = Math.min(100, score + 4);
  score = Math.max(25, Math.min(99, score));

  if (score >= 92) {
    return {
      grade: "A+" as const,
      score,
      headline: "Rock-solid Solana portfolio",
      summary:
        "Almost all of your value sits in deep, established markets with strong liquidity.",
    };
  }
  if (score >= 82) {
    return {
      grade: "A" as const,
      score,
      headline: "Healthy balance of majors & long-tail",
      summary:
        "Good diversification and liquid markets. Keep an eye on smaller long-tail positions.",
    };
  }
  if (score >= 72) {
    return {
      grade: "B+" as const,
      score,
      headline: "Mostly safe with some spicy picks",
      summary:
        "Your core holdings are liquid, though a portion sits in higher-volatility or thinner pools.",
    };
  }
  if (score >= 60) {
    return {
      grade: "B" as const,
      score,
      headline: "Moderate liquidity exposure",
      summary:
        "Inspect your yellow/red holdings in Token X-Ray before adding more size.",
    };
  }
  if (score >= 45) {
    return {
      grade: "C" as const,
      score,
      headline: "High long-tail risk detected",
      summary:
        "A large chunk of this wallet sits in thin or risky pools. Consider rotating into safer markets.",
    };
  }
  return {
    grade: "D" as const,
    score,
    headline: "Danger zone — illiquid holdings",
    summary:
      "Most holdings have thin liquidity or major safety flags. Run Token X-Ray on each position.",
  };
}

export async function GET(req: NextRequest) {
  try {
    const isDemo = req.nextUrl.searchParams.get("demo") === "true";
    const address = req.nextUrl.searchParams.get("address")?.trim() ?? "";

    let rawBalances: Array<{ mint: string; balance: number }> = [];

    if (isDemo) {
      rawBalances = DEMO_HOLDINGS_INPUT;
    } else {
      if (!address) {
        return NextResponse.json(
          { error: "Provide a Solana wallet address or use demo=true." },
          { status: 400 }
        );
      }

      let pubkey: PublicKey;
      try {
        pubkey = new PublicKey(address);
      } catch {
        return NextResponse.json(
          { error: "Invalid Solana wallet address." },
          { status: 400 }
        );
      }

      // PRIMARY: CoinGecko's new Solana Wallet Data API (balances + pool liquidity + PnL!)
      try {
        const [cgBalRes, cgPnlRes] = await Promise.all([
          getSolanaWalletBalances(address),
          getSolanaWalletPnl(address).catch(() => null),
        ]);
        const attrs = cgBalRes.data?.data?.attributes;
        const pnlAttrs = cgPnlRes?.data?.data?.attributes;

        if (attrs && Array.isArray(attrs.balances)) {
          const cgHoldings: GradedHolding[] = attrs.balances
            .map((b) => {
              const isNative =
                b.token_type === "native" ||
                b.address === "11111111111111111111111111111111";
              const mint = isNative ? SOL_MINT : b.address;
              const balance = Number(b.balance ?? 0);
              const priceUsd = Number(b.price_usd ?? 0);
              const valueUsd = Number(b.value_usd ?? balance * priceUsd);
              const change24h = b.h24_price_change_percentage
                ? Number(b.h24_price_change_percentage)
                : null;
              const reserveUsd = Number(b.total_reserve_in_usd ?? 0);
              const isMajor = isNative || MAJOR_MINTS.has(mint);

              let verdict: TrafficLight = "safe";
              let verdictSummary = "Deep on-chain Solana liquidity.";
              if (!isMajor) {
                if (reserveUsd >= 500_000) {
                  verdict = "safe";
                  verdictSummary = `Strong liquidity ($${(reserveUsd / 1_000_000).toFixed(2)}M pool reserve).`;
                } else if (reserveUsd >= 50_000) {
                  verdict = "caution";
                  verdictSummary = `Moderate liquidity ($${Math.round(reserveUsd / 1_000)}K pool reserve).`;
                } else {
                  verdict = "risk";
                  verdictSummary =
                    reserveUsd > 0
                      ? `Thin liquidity ($${Math.round(reserveUsd).toLocaleString()} reserve) — high slippage risk.`
                      : "Unverified or illiquid long-tail pool.";
                }
              }

              return {
                mint,
                symbol: (b.symbol || "TOKEN").toUpperCase(),
                name: b.name || b.symbol || "Solana Token",
                imageUrl: null,
                balance,
                priceUsd: Number.isFinite(priceUsd) ? priceUsd : 0,
                valueUsd: Number.isFinite(valueUsd) ? valueUsd : 0,
                change24h:
                  change24h !== null && Number.isFinite(change24h)
                    ? change24h
                    : null,
                verdict,
                verdictSummary,
                category: isMajor ? ("major" as const) : ("long-tail" as const),
              } satisfies GradedHolding;
            })
            .filter((h) => h.balance > 0)
            .sort((a, b) => b.valueUsd - a.valueUsd)
            .slice(0, 12);

          const totalValueUsd =
            Number(attrs.total_value_usd ?? 0) ||
            cgHoldings.reduce((s, h) => s + h.valueUsd, 0);
          const realizedPnlUsd =
            typeof pnlAttrs?.total_realized_pnl_usd === "number"
              ? pnlAttrs.total_realized_pnl_usd
              : null;
          const unrealizedPnlUsd =
            typeof pnlAttrs?.total_unrealized_pnl_usd === "number"
              ? pnlAttrs.total_unrealized_pnl_usd
              : null;

          if (totalValueUsd < 0.5) {
            return NextResponse.json({
              address,
              isDemo: false,
              totalValueUsd,
              realizedPnlUsd,
              unrealizedPnlUsd,
              totalHoldings: attrs.total_holdings ?? cgHoldings.length,
              dataSource: "coingecko-wallet-api",
              grade: "A",
              score: 88,
              headline: "Fresh wallet — zero risky tokens!",
              summary:
                "This wallet has less than $0.50 on Solana mainnet and zero risky holdings. Powered by CoinGecko Solana Wallet Data API.",
              safePct: 100,
              cautionPct: 0,
              riskPct: 0,
              holdings: cgHoldings,
              checkedAt: new Date().toISOString(),
            } satisfies WalletGradeReport);
          }

          const safeVal = cgHoldings
            .filter((h) => h.verdict === "safe")
            .reduce((s, h) => s + h.valueUsd, 0);
          const cautionVal = cgHoldings
            .filter((h) => h.verdict === "caution")
            .reduce((s, h) => s + h.valueUsd, 0);
          const riskVal = cgHoldings
            .filter((h) => h.verdict === "risk")
            .reduce((s, h) => s + h.valueUsd, 0);
          const denom = safeVal + cautionVal + riskVal || 1;
          const safePct = Math.round((safeVal / denom) * 100);
          const cautionPct = Math.round((cautionVal / denom) * 100);
          const riskPct = Math.max(0, 100 - safePct - cautionPct);
          const graded = computeGrade(safePct, cautionPct, riskPct, cgHoldings.length);

          return NextResponse.json({
            address,
            isDemo: false,
            totalValueUsd,
            realizedPnlUsd,
            unrealizedPnlUsd,
            totalHoldings: attrs.total_holdings ?? cgHoldings.length,
            dataSource: "coingecko-wallet-api",
            ...graded,
            safePct,
            cautionPct,
            riskPct,
            holdings: cgHoldings,
            checkedAt: new Date().toISOString(),
          } satisfies WalletGradeReport);
        }
      } catch {
        // Fall through to Solana RPC fallback below
      }

      const rpcUrl =
        process.env.NEXT_PUBLIC_SOLANA_RPC_URL ||
        "https://api.mainnet-beta.solana.com";
      const connection = new Connection(rpcUrl, "confirmed");

      const [lamports, tokenAccounts] = await Promise.all([
        connection.getBalance(pubkey),
        connection.getParsedTokenAccountsByOwner(pubkey, {
          programId: TOKEN_PROGRAM_ID,
        }),
      ]);

      if (lamports > 0) {
        rawBalances.push({
          mint: SOL_MINT,
          balance: lamports / LAMPORTS_PER_SOL,
        });
      }

      for (const acc of tokenAccounts.value) {
        const info = acc.account.data.parsed?.info;
        const mint = info?.mint as string | undefined;
        const uiAmount = Number(info?.tokenAmount?.uiAmount ?? 0);
        if (mint && uiAmount > 0) {
          rawBalances.push({ mint, balance: uiAmount });
        }
      }
    }

    if (rawBalances.length === 0) {
      return NextResponse.json({
        address: isDemo ? "DemoWallet...TailQuest" : address,
        isDemo,
        totalValueUsd: 0,
        grade: "B",
        score: 70,
        headline: "Empty wallet — ready to explore",
        summary:
          "No SOL or SPL tokens found on mainnet. Try Demo Wallet mode or inspect any token in X-Ray!",
        safePct: 100,
        cautionPct: 0,
        riskPct: 0,
        holdings: [],
        checkedAt: new Date().toISOString(),
      } satisfies WalletGradeReport);
    }

    // Batch-fetch live prices for up to 20 tokens via CoinGecko
    const mints = rawBalances.slice(0, 20).map((b) => b.mint);
    const priceRes = await getSolanaTokenPrices(mints).catch(() => null);
    const priceMap = priceRes?.data?.data?.attributes?.token_prices ?? {};
    const changeMap =
      priceRes?.data?.data?.attributes?.h24_price_change_percentage ?? {};

    // Sort by USD value and run deep X-Ray on top 6 holdings so response stays fast
    const priced = rawBalances
      .map((b) => {
        const p = Number(priceMap[b.mint] ?? 0) || FALLBACK_PRICES[b.mint] || 0;
        const chg = changeMap[b.mint] ? Number(changeMap[b.mint]) : null;
        return { ...b, priceUsd: p, valueUsd: p * b.balance, change24h: chg };
      })
      .sort((a, b) => b.valueUsd - a.valueUsd)
      .slice(0, 6);

    const reports = await Promise.all(
      priced.map(async (item) => {
        try {
          const r = await analyzeSolanaToken(item.mint);
          const effectivePrice =
            item.priceUsd || r.priceUsd || FALLBACK_PRICES[item.mint] || 0;
          return {
            mint: item.mint,
            symbol: r.symbol,
            name: r.name,
            imageUrl: r.imageUrl,
            balance: item.balance,
            priceUsd: effectivePrice,
            valueUsd: effectivePrice * item.balance,
            change24h: item.change24h ?? r.change24h,
            verdict: r.verdict,
            verdictSummary: r.verdictSummary,
            category: MAJOR_MINTS.has(item.mint)
              ? ("major" as const)
              : ("long-tail" as const),
          } satisfies GradedHolding;
        } catch {
          return {
            mint: item.mint,
            symbol: item.mint.slice(0, 4),
            name: `Token ${item.mint.slice(0, 4)}…`,
            imageUrl: null,
            balance: item.balance,
            priceUsd: item.priceUsd,
            valueUsd: item.valueUsd,
            change24h: item.change24h,
            verdict: "caution" as const,
            verdictSummary: "Limited market data available.",
            category: "long-tail" as const,
          } satisfies GradedHolding;
        }
      })
    );

    const totalValueUsd = reports.reduce((sum, h) => sum + h.valueUsd, 0);

    // If wallet only has dust (< $0.50), give a friendly starter state instead of a harsh D!
    if (totalValueUsd < 0.5) {
      return NextResponse.json({
        address: isDemo ? "DemoWallet (Sample Solana Portfolio)" : address,
        isDemo,
        totalValueUsd,
        grade: "A",
        score: 88,
        headline: "Fresh wallet — zero risky tokens!",
        summary:
          "This wallet has less than $0.50 on Solana mainnet and zero risky holdings. Click 'Try Sample Wallet' above to preview a full multi-token grade!",
        safePct: 100,
        cautionPct: 0,
        riskPct: 0,
        holdings: reports,
        checkedAt: new Date().toISOString(),
      } satisfies WalletGradeReport);
    }

    const safeVal = reports
      .filter((h) => h.verdict === "safe")
      .reduce((s, h) => s + h.valueUsd, 0);
    const cautionVal = reports
      .filter((h) => h.verdict === "caution")
      .reduce((s, h) => s + h.valueUsd, 0);
    const riskVal = reports
      .filter((h) => h.verdict === "risk")
      .reduce((s, h) => s + h.valueUsd, 0);

    const denom = totalValueUsd > 0 ? totalValueUsd : 1;
    const safePct = Math.round((safeVal / denom) * 100);
    const cautionPct = Math.round((cautionVal / denom) * 100);
    const riskPct = Math.max(0, 100 - safePct - cautionPct);

    const graded = computeGrade(safePct, cautionPct, riskPct, reports.length);

    return NextResponse.json({
      address: isDemo ? "DemoWallet (Sample Solana Portfolio)" : address,
      isDemo,
      totalValueUsd,
      ...graded,
      safePct,
      cautionPct,
      riskPct,
      holdings: reports,
      checkedAt: new Date().toISOString(),
    } satisfies WalletGradeReport);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to grade wallet";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
