# TailQuest — Daily Solana Long-Tail Market Game & Wallet Companion

> **Long Tail: A CoinGecko API Hackathon on Solana (Consumer Apps Track)**  
> Learn crypto markets in **60 seconds a day** — zero jargon, zero money risked, powered by live **CoinGecko API** data and **Solana**.

---

## Overview

Most everyday users bounce off crypto because ten-tab analytics terminals are overwhelming, and long-tail Solana tokens carry hidden liquidity and security risks.

**TailQuest** turns live market intelligence into an addictive, Duolingo-inspired daily game with real Solana wallet utilities woven seamlessly underneath:
- **Play (No wallet required):** Answer **5 shuffled rounds** generated from real CoinGecko market, category, RWA, and Solana onchain pool data across **Beginner**, **Intermediate**, and timed **Advanced** levels — **Solo** or in **1v1 Friend Duels**.
- **Inspect (Token X-Ray):** Tap any token from the game (or paste any Solana mint address) for a plain-English **Safe / Caution / High Risk** verdict across 4 human-readable cards + raw CoinGecko data toggle + safety-gated **Jupiter swap**.
- **Grade (Wallet IQ Companion):** Connect Phantom/Solflare — or click **Try Sample Wallet** — to grade your portfolio's liquidity safety (`A+` to `D`) in one glance.
- **Compete & Earn (Real Leaderboard + Rewards Shop):** Only real players and Solana-verified on-chain scores appear on the board. Spend earned XP on **50/50 Lifelines**, **Streak Freeze Shields**, and **Leaderboard Flair Badges**, while top Solana-verified players qualify for **Season Trophies** and **weekly sponsored USDC skill pools** ($0 risked).

---

## Screenshots

| Animated Welcome & Guided Navigation | Live 5-Round Daily Challenge |
| :---: | :---: |
| ![TailQuest Home](docs/screenshots/01-home.png) | ![TailQuest Live Play](docs/screenshots/02-play.png) |

| XP Rewards Shop & Real-Time Alerts | Plain-English Token X-Ray & Jupiter Swap |
| :---: | :---: |
| ![TailQuest Rewards Shop](docs/screenshots/03-rewards.png) | ![TailQuest Token X-Ray](docs/screenshots/04-xray.png) |

---

## Core Features

