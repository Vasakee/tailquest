import { NextRequest, NextResponse } from "next/server";
import type { Difficulty } from "@/lib/challenge-engine";

export type DuelStatus =
  | "pending"
  | "accepted"
  | "declined"
  | "completed";

export interface DuelRoom {
  code: string;
  seed: string;
  difficulty: Difficulty;
  timerSeconds: number | null;
  hostName: string;
  hostScore: number | null;
  guestName: string | null;
  guestScore: number | null;
  status: DuelStatus;
  createdAt: string;
  updatedAt: string;
}

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateShortCode(): string {
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

const globalDuels = globalThis as unknown as {
  __tqDuelRooms?: Map<string, DuelRoom>;
};

function getMemStore(): Map<string, DuelRoom> {
  if (!globalDuels.__tqDuelRooms) {
    globalDuels.__tqDuelRooms = new Map<string, DuelRoom>();
  }
  return globalDuels.__tqDuelRooms;
}

function getKvConfig(): { url: string; token: string } | null {
  const url =
    process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
  const token =
    process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
  if (!url || !token) return null;
  return { url: url.replace(/\/$/, ""), token };
}

async function readRoom(code: string): Promise<DuelRoom | null> {
  const kv = getKvConfig();
  if (kv) {
    try {
      const res = await fetch(`${kv.url}/get/tq_duel:${encodeURIComponent(code)}`, {
        headers: { Authorization: `Bearer ${kv.token}` },
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data?.result === "string") {
          return JSON.parse(data.result) as DuelRoom;
        }
      }
    } catch {
      // fall through to memory store
    }
  }
  return getMemStore().get(code) ?? null;
}

async function writeRoom(room: DuelRoom): Promise<void> {
  getMemStore().set(room.code, room);
  const kv = getKvConfig();
  if (kv) {
    try {
      // Persist for 48 hours (172800s) in Upstash / Vercel KV
      await fetch(
        `${kv.url}/set/tq_duel:${encodeURIComponent(room.code)}?EX=172800`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${kv.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(room),
          cache: "no-store",
        }
      );
    } catch {
      // in-memory fallback already updated
    }
  }
}

export async function GET(req: NextRequest) {
  const code = (req.nextUrl.searchParams.get("code") || "").trim().toUpperCase();
  if (!code) {
    return NextResponse.json({ error: "Duel code required" }, { status: 400 });
  }
  const room = await readRoom(code);
  if (!room) {
    return NextResponse.json(
      { error: "Duel invite not found or expired" },
      { status: 404 }
    );
  }
  return NextResponse.json({ room }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const hostName = String(body?.hostName ?? "Player").trim().slice(0, 20) || "Player";
    const difficulty: Difficulty =
      body?.difficulty === "advanced"
        ? "advanced"
        : body?.difficulty === "intermediate"
        ? "intermediate"
        : "beginner";

    const rawTimer = body?.timerSeconds;
    const timerSeconds =
      rawTimer === 15 || rawTimer === 20 || rawTimer === 30 ? rawTimer : null;

    const hostScore =
      typeof body?.hostScore === "number"
        ? Math.max(0, Math.min(1000, Math.round(body.hostScore)))
        : null;

    let code = generateShortCode();
    let attempts = 0;
    while ((await readRoom(code)) && attempts < 5) {
      code = generateShortCode();
      attempts++;
    }

    const seed =
      typeof body?.seed === "string" && body.seed.trim()
        ? body.seed.trim().slice(0, 64)
        : `d-${code}-${new Date().toISOString().slice(0, 10)}`;

    const now = new Date().toISOString();
    const room: DuelRoom = {
      code,
      seed,
      difficulty,
      timerSeconds,
      hostName,
      hostScore,
      guestName: null,
      guestScore: null,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    };

    await writeRoom(room);
    return NextResponse.json({ room });
  } catch {
    return NextResponse.json({ error: "Invalid duel payload" }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const code = String(body?.code ?? "").trim().toUpperCase();
    const action = String(body?.action ?? "");
    const room = await readRoom(code);

    if (!room) {
      return NextResponse.json({ error: "Duel room not found" }, { status: 404 });
    }

    const now = new Date().toISOString();

    if (action === "accept") {
      if (room.status !== "pending") {
        return NextResponse.json(
          { error: `Duel invite is already ${room.status}` },
          { status: 409 }
        );
      }
      const guestName =
        String(body?.guestName ?? "Challenger").trim().slice(0, 20) ||
        "Challenger";
      room.guestName = guestName;
      room.status = "accepted";
      room.updatedAt = now;
      await writeRoom(room);
      return NextResponse.json({ room });
    }

    if (action === "decline") {
      if (room.status !== "pending") {
        return NextResponse.json(
          { error: `Cannot decline a duel that is already ${room.status}` },
          { status: 409 }
        );
      }
      const guestName =
        String(body?.guestName ?? "Your friend").trim().slice(0, 20) ||
        "Your friend";
      room.guestName = guestName;
      room.status = "declined";
      room.updatedAt = now;
      await writeRoom(room);
      return NextResponse.json({ room });
    }

    if (action === "submit_score") {
      if (room.status === "declined") {
        return NextResponse.json(
          { error: "Cannot submit score for a declined duel" },
          { status: 409 }
        );
      }
      const role = body?.role === "host" ? "host" : "guest";
      const score = Math.max(
        0,
        Math.min(1000, Math.round(Number(body?.score ?? 0)))
      );
      if (role === "host") {
        if (room.hostScore === null) room.hostScore = score;
      } else {
        if (room.guestScore === null) room.guestScore = score;
        if (!room.guestName && body?.guestName) {
          room.guestName = String(body.guestName).trim().slice(0, 20);
        }
      }
      if (room.hostScore !== null && room.guestScore !== null) {
        room.status = "completed";
      }
      room.updatedAt = now;
      await writeRoom(room);
      return NextResponse.json({ room });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Failed to update duel" }, { status: 400 });
  }
}
