"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Code2,
  ExternalLink,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { VersionedTransaction } from "@solana/web3.js";
import type { TokenSafetyReport, TrafficLight } from "@/lib/safety-engine";
import type { NotificationKind } from "./NotificationCenter";
import { Sparkline } from "./Sparkline";

const SOL_MINT = "So11111111111111111111111111111111111111112";

const QUICK_TOKENS = [
  { label: "JUP", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
  { label: "BONK", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
  { label: "PYTH", mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3" },
  { label: "WIF", mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm" },
  { label: "SOL", mint: SOL_MINT },
];

function statusStyles(status: TrafficLight) {
  if (status === "safe") {
    return {
      badge: "bg-emerald-100 text-emerald-800",
      border: "border-emerald-200 bg-emerald-50/70",
      dot: "bg-emerald-500",
      label: "Safe",
    };
  }
  if (status === "caution") {
    return {
      badge: "bg-amber-100 text-amber-800",
      border: "border-amber-200 bg-amber-50/70",
      dot: "bg-amber-500",
      label: "Caution",
    };
  }
  return {
    badge: "bg-red-100 text-red-800",
    border: "border-red-200 bg-red-50/70",
    dot: "bg-red-500",
    label: "High Risk",
  };
}

interface XRayViewProps {
  initialMint?: string | null;
  onNotify?: (
    kind: NotificationKind,
    title: string,
    body: string,
    actionLabel?: string,
    onAction?: () => void
  ) => void;
}

export function XRayView({ initialMint, onNotify }: XRayViewProps) {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();

  const [mintInput, setMintInput] = useState(
    initialMint || QUICK_TOKENS[0].mint
  );
  const [report, setReport] = useState<TokenSafetyReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showRaw, setShowRaw] = useState(false);

  // 1-Click Safe Swap state
  const [solAmount, setSolAmount] = useState("0.05");
  const [swapping, setSwapping] = useState(false);
  const [swapSig, setSwapSig] = useState<string | null>(null);
  const [swapError, setSwapError] = useState<string | null>(null);
  const [overrideRisk, setOverrideRisk] = useState(false);

  const runXRay = useCallback(async (targetMint: string) => {
    const clean = targetMint.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setSwapSig(null);
    setSwapError(null);
    setOverrideRisk(false);

    try {
      const res = await fetch(`/api/xray?mint=${encodeURIComponent(clean)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to inspect token");
      const parsed = json as TokenSafetyReport;
      setReport(parsed);
      if (parsed.verdict === "risk" || parsed.verdict === "caution") {
        onNotify?.(
          "safety",
          `${parsed.verdict === "risk" ? "High Risk" : "Caution"}: ${parsed.symbol}`,
          parsed.verdictSummary || parsed.verdictTitle
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not inspect token");
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    const target = initialMint || QUICK_TOKENS[0].mint;
    setMintInput(target);
    runXRay(target);
  }, [initialMint, runXRay]);

  const handleSwap = async () => {
    if (!publicKey || !report) return;
    if (report.mint === SOL_MINT) return;
    setSwapping(true);
    setSwapError(null);
    setSwapSig(null);

    try {
      const lamports = Math.floor(Number(solAmount) * 1_000_000_000);
      if (!Number.isFinite(lamports) || lamports <= 0) {
        throw new Error("Enter a valid SOL amount");
      }

      const quoteRes = await fetch(
        `/api/swap?inputMint=${SOL_MINT}&outputMint=${encodeURIComponent(
          report.mint
        )}&amount=${lamports}&slippageBps=100`
      );
      const quote = await quoteRes.json();
      if (!quoteRes.ok) throw new Error(quote.error || "Quote failed");

      const swapRes = await fetch("/api/swap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quoteResponse: quote,
          userPublicKey: publicKey.toBase58(),
        }),
      });
      const swapJson = await swapRes.json();
      if (!swapRes.ok || !swapJson.swapTransaction) {
        throw new Error(swapJson.error || "Could not build swap transaction");
      }

      const txBuf = Buffer.from(swapJson.swapTransaction, "base64");
      const tx = VersionedTransaction.deserialize(txBuf);
      const sig = await sendTransaction(tx, connection);
      setSwapSig(sig);
      onNotify?.(
        "onchain",
        `Jupiter Swap Confirmed: ${solAmount} SOL → ${report.symbol}`,
        `Tx ${sig.slice(0, 8)}…${sig.slice(-6)} submitted on Solana.`
      );
    } catch (e) {
      setSwapError(e instanceof Error ? e.message : "Swap failed");
    } finally {
      setSwapping(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Playful Mascot Detective Search Card */}
      <div className="tq-card rounded-[2rem] bg-gradient-to-br from-[#FAF8F2] via-white to-[#F0F9FF] p-5 sm:p-6">
        <div className="flex items-center gap-3.5">
          <div className="size-14 shrink-0 overflow-hidden rounded-full border-3 border-[#38BDF8] bg-[#E0F2FE] shadow-sm sm:size-16">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/mascots/gecko-think.jpg"
              alt="Token X-Ray detective gecko"
              className="size-full object-cover"
            />
          </div>
          <div>
            <span className="inline-flex items-center rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[10px] font-black tracking-wide text-[#0369A1] uppercase">
              🔍 Plain-English Detective
            </span>
            <h1 className="mt-1 text-xl font-black text-[#19412D]">
              Token X-Ray Scanner
            </h1>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
              Pick a coin or paste any Solana token address to check liquidity,
              pool age, and scam risk before you swap.
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runXRay(mintInput);
          }}
          className="mt-4 flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={mintInput}
            onChange={(e) => setMintInput(e.target.value)}
            placeholder="Pick a coin below or paste a Solana token address…"
            className="flex-1 rounded-full border-2 border-[#D7E7DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#19412D] outline-none transition focus:border-[#4BCC00]"
          />
          <button
            type="submit"
            disabled={loading}
            className="tq-btn-green inline-flex items-center justify-center gap-1.5 rounded-full px-6 py-2.5 text-sm font-black disabled:opacity-50"
          >
            <Search className="size-4" />
            {loading ? "Scanning…" : "Scan Coin"}
          </button>
        </form>

        <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold text-slate-400">Quick scan:</span>
          {QUICK_TOKENS.map((t) => (
            <button
              key={t.mint}
              type="button"
              onClick={() => {
                setMintInput(t.mint);
                runXRay(t.mint);
              }}
              className={`rounded-full px-3 py-1 text-xs font-extrabold transition ${
                mintInput === t.mint
                  ? "bg-[#19412D] text-[#14F195] shadow-xs"
                  : "border border-[#D7E7DC] bg-white text-[#19412D] hover:bg-[#EEF7F1]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
          </div>
        </div>
      )}

      {!loading && report && (
        <div className="space-y-4">
          {/* Verdict Banner */}
          <div
            className={`rounded-2xl border p-5 ${statusStyles(report.verdict).border}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                {report.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={report.imageUrl}
                    alt={report.symbol}
                    className="size-11 rounded-full border border-white bg-white object-cover shadow-xs"
                  />
                ) : (
                  <div className="flex size-11 items-center justify-center rounded-full bg-white text-sm font-bold text-slate-700">
                    {report.symbol.slice(0, 3)}
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-slate-900">
                      {report.name}
                    </h2>
                    <span className="text-sm font-medium text-slate-500">
                      {report.symbol}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {report.priceUsd !== null
                      ? `$${report.priceUsd < 0.01 ? report.priceUsd.toFixed(6) : report.priceUsd.toLocaleString("en-US", { maximumFractionDigits: 4 })}`
                      : "Price unavailable"}
                    {report.change24h !== null && (
                      <span
                        className={`ml-2 font-semibold ${
                          report.change24h >= 0
                            ? "text-emerald-700"
                            : "text-red-600"
                        }`}
                      >
                        {report.change24h >= 0 ? "+" : ""}
                        {report.change24h.toFixed(2)}% (24h)
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                  statusStyles(report.verdict).badge
                }`}
              >
                {report.verdict === "safe" ? (
                  <ShieldCheck className="size-4" />
                ) : report.verdict === "caution" ? (
                  <AlertTriangle className="size-4" />
                ) : (
                  <ShieldAlert className="size-4" />
                )}
                {report.verdictTitle}
              </span>
            </div>

            <p className="mt-3 text-sm text-slate-700">
              {report.verdictSummary}
            </p>
          </div>

          {/* 4 Plain-English Safety Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {report.cards.map((card) => {
              const st = statusStyles(card.status);
              return (
                <div
                  key={card.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-500">
                      {card.question}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.badge}`}
                    >
                      <span className={`size-1.5 rounded-full ${st.dot}`} />
                      {st.label}
                    </span>
                  </div>
                  <p className="mt-1.5 text-base font-bold text-slate-900">
                    {card.answer}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {card.detail}
                  </p>
                  {showRaw && (
                    <div className="mt-2.5 rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-600">
                      {card.rawLabel}: <strong>{card.rawValue}</strong>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Sparkline + Raw Data Toggle */}
          {report.sparkline.length > 2 && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
                <span>Recent Daily Price Trend (CoinGecko Pool OHLCV)</span>
                <button
                  type="button"
                  onClick={() => setShowRaw((s) => !s)}
                  className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-emerald-700"
                >
                  <Code2 className="size-3.5" />
                  {showRaw ? "Hide raw data" : "Show raw data"}
                </button>
              </div>
              <Sparkline data={report.sparkline} height={72} />
            </div>
          )}

          {/* 1-Click Safe Swap via Jupiter */}
          {report.mint !== SOL_MINT && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Quick Swap into {report.symbol}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Routed through Jupiter with 1% max slippage protection.
                  </p>
                </div>
                <ArrowRightLeft className="size-4 text-emerald-600" />
              </div>

              {report.verdict === "risk" && !overrideRisk ? (
                <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  <p className="font-semibold">
                    Swap locked by Safety Guard
                  </p>
                  <p className="mt-0.5">
                    This token triggered high-risk liquidity or security flags.
                  </p>
                  <button
                    type="button"
                    onClick={() => setOverrideRisk(true)}
                    className="mt-2 font-semibold underline"
                  >
                    I understand the risk — unlock swap anyway
                  </button>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                    <input
                      type="number"
                      step="0.01"
                      min="0.001"
                      value={solAmount}
                      onChange={(e) => setSolAmount(e.target.value)}
                      className="w-20 bg-transparent text-sm font-semibold text-slate-900 outline-none"
                    />
                    <span className="text-xs font-semibold text-slate-500">
                      SOL
                    </span>
                  </div>

                  {publicKey ? (
                    <button
                      type="button"
                      onClick={handleSwap}
                      disabled={swapping}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="size-4" />
                      {swapping
                        ? "Building Swap…"
                        : `Swap ${solAmount} SOL → ${report.symbol}`}
                    </button>
                  ) : (
                    <span className="text-xs font-medium text-slate-500">
                      Connect wallet in the top bar to swap
                    </span>
                  )}
                </div>
              )}

              {swapSig && (
                <a
                  href={`https://solscan.io/tx/${swapSig}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 underline"
                >
                  Swap sent! View on Solscan <ExternalLink className="size-3" />
                </a>
              )}
              {swapError && (
                <p className="mt-2 text-xs text-red-600">{swapError}</p>
              )}
            </div>
          )}

          <p className="text-right text-[11px] text-slate-400">
            Data by CoinGecko API · Checked {new Date(report.checkedAt).toLocaleTimeString()}
          </p>
        </div>
      )}
    </div>
  );
}
