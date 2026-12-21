import { randomInt } from "node:crypto";

const IPGEOLOCATION_ENDPOINT = "https://api.ipgeolocation.io/ipgeo";
const DEFAULT_TIMEOUT_MS = 8_000;
const ISO_COUNTRY_CODE_REGEX = /^[A-Z]{2}$/;
const SAFE_CODE_REGEX = /^[A-Z0-9-]{2,12}$/;

export type CountryResult = "IQ" | "OTHER";

export interface VerificationResponse {
  country: CountryResult | null;
  status: "verified" | "unavailable";
  code?: string;
}

/**
 * Generates a subtle server-side verification tag using the server-only
 * VERIFIED_IRAQ_CODE environment variable (never hardcoded in source or client JS).
 * - Clean verified Iraq sessions receive the configured VERIFIED_IRAQ_CODE.
 * - Outside Iraq or flagged sessions receive a random 2-digit ID guaranteed not to match it.
 */
export function generateResultCode(
  country: CountryResult,
  isClean = true,
  configuredCode?: string
): string {
  const rawSecret = (
    configuredCode ??
    process.env.VERIFIED_IRAQ_CODE ??
    ""
  ).trim();
  const validSecret = SAFE_CODE_REGEX.test(rawSecret) ? rawSecret : null;

  if (country === "IQ" && isClean && validSecret) {
    return validSecret;
  }

  let candidate: string;
  do {
    candidate = `ID-${randomInt(10, 100)}`;
  } while (validSecret !== null && candidate === validSecret);

  return candidate;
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
