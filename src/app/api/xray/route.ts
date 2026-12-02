import { NextRequest, NextResponse } from "next/server";
import { analyzeSolanaToken } from "@/lib/safety-engine";

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function GET(req: NextRequest) {
  try {
    const mint = req.nextUrl.searchParams.get("mint")?.trim() ?? "";
    if (!mint || !BASE58_RE.test(mint)) {
      return NextResponse.json(
        { error: "Please enter a valid Solana token address (32–44 base58 characters)." },
        { status: 400 }
      );
    }

    const report = await analyzeSolanaToken(mint);
    return NextResponse.json(report, {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unable to inspect token right now";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
