import { NextRequest, NextResponse } from "next/server";
import { generateChallenge, type Difficulty } from "@/lib/challenge-engine";

export async function GET(req: NextRequest) {
  try {
    const modeParam = req.nextUrl.searchParams.get("mode");
    const mode: "daily" | "practice" | "duel" =
      modeParam === "practice"
        ? "practice"
        : modeParam === "duel"
        ? "duel"
        : "daily";

    const diffParam = req.nextUrl.searchParams.get("difficulty");
    const difficulty: Difficulty =
      diffParam === "intermediate"
        ? "intermediate"
        : diffParam === "advanced"
        ? "advanced"
        : "beginner";

    const seed = req.nextUrl.searchParams.get("seed") ?? undefined;

    const challenge = await generateChallenge(mode, difficulty, seed);
    return NextResponse.json(challenge, {
      headers: {
        "Cache-Control":
          mode === "daily"
            ? "public, s-maxage=120, stale-while-revalidate=300"
            : "no-store",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate challenge";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
