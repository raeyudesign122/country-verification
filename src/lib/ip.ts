import { isIP } from "node:net";

/**
 * Normalizes a raw IP token by removing surrounding IPv6 brackets and optional port numbers.
 */
function normalizeIpCandidate(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  // Bracketed IPv6 with optional port: [2001:db8::1]:443
  if (trimmed.startsWith("[")) {
    const endBracket = trimmed.indexOf("]");
    if (endBracket > 1) {
      return trimmed.slice(1, endBracket);
    }
    return "";
  }

  // IPv4 with optional port: 1.2.3.4:12345 (exactly one colon)
  const firstColon = trimmed.indexOf(":");
  if (firstColon !== -1 && firstColon === trimmed.lastIndexOf(":")) {
    return trimmed.slice(0, firstColon);
  }

  return trimmed;
}

/**
 * Checks whether an IPv4 or IPv6 address is a globally routable public address.
 * Rejects loopback, private, link-local, carrier-grade NAT, and unspecified ranges.
 */
export function isPublicIp(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) {
    const parts = ip.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return false;
    }
    const [a, b] = parts;
    if (a === 0) return false; // 0.0.0.0/8
    if (a === 10) return false; // 10.0.0.0/8 (private)
    if (a === 100 && b >= 64 && b <= 127) return false; // 100.64.0.0/10 (CGNAT)
    if (a === 127) return false; // 127.0.0.0/8 (loopback)
    if (a === 169 && b === 254) return false; // 169.254.0.0/16 (link-local)
    if (a === 172 && b >= 16 && b <= 31) return false; // 172.16.0.0/12 (private)
    if (a === 192 && b === 168) return false; // 192.168.0.0/16 (private)
    if (a >= 224) return false; // multicast / reserved
    return true;
  }

  if (version === 6) {
    const normalized = ip.toLowerCase();
    if (normalized === "::" || normalized === "::1") return false;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return false; // ULA fc00::/7
    if (
      normalized.startsWith("fe8") ||
      normalized.startsWith("fe9") ||
      normalized.startsWith("fea") ||
      normalized.startsWith("feb")
    ) {
      return false; // link-local fe80::/10
    }
    if (normalized.startsWith("ff")) return false; // multicast
    if (normalized.startsWith("::ffff:")) {
      return isPublicIp(normalized.slice(7));
    }
    return true;
  }

  return false;
}

function firstPublicIpFromHeader(headerValue: string | null): string | null {
  if (!headerValue) return null;
  for (const part of headerValue.split(",")) {
    const candidate = normalizeIpCandidate(part);
    if (candidate && isPublicIp(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Extracts the visitor IP strictly from trusted Vercel platform headers.
 * Never reads IP addresses from query parameters or request bodies.
 * Never trusts raw x-forwarded-for outside Vercel's managed edge environment.
 */
export function extractTrustedVisitorIp(headers: Headers): string | null {
  // 1. Primary trusted Vercel edge header (stripped & overwritten by Vercel Edge).
  const vercelForwarded = firstPublicIpFromHeader(headers.get("x-vercel-forwarded-for"));
  if (vercelForwarded) {
    return vercelForwarded;
  }

  // 2. Fallback to Vercel-managed proxy headers only when running on Vercel.
  if (process.env.VERCEL === "1") {
    const realIp = firstPublicIpFromHeader(headers.get("x-real-ip"));
    if (realIp) {
      return realIp;
    }

    const forwarded = firstPublicIpFromHeader(headers.get("x-forwarded-for"));
    if (forwarded) {
      return forwarded;
    }
  }

  return null;
}
