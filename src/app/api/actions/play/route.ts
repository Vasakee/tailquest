import { NextRequest, NextResponse } from "next/server";
import {
  ACTIONS_CORS_HEADERS,
  type ActionGetResponse,
  type ActionPostRequest,
  type ActionPostResponse,
} from "@solana/actions";
import {
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { generateChallenge } from "@/lib/challenge-engine";

const MEMO_PROGRAM_ID = new PublicKey(
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"
);

export async function GET(req: NextRequest) {
  try {
    const challenge = await generateChallenge("daily", "beginner");
    const r2 =
      challenge.rounds.find((r) => r.type === "higher-lower") ??
      challenge.rounds[0];
    const optA = r2.options[0];
    const optB = r2.options[1];

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;

    const payload: ActionGetResponse = {
      type: "action",
      icon: `${baseUrl}/icon.svg`,
      title: `TailQuest Daily · ${challenge.seed}`,
      description: `${r2.title} ${optA.label} vs ${optB.label}. Lock your pick on Solana and beat today's 5-round market challenge! (Data by CoinGecko API)`,
      label: "Play TailQuest",
      links: {
        actions: [
          {
            type: "transaction",
            label: `Pick ${optA.sublabel || optA.label}`,
            href: `${baseUrl}/api/actions/play?pick=${encodeURIComponent(optA.id)}&seed=${encodeURIComponent(challenge.seed)}`,
          },
          {
            type: "transaction",
            label: `Pick ${optB.sublabel || optB.label}`,
            href: `${baseUrl}/api/actions/play?pick=${encodeURIComponent(optB.id)}&seed=${encodeURIComponent(challenge.seed)}`,
          },
        ],
      },
    };

    return NextResponse.json(payload, { headers: ACTIONS_CORS_HEADERS });
  } catch {
    return NextResponse.json(
      { error: "Unable to load today's TailQuest Blink" },
      { status: 500, headers: ACTIONS_CORS_HEADERS }
    );
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { headers: ACTIONS_CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ActionPostRequest;
    const account = new PublicKey(body.account);
    const pick = req.nextUrl.searchParams.get("pick") || "unknown";
    const seed =
      req.nextUrl.searchParams.get("seed") ||
      new Date().toISOString().slice(0, 10);

    const challenge = await generateChallenge("daily", "beginner");
    const r2 =
      challenge.rounds.find((r) => r.type === "higher-lower") ??
      challenge.rounds[0];
    const isCorrect = r2.correctOptionId === pick;

    const rpcUrl =
      process.env.NEXT_PUBLIC_SOLANA_RPC_URL ||
      "https://api.mainnet-beta.solana.com";
    const connection = new Connection(rpcUrl, "confirmed");
    const { blockhash } = await connection.getLatestBlockhash();

    const memoText = `TailQuest|${seed}|R2:${pick}|${isCorrect ? "WIN" : "MISS"}`;
    const tx = new Transaction({
      feePayer: account,
      recentBlockhash: blockhash,
    }).add(
      new TransactionInstruction({
        keys: [{ pubkey: account, isSigner: true, isWritable: false }],
        programId: MEMO_PROGRAM_ID,
        data: Buffer.from(memoText, "utf-8"),
      })
    );

    const serialized = tx
      .serialize({ requireAllSignatures: false, verifySignatures: false })
      .toString("base64");

    const response: ActionPostResponse = {
      type: "transaction",
      transaction: serialized,
      message: isCorrect
        ? `Correct! ${r2.revealHeadline}. Play all 5 rounds at TailQuest!`
        : `Close! ${r2.revealHeadline}. Play all 5 rounds at TailQuest!`,
    };

    return NextResponse.json(response, { headers: ACTIONS_CORS_HEADERS });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to build Blink transaction";
    return NextResponse.json(
      { error: message },
      { status: 400, headers: ACTIONS_CORS_HEADERS }
    );
  }
}
