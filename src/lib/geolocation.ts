import { randomInt } from "node:crypto";

const IPGEOLOCATION_ENDPOINT = "https://api.ipgeolocation.io/ipgeo";
const DEFAULT_TIMEOUT_MS = 8_000;
const ISO_COUNTRY_CODE_REGEX = /^[A-Z]{2}$/;

export type CountryResult = "IQ" | "OTHER";

export interface VerificationResponse {
  country: CountryResult | null;
  status: "verified" | "unavailable";
  code?: string;
}

/**
 * Generates a subtle server-side verification tag:
 * - "ID-69" ONLY for clean, verified Iraq connections (not proxy/VPN/spoofed)
 * - "ID-<random 10..99 excluding 69>" for outside Iraq OR silent-trapped suspicious sessions
 * Kept strictly server-side so it is never exposed in client JavaScript.
 */
export function generateResultCode(
  country: CountryResult,
  isClean = true
): string {
  if (country === "IQ" && isClean) {
    return "ID-69";
  }

  let num = randomInt(10, 100);
  while (num === 69) {
    num = randomInt(10, 100);
  }
  return `ID-${num}`;
}

/**
 * Queries IPGeolocation.io server-side, requesting only the 2-letter ISO country code.
 * Validates the upstream payload strictly and discards all temporary data immediately.
 * Never returns or logs IP addresses, API keys, or upstream payloads.
 */
export async function lookupCountryCode(
  visitorIp: string,
  options?: {
    apiKey?: string;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
  }
): Promise<CountryResult | null> {
  const apiKey = options?.apiKey ?? process.env.IPGEOLOCATION_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchFn = options?.fetchImpl ?? fetch;

  const url = new URL(IPGEOLOCATION_ENDPOINT);
  url.searchParams.set("apiKey", apiKey);
  url.searchParams.set("ip", visitorIp);
  // Data minimization: request only the 2-letter ISO country code from upstream.
  url.searchParams.set("fields", "country_code2");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(url.toString(), {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      return null;
    }

    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return null;
    }

    const rawCode = (data as Record<string, unknown>).country_code2;
    if (typeof rawCode !== "string") {
      return null;
    }

    const countryCode = rawCode.trim().toUpperCase();
    if (!ISO_COUNTRY_CODE_REGEX.test(countryCode)) {
      return null;
    }

    return countryCode === "IQ" ? "IQ" : "OTHER";
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
