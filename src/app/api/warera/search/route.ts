import { NextResponse } from "next/server";
import { extractTrustedVisitorIp } from "@/lib/ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { searchWarEraPlayers } from "@/lib/warera";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
  Pragma: "no-cache",
} as const;

export async function GET(request: Request): Promise<NextResponse> {
  const visitorIp = extractTrustedVisitorIp(request.headers);
  const rateKey = visitorIp ? `search:${visitorIp}` : "search:fallback";
  const rateLimit = checkRateLimit(rateKey, { maxRequests: 30, windowMs: 60_000 });
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { players: [] },
      { status: 429, headers: NO_STORE_HEADERS }
    );
  }

  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") ?? "").trim();

  if (query.length < 2 || query.length > 50) {
    return NextResponse.json({ players: [] }, { status: 200, headers: NO_STORE_HEADERS });
  }

  const players = await searchWarEraPlayers(query);
  return NextResponse.json({ players }, { status: 200, headers: NO_STORE_HEADERS });
}
