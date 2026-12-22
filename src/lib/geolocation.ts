import { randomInt } from "node:crypto";

const IPGEOLOCATION_ENDPOINT = "https://api.ipgeolocation.io/ipgeo";
const DEFAULT_TIMEOUT_MS = 8_000;
const ISO_COUNTRY_CODE_REGEX = /^[A-Z]{2}$/;
const TWO_DIGIT_SUFFIX_REGEX = /(\d{2})$/;

export type CountryResult = "IQ" | "OTHER";

export interface VerificationResponse {
  country: CountryResult | null;
  status: "verified" | "unavailable";
  code?: string;
}

/**
 * Returns current Baghdad (UTC+3) month and day as a 4-digit MMDD string.
 */
function getBaghdadMmDd(now: Date = new Date()): string {
  // Baghdad is permanently UTC+3 (no daylight saving time)
  const baghdadMs = now.getTime() + 3 * 60 * 60 * 1000;
  const baghdad = new Date(baghdadMs);
  const mm = String(baghdad.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(baghdad.getUTCDate()).padStart(2, "0");
  return `${mm}${dd}`;
}

/**
 * Generates a natural-looking 11-digit server-side verification UID:
 *   [3 random digits][MMDD in Baghdad time][2 random digits][2-digit suffix]
 * - Clean verified Iraq sessions end with the 2-digit suffix from VERIFIED_IRAQ_CODE.
 * - Outside Iraq or flagged sessions end with a random 2-digit suffix guaranteed not to match it.
 * Kept strictly server-side so neither the secret suffix nor the format is exposed in client JS.
 */
export function generateResultCode(
  country: CountryResult,
  isClean = true,
  configuredCode?: string,
  now?: Date
): string {
  const rawSecret = (
    configuredCode ??
    process.env.VERIFIED_IRAQ_CODE ??
    ""
  ).trim();
  const suffixMatch = rawSecret.match(TWO_DIGIT_SUFFIX_REGEX);
  const secretSuffix = suffixMatch ? suffixMatch[1] : null;

  const prefix = String(randomInt(100, 1000)); // 3 digits (100-999)
  const mmdd = getBaghdadMmDd(now); // 4 digits (MMDD)
  const mid = String(randomInt(10, 100)); // 2 digits (10-99)

  let suffix: string;
  if (country === "IQ" && isClean && secretSuffix) {
    suffix = secretSuffix;
  } else {
    do {
      suffix = String(randomInt(0, 100)).padStart(2, "0");
    } while (secretSuffix !== null && suffix === secretSuffix);
  }

  return `${prefix}${mmdd}${mid}${suffix}`;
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
