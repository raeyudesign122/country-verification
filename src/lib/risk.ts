const PROXYCHECK_BASE = "https://proxycheck.io/v2/";
const SECURITY_TIMEOUT_MS = 4_000;
const RISK_THRESHOLD = 40;

export interface IpSecuritySignals {
  isProxyOrVpn: boolean;
  isHosting: boolean;
  highRiskScore: boolean;
}

export interface ClientHints {
  tz?: string;
  tzOffset?: number;
  langs?: string[];
}

// Explicit non-Iraq regional timezones that share UTC+3 (or DST UTC+3) with Iraq
// but are never the default on devices located in Iraq.
const STRICT_NON_IRAQ_UTC3_ZONES = new Set([
  "africa/cairo",
  "asia/damascus",
  "asia/amman",
  "asia/beirut",
  "europe/istanbul",
  "asia/aden",
  "africa/khartoum",
  "africa/tripoli",
  "africa/nairobi",
  "europe/moscow",
  "europe/kiev",
  "europe/kyiv",
  "asia/jerusalem",
  "asia/gaza",
  "asia/hebron",
]);

// Gulf UTC+3 zones that some older Windows PCs in Iraq occasionally select by mistake.
// Scored mildly so they never trigger alone without another suspicious signal.
const MILD_GULF_UTC3_ZONES = new Set([
  "asia/riyadh",
  "asia/kuwait",
  "asia/qatar",
  "asia/bahrain",
]);

// Explicit non-Iraq regional locales commonly present on devices from neighboring countries.
// Note: ar-sa / ar-ae are excluded because Windows/Android in Iraq frequently default Arabic to ar-SA.
const NON_IRAQ_REGIONAL_LOCALES = new Set([
  "ar-eg",
  "ar-sy",
  "ar-jo",
  "ar-lb",
  "ar-ma",
  "ar-dz",
  "ar-tn",
  "ar-ly",
  "ar-sd",
  "ar-ye",
  "ar-ps",
  "tr-tr",
  "fa-ir",
]);

const CLEAN_SECURITY_SIGNALS: IpSecuritySignals = {
  isProxyOrVpn: false,
  isHosting: false,
  highRiskScore: false,
};

/**
 * Queries proxycheck.io server-side for live VPN, proxy, Tor, hosting, and risk signals.
 * Uses optional PROXYCHECK_API_KEY (1,000/day free) or works keyless (100/day).
 * Discards all other fields immediately and fails open if upstream is unavailable.
 */
export async function checkIpSecurity(
  visitorIp: string,
  options?: {
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
    apiKey?: string;
  }
): Promise<IpSecuritySignals> {
  const timeoutMs = options?.timeoutMs ?? SECURITY_TIMEOUT_MS;
  const fetchFn = options?.fetchImpl ?? fetch;
  const apiKey = options?.apiKey ?? process.env.PROXYCHECK_API_KEY?.trim();

  const url = new URL(`${PROXYCHECK_BASE}${encodeURIComponent(visitorIp)}`);
  url.searchParams.set("vpn", "1");
  url.searchParams.set("risk", "1");
  if (apiKey) {
    url.searchParams.set("key", apiKey);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      return CLEAN_SECURITY_SIGNALS;
    }

    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return CLEAN_SECURITY_SIGNALS;
    }

    const root = data as Record<string, unknown>;
    const ipEntry = root[visitorIp];
    if (!ipEntry || typeof ipEntry !== "object" || Array.isArray(ipEntry)) {
      return CLEAN_SECURITY_SIGNALS;
    }

    const record = ipEntry as Record<string, unknown>;
    const proxyFlag = typeof record.proxy === "string" ? record.proxy.toLowerCase() : "no";
    const typeVal = typeof record.type === "string" ? record.type.toLowerCase() : "";
    const riskVal = typeof record.risk === "number" && Number.isFinite(record.risk) ? record.risk : 0;

    return {
      isProxyOrVpn:
        proxyFlag === "yes" ||
        typeVal === "vpn" ||
        typeVal === "tor" ||
        typeVal.includes("proxy") ||
        typeVal.includes("socks"),
      isHosting: typeVal === "hosting" || typeVal === "compromised server",
      highRiskScore: riskVal >= 66,
    };
  } catch {
    return CLEAN_SECURITY_SIGNALS;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Safely parses ephemeral client environment hints from the POST body.
 * Never trusts or reads IP addresses or location fields.
 */
export async function parseClientHints(request: Request): Promise<ClientHints> {
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) {
      return {};
    }

    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return {};
    }

    const record = body as Record<string, unknown>;
    const hints: ClientHints = {};

    if (typeof record.tz === "string" && record.tz.length > 0 && record.tz.length <= 64) {
      hints.tz = record.tz.trim();
    }

    if (
      typeof record.tzOffset === "number" &&
      Number.isFinite(record.tzOffset) &&
      record.tzOffset >= -840 &&
      record.tzOffset <= 840
    ) {
      hints.tzOffset = record.tzOffset;
    }

    if (Array.isArray(record.langs)) {
      hints.langs = record.langs
        .filter((item): item is string => typeof item === "string" && item.length <= 20)
        .slice(0, 8)
        .map((lang) => lang.trim().toLowerCase());
    }

    return hints;
  } catch {
    return {};
  }
}

/**
 * Computes an ephemeral, silent risk score for a visitor whose IP geolocated to Iraq.
 * Returns true if the visitor shows strong signs of proxy/VPN usage or regional spoofing.
 */
export function isSuspiciousIraqSession(
  security: IpSecuritySignals,
  hints: ClientHints
): boolean {
  let score = 0;

  // 1. Server-side network threat signals (proxycheck.io)
  if (security.isProxyOrVpn) {
    score += 70;
  }
  if (security.isHosting) {
    score += 50;
  }
  if (security.highRiskScore) {
    score += 40;
  }

  // 2. Timezone consistency (Iraq is strictly Asia/Baghdad, UTC+3 = -180 min all year)
  if (typeof hints.tzOffset === "number" && hints.tzOffset !== -180) {
    score += 50;
  }

  if (typeof hints.tz === "string" && hints.tz.length > 0) {
    const normalizedTz = hints.tz.toLowerCase();
    if (normalizedTz !== "asia/baghdad") {
      if (STRICT_NON_IRAQ_UTC3_ZONES.has(normalizedTz)) {
        score += 45;
      } else if (MILD_GULF_UTC3_ZONES.has(normalizedTz)) {
        score += 20;
      } else if (hints.tzOffset === -180) {
        score += 30;
      }
    }
  }

  // 3. Explicit non-Iraq regional locale (secondary signal so Iraqi Windows/Android
  // devices with default Arabic packs are never false-positived alone)
  if (hints.langs && hints.langs.length > 0) {
    const hasIraqLocale = hints.langs.some(
      (l) => l === "ar-iq" || l === "ckb-iq" || l === "ku-iq"
    );
    if (!hasIraqLocale) {
      const hasNonIraqRegional = hints.langs.some((l) =>
        NON_IRAQ_REGIONAL_LOCALES.has(l)
      );
      if (hasNonIraqRegional) {
        score += 20;
      }
    }
  }

  return score >= RISK_THRESHOLD;
}
