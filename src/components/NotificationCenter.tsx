"use client";

import React from "react";
import {
  Bell,
  CheckCircle2,
  Gift,
  ShieldAlert,
  ShieldCheck,
  Swords,
  Trophy,
  Wallet,
  X,
} from "lucide-react";

export type NotificationKind =
  | "level-up"
  | "reward"
  | "leaderboard"
  | "duel"
  | "safety"
  | "wallet"
  | "onchain";

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  actionLabel?: string;
  onAction?: () => void;
}

function kindIcon(kind: NotificationKind) {
  switch (kind) {
    case "level-up":
      return <Trophy className="size-4 text-[#2F8500]" />;
    case "reward":
      return <Gift className="size-4 text-[#2F8500]" />;
    case "leaderboard":
      return <CheckCircle2 className="size-4 text-[#2F8500]" />;
    case "duel":
      return <Swords className="size-4 text-[#19412D]" />;
    case "safety":
      return <ShieldAlert className="size-4 text-red-600" />;
    case "wallet":
      return <Wallet className="size-4 text-[#2F8500]" />;
    case "onchain":
      return <ShieldCheck className="size-4 text-[#2F8500]" />;
  }
}

interface ToastBannerProps {
  toast: AppNotification | null;
  onDismiss: () => void;
}

export function ToastBanner({ toast, onDismiss }: ToastBannerProps) {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="tq-pop fixed right-4 bottom-20 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl border-2 border-[#19412D] border-b-4 bg-white p-3.5 shadow-lg sm:right-6 md:bottom-6"
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#EEF7F1]">
          {kindIcon(toast.kind)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-black text-[#19412D]">{toast.title}</p>
          <p className="mt-0.5 text-xs leading-snug text-slate-600">
            {toast.body}
          </p>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={() => {
                toast.onAction?.();
                onDismiss();
              }}
              className="mt-2 inline-flex items-center rounded-lg bg-[#4BCC00] px-2.5 py-1 text-[11px] font-extrabold text-[#0E281A] hover:bg-[#43B800]"
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

interface NotificationBellProps {
  items: AppNotification[];
  open: boolean;
  onToggle: () => void;
  onClearAll: () => void;
}

export function NotificationBell({
  items,
  open,
  onToggle,
  onClearAll,
}: NotificationBellProps) {
  const unreadCount = items.filter((i) => !i.read).length;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        title="Notifications"
        aria-label="Notifications"
        className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#D7E7DC] bg-white text-slate-600 transition hover:bg-[#F4FAF6] active:translate-y-0.5"
      >
        <Bell className="size-4 text-[#19412D]" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-[#4BCC00] text-[10px] font-black text-[#0E281A] ring-2 ring-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="tq-card tq-pop absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] p-3.5 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <span className="text-xs font-black text-[#19412D]">
              Live Alerts ({items.length})
            </span>
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-[11px] font-bold text-slate-400 hover:text-[#19412D]"
              >
                Clear all
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No alerts yet. Play a round, unlock a reward, or watch for live
              leaderboard challengers!
            </p>
          ) : (
            <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start gap-2.5 rounded-xl border border-[#E5F2E9] bg-[#F4FAF6]/70 p-2.5"
                >
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-white">
                    {kindIcon(item.kind)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-[#19412D]">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                      {item.body}
                    </p>
                    {item.actionLabel && item.onAction && (
                      <button
                        type="button"
                        onClick={() => {
                          item.onAction?.();
                          onToggle();
                        }}
                        className="mt-1.5 inline-flex items-center rounded-lg bg-[#4BCC00] px-2 py-0.5 text-[10px] font-extrabold text-[#0E281A] hover:bg-[#43B800]"
                      >
                        {item.actionLabel}
                      </button>
                    )}
                    <p className="mt-1 text-[10px] font-semibold text-slate-400">
                      {new Date(item.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
