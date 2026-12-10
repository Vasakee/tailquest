/**
 * Server-side CoinGecko Analyst/Pro API client with in-memory TTL caching.
 * Never import this file from Client Components — keep COINGECKO_API_KEY strictly on the server.
 */

const PRO_BASE = "https://pro-api.coingecko.com/api/v3";
const PUBLIC_BASE = "https://api.coingecko.com/api/v3";

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

export function hasAnalystKey(): boolean {
  const key = process.env.COINGECKO_API_KEY?.trim();
  return Boolean(key && key !== "your_coingecko_analyst_api_key_here");
}

export async function cgFetch<T>(
  path: string,
  ttlSeconds = 60
): Promise<{ data: T; source: "coingecko-analyst" | "coingecko-public" }> {
  const cacheKey = `${hasAnalystKey() ? "pro" : "pub"}:${path}`;
  const now = Date.now();
  const cached = memoryCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return {
      data: cached.data as T,
      source: hasAnalystKey() ? "coingecko-analyst" : "coingecko-public",
    };
  }

  const usePro = hasAnalystKey();
  const baseUrl = usePro ? PRO_BASE : PUBLIC_BASE;
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (usePro && process.env.COINGECKO_API_KEY) {
    headers["x-cg-pro-api-key"] = process.env.COINGECKO_API_KEY.trim();
  }

  const res = await fetch(`${baseUrl}${path}`, {
    headers,
    next: { revalidate: ttlSeconds },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`CoinGecko API ${res.status} on ${path}: ${body.slice(0, 180)}`);
  }

  const data = (await res.json()) as T;
  memoryCache.set(cacheKey, { data, expiresAt: now + ttlSeconds * 1000 });
  return {
    data,
    source: usePro ? "coingecko-analyst" : "coingecko-public",
  };
}

// ---------------------------------------------------------------------------
// Typed helpers for CoinGecko endpoints used across TailQuest
// ---------------------------------------------------------------------------

export interface CGPoolIncludedToken {
  id: string;
  type: string;
  attributes?: {
    address?: string;
    name?: string;
    symbol?: string;
    image_url?: string;
  };
}

export interface CGPoolItem {
  id: string;
  type: string;
  attributes: {
    name: string;
    address: string;
    base_token_price_usd?: string | null;
    reserve_in_usd?: string | null;
    pool_created_at?: string | null;
    volume_usd?: { h1?: string; h24?: string };
    price_change_percentage?: { h1?: string; h24?: string };
    transactions?: {
      h1?: { buys?: number; sells?: number };
      h24?: { buys?: number; sells?: number };
    };
  };
  relationships?: {
    base_token?: { data?: { id?: string } };
    quote_token?: { data?: { id?: string } };
    dex?: { data?: { id?: string } };
  };
}

export interface CGPoolsResponse {
  data: CGPoolItem[];
  included?: CGPoolIncludedToken[];
}

export interface CGTokenInfoResponse {
  data?: {
    id?: string;
    attributes?: {
      address?: string;
      name?: string;
      symbol?: string;
      image_url?: string;
      price_usd?: string | null;
      fdv_usd?: string | null;
      total_reserve_in_usd?: string | null;
      volume_usd?: { h24?: string };
      gt_score?: number | null;
      holders?: {
        count?: number;
        distribution_percentage?: {
          top_10?: string | number;
          "11_20"?: string | number;
          "21_40"?: string | number;
          rest?: string | number;
        };
      };
      mint_authority?: string | boolean | null;
      freeze_authority?: string | boolean | null;
    };
  };
}

export interface CGOhlcvResponse {
  data?: {
    attributes?: {
      ohlcv_list?: Array<[number, number, number, number, number, number]>;
    };
  };
}

export interface CGMarketCoin {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number;
  market_cap: number;
  total_volume: number;
  price_change_percentage_24h: number | null;
  price_change_percentage_7d_in_currency?: number | null;
  sparkline_in_7d?: { price: number[] };
}

export interface CGCategory {
  id: string;
  name: string;
  market_cap: number | null;
  market_cap_change_24h: number | null;
  volume_24h: number | null;
  top_3_coins?: string[];
}

export async function getTrendingSolanaPools() {
  return cgFetch<CGPoolsResponse>(
    "/onchain/networks/solana/trending_pools?include=base_token,quote_token",
    120
  );
}

export async function getNewSolanaPools() {
  return cgFetch<CGPoolsResponse>(
    "/onchain/networks/solana/new_pools?include=base_token,quote_token",
    120
  );
}

export async function getTokenInfo(mint: string) {
  return cgFetch<CGTokenInfoResponse>(
    `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/info`,
    300
  );
}

export async function getTokenPools(mint: string) {
  return cgFetch<CGPoolsResponse>(
    `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/pools?include=base_token,quote_token`,
    60
  );
}

export async function getPoolOhlcv(
  poolAddress: string,
  timeframe: "day" | "hour" = "day",
  limit = 14
) {
  return cgFetch<CGOhlcvResponse>(
    `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/${timeframe}?limit=${limit}`,
    300
  );
}

export async function getSolanaTokenPrices(mints: string[]) {
  if (mints.length === 0) {
    return {
      data: { data: { attributes: { token_prices: {}, h24_price_change_percentage: {} } } },
      source: hasAnalystKey() ? ("coingecko-analyst" as const) : ("coingecko-public" as const),
    };
  }
  const joined = mints.slice(0, 30).join(",");
  return cgFetch<{
    data?: {
      attributes?: {
        token_prices?: Record<string, string>;
        h24_price_change_percentage?: Record<string, string>;
      };
    };
  }>(
    `/onchain/simple/networks/solana/token_price/${encodeURIComponent(joined)}?include_24hr_price_change=true`,
    30
  );
}

export async function getFeaturedMarkets(ids: string[]) {
  return cgFetch<CGMarketCoin[]>(
    `/coins/markets?vs_currency=usd&ids=${encodeURIComponent(ids.join(","))}&sparkline=true&price_change_percentage=24h,7d`,
    120
  );
}

export async function getCategories() {
  return cgFetch<CGCategory[]>("/coins/categories?order=market_cap_desc", 300);
}

export interface CGWalletBalanceItem {
  network: string;
  address: string;
  token_type: "native" | "spl" | string;
  name: string;
  symbol: string;
  decimals: number;
  coingecko_coin_id: string | null;
  balance: string;
  price_usd: string | null;
  value_usd: string | null;
  h24_price_change_percentage: string | null;
  total_reserve_in_usd: string | null;
}

export interface CGWalletBalancesResponse {
  data?: {
    id: string;
    attributes?: {
      wallet_address: string;
      total_value_usd: string;
      total_holdings: number;
      balances: CGWalletBalanceItem[];
    };
  };
}

export interface CGWalletPnlResponse {
  data?: {
    id: string;
    attributes?: {
      wallet_address: string;
      total_realized_pnl_usd: number;
      total_unrealized_pnl_usd: number;
      total_tokens: number;
    };
  };
}

/** CoinGecko's new Solana Wallet Data API — balances + pool liquidity in 1 call */
export async function getSolanaWalletBalances(address: string) {
  return cgFetch<CGWalletBalancesResponse>(
    `/onchain/wallets/${encodeURIComponent(address)}/balances?networks=solana`,
    30
  );
}

/** CoinGecko's new Solana Wallet Data API — realized & unrealized PnL */
export async function getSolanaWalletPnl(address: string) {
  return cgFetch<CGWalletPnlResponse>(
    `/onchain/wallets/${encodeURIComponent(address)}/pnl?networks=solana`,
    60
  );
}