### 1. The 5-Round Daily Market Game (`Play`)
Every challenge deterministically shuffles both round order and answer choices using live CoinGecko data:
1. **Spot the Survivor (Rug or Real):** Compare two live Solana DEX pools using plain-English clues (*Money in the pool*, *How long it's existed*, *24h Trading Activity*, *Buyers vs Sellers*).
2. **Long-Tail Showdown:** Compare real-world tokenized assets (such as PAX Gold & Ondo) against Solana ecosystem tokens over 7 days.
3. **Sector Sprint:** Identify which crypto category led the last 24 hours.
4. **Chart Detective:** Predict how an anonymized real 7-day price chart finished after the cutoff.
5. **Beat SOL Basket:** Build a pretend 3-coin (or 4-coin on Advanced) mini-portfolio and test if it beats holding 100% SOL.

- **3 Difficulty Levels:**
  - **Beginner:** Helpful hints always visible, 3-choice Sector Sprint, wider chart preview, no timer.
  - **Intermediate:** Optional *"Need a hint?"* toggle, 4-choice Sector Sprint, tighter chart cutoff.
  - **Advanced:** **20-second countdown timer** per round, no hints, tighter Solana-vs-Solana matchups, 4-coin basket.
- **Game Modes:** **Solo Daily** (same seed worldwide each day), **Unlimited Practice** (fresh shuffle every run), and **1v1 Friend Duels** (shareable invite link `?duel=...` where both players compete on the exact same 5 shuffled questions).
- **Beginner Takeaways:** Every round reveal includes a crisp 1-sentence lesson so newcomers build real market intuition.

### 2. XP Rewards Shop & Real-Time Notifications
- **In-Game Power-Ups:** Spend earned XP on **50/50 Lifelines** (usable live inside 3+ option rounds), **Streak Freeze Shields**, and equippable **Leaderboard Flair Badges** (`Rug Dodger`, `Speed Demon`, `Whale Spotter`).
- **Real-World Perks:** Top 10 weekly players with Solana-verified scores qualify for Season Trophy badges, weekly sponsored USDC skill pools ($0 entry fee), and fee-free swaps as they rank up.
- **Live Alert Center:** Instant toast notifications and a navbar notification bell (`🔔`) track level-ups, reward unlocks, 1v1 duel launches, and live leaderboard challengers.

### 3. Global Leaderboard (`Ranks`)
- **100% Real Players Only:** No seeded bots or fabricated entries — merges live on-chain Solana Devnet `PlayerProfile` PDAs with real player score submissions.
- **1-Click Challenge:** Click **Challenge** on any ranked player to immediately play a 1v1 Duel against their exact 5-question seed and score.

### 4. Plain-English Token X-Ray & 1-Click Safe Swap (`X-Ray`)
- Evaluates any Solana token across 4 plain-English cards (*Can I trade this easily?*, *How old is this market?*, *Creator & whale risk?*, *Buying vs. selling right now?*) into a clear **Safe / Caution / High Risk** verdict.
- Includes a **Show raw data** toggle for full transparency and a safety-gated **Jupiter Swap** widget (`SOL → Token`) that locks high-risk tokens by default.

### 5. Wallet IQ Companion (`Wallet`)
- Scans a connected Solana wallet (or 1-click **Sample Wallet**) via Solana RPC and CoinGecko batch pricing to compute a portfolio safety grade (`A+` to `D`) with click-through to Token X-Ray for every holding.

---

## How CoinGecko API Is Used

All CoinGecko API requests run **server-side** through Next.js Route Handlers (`src/lib/coingecko.ts`) using the `x-cg-pro-api-key` header and in-memory TTL caching so API keys are never exposed to the browser.

| Feature | CoinGecko Endpoint | Data Used | Cache TTL |
| :--- | :--- | :--- | :--- |
| **Round 1: Spot the Survivor** | `GET /onchain/networks/solana/trending_pools` & `/new_pools` | Live Solana pool liquidity, age, 24h volume, and 24h buys/sells | `120s` |
| **Token X-Ray Security & Holders** | `GET /onchain/networks/solana/tokens/{address}/info` | Token metadata, mint/freeze authorities, top-10 holder concentration | `300s` |
| **Token X-Ray Liquidity & Trades** | `GET /onchain/networks/solana/tokens/{address}/pools` | Top DEX pool reserves, pool creation date, 24h buy/sell pressure | `60s` |
| **Token X-Ray Price Trend** | `GET /onchain/networks/solana/pools/{pool}/ohlcv/day` | Daily OHLCV candles for sparkline rendering | `300s` |
| **Wallet IQ Batch Pricing** | `GET /onchain/simple/networks/solana/token_price/{addresses}` | Batch live USD prices and 24h changes for SPL wallet holdings | `30s` |
| **Showdowns, Charts & Baskets** | `GET /coins/markets?sparkline=true&price_change_percentage=24h,7d` | 7-day returns and sparklines for Solana ecosystem & tokenized RWA assets | `120s` |
| **Sector Sprint** | `GET /coins/categories` | 24h category market cap changes for sector rotation | `300s` |

*Market & onchain data is attributed to **CoinGecko API** across game reveals, Token X-Ray, Wallet IQ, and the global footer.*

---

## How Solana Is Used

1. **Custom Anchor Rust Program (`anchor/programs/tailquest_scores/src/lib.rs`):**
   - **Deployed Live on Solana Devnet**
   - **Program ID:** `9nrVKktWRYpJyPxJhRBg86CxthJ7Xim3RXzLxeEnJh3V`
   - **Deploy Transaction:** [View on Solscan Devnet](https://solscan.io/tx/5MrTFXLmhU2WU7KuYFXzwA3cCqKqHF8iTyTCSfMomW7EXBFbDZPKG8fUCREbLBbY884zqst22y1crGyPtwG95k6?cluster=devnet)
   - **Instruction:** `record_score(nickname, score, difficulty)` initializes or updates a player's `PlayerProfile` PDA (`seeds = [b"profile", authority]`), storing `best_score`, `total_points`, `games_played`, and a Solana `Clock`-verified daily `streak`, while emitting a `ScoreRecorded` event.
   - **Live Leaderboard Sync:** `/api/leaderboard` decodes all on-chain `PlayerProfile` PDAs via `getProgramAccounts` and displays them with verified on-chain badges.
2. **Solana Wallet Adapter & RPC:** Phantom and Solflare wallet connection (`@solana/wallet-adapter-react`) plus `@solana/web3.js` SPL token balance scanning.
3. **Jupiter Swap API (`/api/swap`):** Quotes and builds versioned swap transactions (`SOL → Token`) gated by the Token X-Ray safety engine.
4. **Solana Actions / Blinks (`/actions.json` & `/api/actions/play`):** CORS-enabled Solana Actions endpoints that unfurl today's daily showdown as a playable Blink on X and `dial.to`.

---

## Architecture

```mermaid
flowchart LR
    subgraph Client ["TailQuest Web & Mobile App"]
        Home["Welcome & Nav"]
        Play["5-Round Game + 1v1 Duels"]
        Ranks["Real Leaderboard"]
        XRay["Token X-Ray + Safe Swap"]
        Wallet["Wallet IQ Companion"]
    end

    subgraph Server ["Next.js API Routes (Server-Side)"]
        CG["CoinGecko Analyst Client + Cache"]
        CE["Shuffled Challenge Engine"]
        SE["Plain-English Safety Engine"]
        JUP["Jupiter Swap Builder"]
        BL["Solana Actions / Blinks"]
    end

    subgraph External ["External & On-Chain"]
        CGAPI["CoinGecko Analyst API"]
        SOL["Solana Devnet Anchor Program\n(9nrVKk...Jh3V)"]
        RPC["Solana Mainnet RPC (Helius)"]
        JUPAPI["Jupiter Aggregator"]
    end

    Play --> CE --> CG --> CGAPI
    XRay --> SE --> CG
    XRay --> JUP --> JUPAPI
    Wallet --> RPC
    Wallet --> SE
    Play --> SOL
    Ranks --> SOL
    BL --> CE
```

### Repository Structure
```text
tailquest/
├── anchor/
│   ├── Anchor.toml
│   └── programs/tailquest_scores/src/lib.rs   # Rust Anchor program (PlayerProfile PDA)
├── docs/screenshots/                          # 1080p app screenshots
├── public/icon.svg                            # App & Solana Blink icon
├── src/
│   ├── app/
│   │   ├── actions.json/route.ts              # Solana Actions manifest
│   │   └── api/
│   │       ├── actions/play/route.ts          # Playable Solana Blink endpoint
│   │       ├── challenge/route.ts             # Daily / Practice / Duel generator
│   │       ├── leaderboard/route.ts           # Real + on-chain PDA leaderboard
│   │       ├── swap/route.ts                  # Jupiter quote & swap builder
│   │       ├── wallet/grade/route.ts          # Solana wallet scanner & grader
│   │       └── xray/route.ts                  # Plain-English token safety check
│   ├── components/                            # PlayView, XRayView, WalletView, LeaderboardView, RewardsModal, WelcomeHero, NotificationCenter
│   └── lib/                                   # coingecko.ts, challenge-engine.ts, safety-engine.ts, solana-program.ts, game-fx.ts
├── .env.example
└── README.md
```

---

## Local Setup

### Prerequisites
- Node.js `20+` and `pnpm`
- A **CoinGecko Analyst / Pro API key** (or public fallback for basic testing)
- Optional: Solana RPC URL (e.g., free [Helius](https://dashboard.helius.dev) Mainnet & Devnet endpoints)

### 1. Clone & Install
```bash
git clone https://github.com/Vasakee/tailquest.git
cd tailquest
pnpm install
```

### 2. Configure Environment Variables
```bash
cp .env.example .env.local
```

Update `.env.local` (never commit `.env.local` to git):

| Variable | Description |
| :--- | :--- |
| `COINGECKO_API_KEY` | Your CoinGecko Analyst / Pro API key (server-side only) |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Solana Mainnet RPC URL (e.g., Helius Mainnet or `https://api.mainnet-beta.solana.com`) |
| `NEXT_PUBLIC_SOLANA_DEVNET_RPC_URL` | Solana Devnet RPC URL (for on-chain `PlayerProfile` PDAs) |
| `NEXT_PUBLIC_TAILQUEST_PROGRAM_ID` | `9nrVKktWRYpJyPxJhRBg86CxthJ7Xim3RXzLxeEnJh3V` |
| `NEXT_PUBLIC_APP_URL` | Public app URL (`http://localhost:3000` locally or your Vercel URL) |

### 3. Run Locally
```bash
pnpm dev
```
Open [http://localhost:3000](http://localhost:3000).

### 4. Production Build
```bash
pnpm build
pnpm start
```

### 5. Build & Deploy the Anchor Rust Program (Optional)
```bash
cd anchor
anchor build
anchor deploy --provider.cluster devnet
```

---

## Attribution & License
- Market and onchain data powered by **[CoinGecko API](https://www.coingecko.com/en/api)**.
- Built from December 1, 2026 onwards for **Long Tail: A CoinGecko API Hackathon on Solana**.
