import { NextRequest, NextResponse } from "next/server";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const clean = (code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
  const target = clean ? `/?d=${encodeURIComponent(clean)}` : "/";
  return NextResponse.redirect(new URL(target, req.url), 307);
}
