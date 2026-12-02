import { NextRequest, NextResponse } from "next/server";

const JUP_QUOTE_API = "https://lite-api.jup.ag/swap/v1/quote";
const JUP_SWAP_API = "https://lite-api.jup.ag/swap/v1/swap";

export async function GET(req: NextRequest) {
  try {
    const inputMint = req.nextUrl.searchParams.get("inputMint");
    const outputMint = req.nextUrl.searchParams.get("outputMint");
    const amount = req.nextUrl.searchParams.get("amount");
    const slippageBps = req.nextUrl.searchParams.get("slippageBps") || "100";

    if (!inputMint || !outputMint || !amount) {
      return NextResponse.json(
        { error: "inputMint, outputMint, and amount are required" },
        { status: 400 }
      );
    }

    const url = `${JUP_QUOTE_API}?inputMint=${encodeURIComponent(inputMint)}&outputMint=${encodeURIComponent(outputMint)}&amount=${encodeURIComponent(amount)}&slippageBps=${encodeURIComponent(slippageBps)}`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return NextResponse.json(
        { error: `Jupiter quote failed (${res.status}): ${text.slice(0, 140)}` },
        { status: 502 }
      );
    }

    const quote = await res.json();
    return NextResponse.json(quote);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch swap quote";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { quoteResponse, userPublicKey } = body ?? {};
    if (!quoteResponse || !userPublicKey) {
      return NextResponse.json(
        { error: "quoteResponse and userPublicKey are required" },
        { status: 400 }
      );
    }

    const res = await fetch(JUP_SWAP_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        quoteResponse,
        userPublicKey,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return NextResponse.json(
        { error: `Jupiter swap build failed (${res.status}): ${text.slice(0, 140)}` },
        { status: 502 }
      );
    }

    const swapData = await res.json();
    return NextResponse.json(swapData);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to build swap transaction";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
