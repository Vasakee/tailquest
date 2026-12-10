"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet as WalletIcon,
} from "lucide-react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import type { WalletGradeReport } from "@/app/api/wallet/grade/route";
import type { NotificationKind } from "./NotificationCenter";

interface WalletViewProps {
  onInspectToken: (mint: string) => void;
  onNotify?: (
    kind: NotificationKind,
    title: string,
    body: string,
    actionLabel?: string,
    onAction?: () => void
  ) => void;
}

export function WalletView({ onInspectToken, onNotify }: WalletViewProps) {
  const { publicKey } = useWallet();
  const { setVisible: setWalletModalVisible } = useWalletModal();
  const [addressInput, setAddressInput] = useState("");
  const [report, setReport] = useState<WalletGradeReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWalletGrade = useCallback(
    async (address: string) => {
      const clean = address.trim();
      if (!clean) {
        setError("Paste a valid Solana wallet address or connect your wallet.");
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/wallet/grade?address=${encodeURIComponent(clean)}`
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to grade wallet");
        const graded = json as WalletGradeReport;
        setReport(graded);
        if (graded.grade === "D" || graded.grade === "C") {
          onNotify?.(
            "safety",
            `Wallet Safety Warning: Grade ${graded.grade} (${graded.score}/100)`,
            graded.headline ||
              "Some tokens in this wallet have thin liquidity or high risk."
          );
        } else {
          onNotify?.(
            "wallet",
            `Wallet IQ Graded: ${graded.grade} (${graded.score}/100)`,
            graded.headline || "Portfolio safety & liquidity check complete."
          );
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not grade wallet");
      } finally {
        setLoading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    if (publicKey) {
      const addr = publicKey.toBase58();
      setAddressInput(addr);
      loadWalletGrade(addr);
    }
  }, [publicKey, loadWalletGrade]);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Intro / Action Bar */}
      <div className="tq-card rounded-[2rem] bg-gradient-to-br from-[#FAF8F2] via-white to-[#FEF9E7] p-5 sm:p-6">
        <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="size-14 shrink-0 overflow-hidden rounded-full border-3 border-[#FBBF24] bg-[#FEF3C7] shadow-sm sm:size-16">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/mascots/gecko-trophy.jpg"
                alt="Wallet IQ mascot"
                className="size-full object-cover"
              />
            </div>
            <div>
              <span className="inline-flex items-center rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[10px] font-black tracking-wide text-[#92400E] uppercase">
                🛡️ 100% Live On-Chain Grade
              </span>
              <h1 className="mt-1 text-xl font-black text-[#19412D]">
                Wallet IQ Companion
              </h1>
              <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                Grade your real Solana wallet&apos;s liquidity &amp; safety in
                one glance.
              </p>
            </div>
          </div>
          {publicKey ? (
            <button
              type="button"
              onClick={() => loadWalletGrade(publicKey.toBase58())}
              disabled={loading}
              className="tq-btn-green inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-black disabled:opacity-50"
            >
              <RefreshCw className="size-4" />
              {loading ? "Grading…" : "Refresh My Wallet"}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setWalletModalVisible(true)}
              className="tq-btn-green inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-black"
            >
              <WalletIcon className="size-4" />
              Connect My Wallet
            </button>
          )}
        </div>

        {/* Inspect Any Real Solana Address */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadWalletGrade(addressInput);
          }}
          className="mt-4 flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            placeholder="Or paste any public Solana wallet address to grade live…"
            className="flex-1 rounded-full border-2 border-[#D7E7DC] bg-white px-4 py-2.5 text-xs font-mono font-semibold text-[#19412D] outline-none focus:border-[#4BCC00]"
          />
          <button
            type="submit"
            disabled={loading || !addressInput.trim()}
            className="tq-btn-indigo inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-black disabled:opacity-50"
          >
            <Search className="size-3.5" />
            {loading ? "Grading…" : "Grade Address"}
          </button>
        </form>

        {!publicKey && !report && (
          <div className="mt-3 flex items-center gap-2.5 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
            <WalletIcon className="size-4 shrink-0 text-[#2F8500]" />
            <span>
              Connect Phantom/Solflare above or paste any Solana public address
              to inspect real mainnet holdings with live CoinGecko liquidity
              grades.
            </span>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
          <div className="mt-4 space-y-2.5">
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
          </div>
        </div>
      )}

      {!loading && report && (
        <div className="space-y-4">
          {/* Grade Hero Card */}
          <div className="tq-card p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div
                  className={`flex size-16 shrink-0 items-center justify-center rounded-2xl border-2 border-b-4 text-3xl font-black shadow-xs ${
                    report.grade === "A+" || report.grade === "A"
                      ? "border-[#2F8500] bg-[#4BCC00] text-[#0E281A]"
                      : report.grade === "B+" || report.grade === "B"
                      ? "border-[#0D261A] bg-[#19412D] text-[#14F195]"
                      : report.grade === "C"
                      ? "border-amber-600 bg-amber-400 text-amber-950"
                      : "border-red-700 bg-red-500 text-white"
                  }`}
                >
                  {report.grade}
                </div>
                <div>
                  <p className="text-xs font-semibold text-emerald-700 uppercase">
                    {report.isDemo ? "Sample Portfolio Grade" : "Your Wallet Grade"} ·{" "}
                    {report.score}/100
                  </p>
                  <h2 className="text-xl font-bold text-slate-900">
                    {report.headline}
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-600">
                    {report.summary}
                  </p>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <p className="text-xs text-slate-400">
                  Tracked Value
                  {report.totalHoldings ? ` (${report.totalHoldings} tokens)` : ""}
                </p>
                <p className="text-2xl font-bold text-slate-900">
                  $
                  {report.totalValueUsd.toLocaleString("en-US", {
                    maximumFractionDigits: 2,
                  })}
                </p>
                {report.dataSource === "coingecko-wallet-api" && (
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-[#2F8500]">
                    CoinGecko Solana Wallet API
                  </span>
                )}
              </div>
            </div>

            {/* Live CoinGecko Realized & Unrealized PnL */}
            {(typeof report.realizedPnlUsd === "number" ||
              typeof report.unrealizedPnlUsd === "number") && (
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-[#D7E7DC] bg-[#F4FAF6] px-3.5 py-2">
                  <p className="text-[10px] font-bold text-slate-500 uppercase">
                    Realized PnL (CoinGecko)
                  </p>
                  <p
                    className={`mt-0.5 text-sm font-black ${
                      (report.realizedPnlUsd ?? 0) >= 0
                        ? "text-[#2F8500]"
                        : "text-red-600"
                    }`}
                  >
                    {(report.realizedPnlUsd ?? 0) >= 0 ? "+" : "-"}$
                    {Math.abs(report.realizedPnlUsd ?? 0).toLocaleString(
                      "en-US",
                      { maximumFractionDigits: 2 }
                    )}
                  </p>
                </div>
                <div className="rounded-xl border border-[#D7E7DC] bg-[#F4FAF6] px-3.5 py-2">
                  <p className="text-[10px] font-bold text-slate-500 uppercase">
                    Unrealized PnL (CoinGecko)
                  </p>
                  <p
                    className={`mt-0.5 text-sm font-black ${
                      (report.unrealizedPnlUsd ?? 0) >= 0
                        ? "text-[#2F8500]"
                        : "text-red-600"
                    }`}
                  >
                    {(report.unrealizedPnlUsd ?? 0) >= 0 ? "+" : "-"}$
                    {Math.abs(report.unrealizedPnlUsd ?? 0).toLocaleString(
                      "en-US",
                      { maximumFractionDigits: 2 }
                    )}
                  </p>
                </div>
              </div>
            )}

            {/* Safety Breakdown Bar */}
            <div className="mt-5">
              <div className="flex justify-between text-xs font-medium text-slate-600">
                <span>Safe ({report.safePct}%)</span>
                <span>Caution ({report.cautionPct}%)</span>
                <span>High Risk ({report.riskPct}%)</span>
              </div>
              <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="bg-emerald-500 transition-all"
                  style={{ width: `${report.safePct}%` }}
                />
                <div
                  className="bg-amber-400 transition-all"
                  style={{ width: `${report.cautionPct}%` }}
                />
                <div
                  className="bg-red-500 transition-all"
                  style={{ width: `${report.riskPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Holdings List */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Holdings Safety Breakdown
              </h3>
              <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                <ShieldCheck className="size-3.5 text-emerald-600" />
                Click any token to X-Ray
              </span>
            </div>

            {report.holdings.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No SPL tokens found in this wallet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {report.holdings.map((h) => (
                  <div
                    key={h.mint}
                    onClick={() => onInspectToken(h.mint)}
                    className="flex cursor-pointer items-center justify-between gap-3 py-3 transition hover:bg-slate-50/80"
                  >
                    <div className="flex items-center gap-3">
                      {h.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={h.imageUrl}
                          alt={h.symbol}
                          className="size-9 rounded-full border border-slate-100 bg-white object-cover"
                        />
                      ) : (
                        <div className="flex size-9 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700">
                          {h.symbol.slice(0, 3)}
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {h.symbol}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              h.verdict === "safe"
                                ? "bg-emerald-100 text-emerald-800"
                                : h.verdict === "caution"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-red-100 text-red-700"
                            }`}
                          >
                            {h.verdict}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          {h.balance.toLocaleString("en-US", {
                            maximumFractionDigits: 4,
                          })}{" "}
                          {h.symbol}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-right">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          $
                          {h.valueUsd.toLocaleString("en-US", {
                            maximumFractionDigits: 2,
                          })}
                        </p>
                        {h.change24h !== null && (
                          <p
                            className={`text-xs font-medium ${
                              h.change24h >= 0
                                ? "text-emerald-600"
                                : "text-red-500"
                            }`}
                          >
                            {h.change24h >= 0 ? "+" : ""}
                            {h.change24h.toFixed(1)}%
                          </p>
                        )}
                      </div>
                      <Search className="size-4 text-slate-400" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <p className="text-right text-[11px] text-slate-400">
            Onchain prices &amp; safety checks by CoinGecko API
          </p>
        </div>
      )}
    </div>
  );
}
