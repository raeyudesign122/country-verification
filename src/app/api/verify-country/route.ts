import { NextResponse } from "next/server";
import { extractTrustedVisitorIp } from "@/lib/ip";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  generateResultCode,
  lookupCountryCode,
  type VerificationResponse,
} from "@/lib/geolocation";
import {
  checkIpSecurity,
  isSuspiciousIraqSession,
  parseClientHints,
} from "@/lib/risk";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
  Pragma: "no-cache",
} as const;

function jsonResponse(body: VerificationResponse, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: NO_STORE_HEADERS,
  });
}

export async function POST(request: Request): Promise<NextResponse> {
  // Strictly obtain visitor IP from trusted platform headers; ignore any client IP fields.
  const visitorIp = extractTrustedVisitorIp(request.headers);
  if (!visitorIp) {
    return jsonResponse({ country: null, status: "unavailable" }, 503);
  }

  // Ephemeral in-memory rate limit (uses salted HMAC; raw IP is never stored).
  const rateLimit = checkRateLimit(visitorIp);
  if (!rateLimit.allowed) {
    return jsonResponse({ country: null, status: "unavailable" }, 429);
  }

  // Run country lookup, IP security check, and ephemeral hint parsing in parallel.
  const [country, ipSecurity, clientHints] = await Promise.all([
    lookupCountryCode(visitorIp),
    checkIpSecurity(visitorIp),
    parseClientHints(request),
  ]);

  if (country === null) {
    return jsonResponse({ country: null, status: "unavailable" }, 503);
  }

  // Silent trap: if IP geolocates to Iraq but fails proxy/VPN/timezone/locale checks,
  // still show "IQ" so the spoofer stops probing, but issue a random non-69 ID.
  const isClean =
    country === "IQ" ? !isSuspiciousIraqSession(ipSecurity, clientHints) : false;

  return jsonResponse(
    {
      country,
      status: "verified",
      code: generateResultCode(country, isClean),
    },
    200
  );
}

export async function GET(): Promise<NextResponse> {
  return jsonResponse({ country: null, status: "unavailable" }, 405);
}
