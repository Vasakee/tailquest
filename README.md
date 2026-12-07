# TailQuest — 60-Second Solana & Long-Tail Market Game

> **Live App:** [https://tailquest-umber.vercel.app](https://tailquest-umber.vercel.app)  
> **Hackathon Track:** Consumer Apps — *Long Tail: A CoinGecko API Hackathon on Solana*  
> **On-Chain Anchor Program (Solana Devnet):** [`9nrVKktWRYpJyPxJhRBg86CxthJ7Xim3RXzLxeEnJh3V`](https://solscan.io/account/9nrVKktWRYpJyPxJhRBg86CxthJ7Xim3RXzLxeEnJh3V?cluster=devnet)  
> **Deploy Transaction:** [`5MrTFXL…G95k6`](https://solscan.io/tx/5MrTFXLmhU2WU7KuYFXzwA3cCqKqHF8iTyTCSfMomW7EXBFbDZPKG8fUCREbLBbY884zqst22y1crGyPtwG95k6?cluster=devnet)  
> **Market & On-Chain Data:** Powered by **CoinGecko Analyst API**

---

## Why TailQuest?

90% of crypto newcomers bounce off 10-tab trading terminals or lose money to illiquid long-tail traps. **TailQuest** turns live CoinGecko Solana market & on-chain pool data into a **60-second daily game** anyone can play with zero money risked:

- **Learn by playing:** 5 freshly shuffled live-market rounds every day (*Rug or Real*, *Higher or Lower*, *Sector Sprint*, *Chart Detective*, and *Beat SOL*).
- **Real-time 1v1 Friend Duels:** Short `/d/CODE` invite links, custom per-round timers (`Off | 15s | 20s | 30s`), an opponent **Accept / Decline** gate, a timer that stays paused until your friend accepts, and live host alerts.
- **Plain-English Token X-Ray & 1-Click Jupiter Swaps:** Translates raw CoinGecko pool liquidity, age, top-10 whale concentration, and 24h buy/sell pressure into 4 plain-English safety answers before swapping via Jupiter.
- **100% Real Per-User Wallet IQ:** Connect Phantom/Solflare or paste any public Solana address to grade real mainnet holdings using Helius RPC + live CoinGecko liquidity metrics (zero synthetic/sample data).
- **Verifiable On-Chain Trophies (Solana Devnet):** Players commit their scores to deterministic `PlayerProfile` PDAs via our deployed Rust Anchor program (`tailquest_scores`), earning the green **On-Chain Verified** badge on the 3D Crown Podium Leaderboard.

---

## Product Screenshots

### 1. 3D Mascot Bento Onboarding Hero
![TailQuest 3D Mascot Bento Hero](docs/screenshots/01-home-bento.png)

### 2. Live Gameplay & Short `/d/CODE` 1v1 Friend Duels
![TailQuest Live Gameplay & 1v1 Duel](docs/screenshots/02-play-duel.png)

### 3. Plain-English Token X-Ray & 1-Click Safe Jupiter Swap
![TailQuest Token X-Ray Scanner](docs/screenshots/03-xray-scanner.png)

### 4. 100% Real Per-User Wallet IQ Companion
![TailQuest Wallet IQ Companion](docs/screenshots/04-wallet-iq.png)

---

## Deep CoinGecko Analyst API Integration

TailQuest uses **7 distinct CoinGecko Pro / On-Chain endpoints** (server-side only via `src/lib/coingecko.ts`, never exposing `COINGECKO_API_KEY` to the browser):

| CoinGecko Endpoint | Used In | Purpose |
| --- | --- | --- |
| `/onchain/networks/solana/trending_pools` | Daily/Duel Engine (`Rug or Real`) | Live liquid Solana pools for real-time market trivia |
| `/onchain/networks/solana/new_pools` | Daily/Duel Engine (`Rug or Real`) | Freshly launched long-tail pools to teach liquidity & rug detection |
| `/onchain/networks/solana/tokens/{mint}/info` | Token X-Ray & Wallet IQ | Token metadata, holder concentration, and safety signals |
| `/onchain/networks/solana/tokens/{mint}/pools` | Token X-Ray & Wallet IQ | Deepest DEX pool liquidity, pool age, and 24h buy/sell order flow |
| `/onchain/networks/solana/pools/{pool}/ohlcv/day` | Token X-Ray | 7-day on-chain price sparklines |
| `/coins/markets` (with `sparkline=true`) | `Higher or Lower`, `Chart Detective`, `Beat SOL` | Live 24h/7d prices & sparklines across SOL, RWAs, and ecosystem tokens |
| `/coins/categories` | `Sector Sprint` | Real-time 24h crypto sector performance |

---

## Solana On-Chain Architecture

- **Anchor Program (`tailquest_scores`):** Deployed live on Solana Devnet at [`9nrVKktWRYpJyPxJhRBg86CxthJ7Xim3RXzLxeEnJh3V`](https://solscan.io/account/9nrVKktWRYpJyPxJhRBg86CxthJ7Xim3RXzLxeEnJh3V?cluster=devnet).
  - Deterministic PDA per wallet: `["player", authority_pubkey]`.
  - Records `nickname`, `best_score`, `total_points`, `games_played`, `streak`, and `difficulty`.
  - Read live by [`GET /api/leaderboard`](src/app/api/leaderboard/route.ts) to render green **On-Chain Verified** badges on the 3D Crown Podium.
- **Jupiter Swaps ([`/api/swap`](src/app/api/swap/route.ts)):** Builds real Solana swap transactions with Base58 mint/pubkey validation and `slippageBps` capped at `<= 500`.
- **Solana Actions / Blinks ([`/actions.json`](src/app/actions.json/route.ts) & [`/api/actions/play`](src/app/api/actions/play/route.ts)):** Playable Blink metadata for sharing directly on X / dial.to.

---

## Anti-Cheat, Security & Persistence

- **Anti-Refresh Progress & Wall-Clock Timer Lock:** Mid-game progress and round deadlines are persisted per seed (`tq_run_<seed>`) so refreshing mid-round or after seeing answers cannot reset progress or countdowns.
- **Strict Ranked Play & Anti-Spoofing:**
  - Practice runs (`practice-*` seeds) are blocked server-side from posting to the Global Leaderboard.
  - Off-chain `POST /api/leaderboard` never trusts client-supplied `verifiedOnChain` flags (true verified badges come exclusively from Devnet Anchor PDAs).
  - Server-side `(name, seed)` deduplication prevents posting the same run twice (HTTP `409`).
- **1v1 Duel Integrity:** Strict room state machine (`pending → accepted | declined`), host timer stays paused until the friend accepts, and `guestName` freezes on acceptance.
- **Zero-Dependency Upstash Redis / Vercel KV Support:** Both `/api/duel` and `/api/leaderboard` persist automatically to Upstash Redis / Vercel KV when configured, with seamless in-memory fallback locally.

---

## Local Development

```bash
git clone https://github.com/Vasakee/tailquest.git
cd tailquest
pnpm install
cp .env.example .env.local
# Add COINGECKO_API_KEY and Helius Solana RPC URLs to .env.local
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

---

*Market & onchain data by CoinGecko API.*
