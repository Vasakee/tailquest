"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Search,
  ShieldCheck,
  Sparkles,
  Wallet as WalletIcon,
} from "lucide-react";
import { useWallet } from "@solana/wallet-adapter-react";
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
  const [report, setReport] = useState<WalletGradeReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWalletGrade = useCallback(async (demo: boolean, address?: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = demo
        ? "demo=true"
        : `address=${encodeURIComponent(address || "")}`;
      const res = await fetch(`/api/wallet/grade?${qs}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to grade wallet");
      const graded = json as WalletGradeReport;
      setReport(graded);
      if (graded.grade === "D" || graded.grade === "C") {
        onNotify?.(
          "safety",
          `Wallet Safety Warning: Grade ${graded.grade} (${graded.score}/100)`,
          graded.headline || "Some tokens in this wallet have thin liquidity or high risk."
        );
      } else if (!demo) {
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
  }, [onNotify]);

  useEffect(() => {
    if (publicKey) {
      loadWalletGrade(false, publicKey.toBase58());
    }
  }, [publicKey, loadWalletGrade]);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Intro / Action Bar */}
      <div className="tq-card p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-black text-slate-900">
              Wallet IQ Companion
            </h1>
            <p className="mt-0.5 text-sm text-slate-600">
              See your Solana portfolio&apos;s plain-English liquidity &amp; safety grade in one glance.
            </p>
          </div>
          <button
            type="button"
            onClick={() => loadWalletGrade(true)}
            disabled={loading}
            className="tq-btn-green inline-flex shrink-0 items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-sm font-extrabold disabled:opacity-50"
          >
            <Sparkles className="size-4" />
            {loading ? "Grading…" : "Try Sample Wallet"}
          </button>
        </div>

        {!publicKey && !report && (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600">
            <WalletIcon className="size-4 shrink-0 text-slate-400" />
            <span>
              Connect your Phantom or Solflare wallet in the top bar to grade your real holdings, or click{" "}
              <strong>Try Sample Wallet</strong> to preview it instantly.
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
                <p className="text-xs text-slate-400">Tracked Value</p>
                <p className="text-2xl font-bold text-slate-900">
                  $
                  {report.totalValueUsd.toLocaleString("en-US", {
                    maximumFractionDigits: 2,
                  })}
                </p>
              </div>
            </div>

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
