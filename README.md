# TailQuest — Daily Solana Long-Tail Market Game & Wallet Companion

**TailQuest** is a 60-second daily market intelligence game powered by **CoinGecko API** and **Solana**, with a plain-English **Token X-Ray**, **Wallet IQ Companion**, **Global Leaderboard**, **1v1 Friend Duels**, **XP Rewards Shop**, **1-click Jupiter swaps**, **Anchor Rust on-chain score PDAs**, and **playable Solana Blinks**.

Built for **Long Tail: A CoinGecko API Hackathon on Solana (Consumer Apps Track)**.

## Features
1. **Animated Welcome & Guided Navigation:** Zero-jargon onboarding with optional player tag and 3 clickable steps.
2. **Play (Solo Daily, Unlimited Practice & 1v1 Friend Duels):**
   - **3 Difficulty Levels:** **Beginner** (hints on, 3 choices, no timer), **Intermediate** (optional hints), and **Advanced** (20-second timer, tighter matchups, 4-coin basket).
   - **Shuffled 5-Round Challenge:** *Spot the Survivor (Rug or Real)*, *Long-Tail Showdown (RWAs vs. Solana)*, *Sector Sprint*, *Chart Detective*, and *Beat SOL Basket* — with 1-line Beginner Takeaways after every round.
   - **XP Rewards Shop:** Spend earned XP on **50/50 Lifelines** (usable live in-game), **Streak Freeze Shields**, and **Leaderboard Flair Badges**.
3. **Global Leaderboard & 1-Click Challenges:** Browse ranked players, filter by difficulty, and click **Challenge** on any player to play a 1v1 Duel against their exact 5-question seed & score.
4. **Plain-English Token X-Ray + 1-Click Safe Swap:** Paste any Solana token address (or pick presets) for a **Safe / Caution / High Risk** verdict across 4 simple cards + raw CoinGecko data toggle + safety-gated Jupiter swap.
5. **Wallet IQ Companion:** Connect Phantom/Solflare — or click **Try Sample Wallet** — to grade your holdings' liquidity safety (`A+` to `D`).

## How CoinGecko API Is Used
All CoinGecko requests run server-side through Next.js Route Handlers with TTL caching and `x-cg-pro-api-key`:
- `/onchain/networks/solana/trending_pools` & `/new_pools` — Live Solana pool pairs & survival clues.
- `/onchain/networks/solana/tokens/{address}/info` & `/pools` — Security flags, top-10 holder concentration, liquidity, pool age, and 24h buys/sells.
- `/onchain/networks/solana/pools/{pool}/ohlcv/day` — Historical pool price trends.
- `/onchain/simple/networks/solana/token_price/{addresses}` — Batch pricing for Wallet IQ grading.
- `/coins/markets` & `/coins/categories` — 7-day RWA/Solana comparisons, sparklines, and sector rotation.

*Market & onchain data by CoinGecko API.*

## How Solana Is Used
- **Anchor Rust Program (`anchor/programs/tailquest_scores/src/lib.rs`):** Deployed live on Solana Devnet — Program ID `9nrVKktWRYpJyPxJhRBg86CxthJ7Xim3RXzLxeEnJh3V` ([Deploy Tx on Solscan](https://solscan.io/tx/5MrTFXLmhU2WU7KuYFXzwA3cCqKqHF8iTyTCSfMomW7EXBFbDZPKG8fUCREbLBbY884zqst22y1crGyPtwG95k6?cluster=devnet)) — stores verifiable on-chain `PlayerProfile` PDAs (`best_score`, `total_points`, `games_played`, and Solana `Clock`-verified daily `streak`) and feeds directly into the Global Leaderboard.
- **Solana Wallet Adapter** (Phantom & Solflare) + `@solana/web3.js` RPC balance scanning.
- **Jupiter Swap API** for 1-click safety-gated swaps (`SOL → Token`).
- **Solana Actions / Blinks** (`/actions.json` + `/api/actions/play`) for playable daily challenges on X and `dial.to`.

## Local Setup

```bash
git clone https://github.com/Vasakee/tailquest.git
cd tailquest
pnpm install
cp .env.example .env.local
```

Add your CoinGecko Analyst API key to `.env.local`:

```env
COINGECKO_API_KEY=your_key_here
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
NEXT_PUBLIC_SOLANA_DEVNET_RPC_URL=https://api.devnet.solana.com
NEXT_PUBLIC_TAILQUEST_PROGRAM_ID=9nrVKktWRYpJyPxJhRBg86CxthJ7Xim3RXzLxeEnJh3V
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Run the dev server:

```bash
pnpm dev
```

### Build & Deploy the Anchor Rust Program (Optional)
```bash
cd anchor
anchor build
anchor deploy --provider.cluster devnet
```
