"use client";

import React from "react";
import {
  Bell,
  Check,
  CheckCheck,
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

export type NotificationTarget =
  | "home"
  | "play"
  | "ranks"
  | "xray"
  | "wallet"
  | "rewards";

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  target?: NotificationTarget;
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
  onSelect?: (item: AppNotification) => void;
}

export function ToastBanner({ toast, onDismiss, onSelect }: ToastBannerProps) {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="tq-pop fixed right-4 bottom-20 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl border-2 border-[#19412D] border-b-4 bg-white p-3.5 shadow-lg sm:right-6 md:bottom-6"
    >
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          onClick={() => {
            onSelect?.(toast);
            onDismiss();
          }}
          className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
        >
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#EEF7F1]">
            {kindIcon(toast.kind)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-black text-[#19412D]">{toast.title}</p>
            <p className="mt-0.5 text-xs leading-snug text-slate-600">
              {toast.body}
            </p>
            {toast.actionLabel && (
              <span className="mt-2 inline-flex items-center rounded-lg bg-[#4BCC00] px-2.5 py-1 text-[11px] font-extrabold text-[#0E281A]">
                {toast.actionLabel}
              </span>
            )}
          </div>
        </button>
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
  onSelect: (item: AppNotification) => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
}

export function NotificationBell({
  items,
  open,
  onToggle,
  onSelect,
  onMarkRead,
  onMarkAllRead,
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
        <div className="tq-card tq-pop absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] p-3.5 shadow-xl">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <span className="text-xs font-black text-[#19412D]">
              Live Alerts ({items.length})
            </span>
            <div className="flex items-center gap-2.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#2F8500] hover:text-[#19412D]"
                >
                  <CheckCheck className="size-3.5" />
                  Mark all read
                </button>
              )}
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAll}
                  className="text-[11px] font-bold text-slate-400 hover:text-[#19412D]"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {items.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No alerts yet. Play a round, unlock a reward, or watch for live
              leaderboard challengers!
            </p>
          ) : (
            <div className="mt-2 max-h-80 space-y-2 overflow-y-auto">
              {items.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-start gap-2 rounded-xl border p-2.5 transition ${
                    item.read
                      ? "border-slate-100 bg-white hover:bg-slate-50"
                      : "border-[#B8E6C6] bg-[#EEF7F1]/90 hover:bg-[#E3F4E8]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(item)}
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                  >
                    <span className="relative mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-white">
                      {kindIcon(item.kind)}
                      {!item.read && (
                        <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-[#4BCC00] ring-2 ring-white" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-xs ${
                          item.read
                            ? "font-bold text-slate-700"
                            : "font-black text-[#19412D]"
                        }`}
                      >
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                        {item.body}
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="text-[10px] font-semibold text-slate-400">
                          {new Date(item.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        <span className="text-[10px] font-extrabold text-[#2F8500]">
                          {item.actionLabel ? `${item.actionLabel} →` : "Open →"}
                        </span>
                      </div>
                    </div>
                  </button>

                  {!item.read && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(item.id)}
                      title="Mark as read"
                      aria-label="Mark as read"
                      className="mt-0.5 shrink-0 rounded-lg p-1 text-[#2F8500] hover:bg-white"
                    >
                      <Check className="size-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
