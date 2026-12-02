/**
 * Lightweight Anchor client for the `tailquest_scores` Rust program on Solana Devnet.
 * Builds `record_score` PDA transactions and decodes on-chain `PlayerProfile` accounts
 * directly with @solana/web3.js (zero heavy client bundle bloat).
 */

import {
  Connection,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
} from "@solana/web3.js";
import type { Difficulty } from "./challenge-engine";

export const TAILQUEST_PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_TAILQUEST_PROGRAM_ID ||
    "9nrVKktWRYpJyPxJhRBg86CxthJ7Xim3RXzLxeEnJh3V"
);

export const DEVNET_RPC_URL =
  process.env.NEXT_PUBLIC_SOLANA_DEVNET_RPC_URL ||
  "https://api.devnet.solana.com";

// Precomputed Anchor 8-byte discriminators:
// sha256("global:record_score")[0..8] and sha256("account:PlayerProfile")[0..8]
// Computed cleanly at runtime via Web Crypto / Node crypto if needed, or exact constants.
async function sha256First8(input: string): Promise<Uint8Array> {
  const encoded = new TextEncoder().encode(input);
  const hashBuf = await crypto.subtle.digest("SHA-256", encoded);
  return new Uint8Array(hashBuf).slice(0, 8);
}

export function difficultyToU8(diff: Difficulty): number {
  if (diff === "advanced") return 2;
  if (diff === "intermediate") return 1;
  return 0;
}

export function u8ToDifficulty(val: number): Difficulty {
  if (val === 2) return "advanced";
  if (val === 1) return "intermediate";
  return "beginner";
}

export function deriveProfilePda(authority: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("profile"), authority.toBuffer()],
    TAILQUEST_PROGRAM_ID
  );
}

/**
 * Builds the Anchor `record_score(nickname, score, difficulty)` instruction.
 */
export async function buildRecordScoreInstruction(params: {
  authority: PublicKey;
  nickname: string;
  score: number;
  difficulty: Difficulty;
}): Promise<TransactionInstruction> {
  const cleanName = (params.nickname.trim() || "AnonGecko").slice(0, 24);
  const nameBytes = new TextEncoder().encode(cleanName);
  const clampedScore = Math.max(0, Math.min(1000, Math.round(params.score)));
  const diffByte = difficultyToU8(params.difficulty);

  const disc = await sha256First8("global:record_score");
  const totalLen = 8 + 4 + nameBytes.length + 2 + 1;
  const buf = new Uint8Array(totalLen);
  const view = new DataView(buf.buffer);

  buf.set(disc, 0);
  view.setUint32(8, nameBytes.length, true);
  buf.set(nameBytes, 12);
  const afterName = 12 + nameBytes.length;
  view.setUint16(afterName, clampedScore, true);
  view.setUint8(afterName + 2, diffByte);

  const [profilePda] = deriveProfilePda(params.authority);

  return new TransactionInstruction({
    programId: TAILQUEST_PROGRAM_ID,
    keys: [
      { pubkey: profilePda, isSigner: false, isWritable: true },
      { pubkey: params.authority, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(buf),
  });
}

export interface OnChainPlayerProfile {
  pda: string;
  authority: string;
  nickname: string;
  bestScore: number;
  totalPoints: number;
  gamesPlayed: number;
  streak: number;
  lastDayEpoch: number;
  difficulty: Difficulty;
}

export function decodePlayerProfile(
  pda: PublicKey,
  data: Buffer
): OnChainPlayerProfile | null {
  try {
    if (data.length < 8 + 32 + 4 + 2 + 8 + 4 + 2 + 8 + 1 + 1) return null;
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    let offset = 8; // skip 8-byte Anchor discriminator

    const authority = new PublicKey(data.subarray(offset, offset + 32)).toBase58();
    offset += 32;

    const nameLen = view.getUint32(offset, true);
    offset += 4;
    if (nameLen > 64 || offset + nameLen + 26 > data.length) return null;
    const nickname = new TextDecoder().decode(
      data.subarray(offset, offset + nameLen)
    );
    offset += nameLen;

    const bestScore = view.getUint16(offset, true);
    offset += 2;
    const totalPoints = Number(view.getBigUint64(offset, true));
    offset += 8;
    const gamesPlayed = view.getUint32(offset, true);
    offset += 4;
    const streak = view.getUint16(offset, true);
    offset += 2;
    const lastDayEpoch = Number(view.getBigInt64(offset, true));
    offset += 8;
    const difficulty = u8ToDifficulty(view.getUint8(offset));

    return {
      pda: pda.toBase58(),
      authority,
      nickname,
      bestScore,
      totalPoints,
      gamesPlayed,
      streak,
      lastDayEpoch,
      difficulty,
    };
  } catch {
    return null;
  }
}

/**
 * Fetches all live on-chain `PlayerProfile` PDA accounts from Solana Devnet.
 */
export async function fetchOnChainProfiles(): Promise<OnChainPlayerProfile[]> {
  try {
    const connection = new Connection(DEVNET_RPC_URL, "confirmed");
    const accounts = await connection.getProgramAccounts(TAILQUEST_PROGRAM_ID);
    const profiles: OnChainPlayerProfile[] = [];
    for (const acc of accounts) {
      const decoded = decodePlayerProfile(acc.pubkey, acc.account.data);
      if (decoded && decoded.gamesPlayed > 0) {
        profiles.push(decoded);
      }
    }
    return profiles;
  } catch {
    return [];
  }
}
