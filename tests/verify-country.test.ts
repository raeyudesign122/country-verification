import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { POST, GET } from "@/app/api/verify-country/route";
import { lookupCountryCode } from "@/lib/geolocation";
import { extractTrustedVisitorIp, isPublicIp } from "@/lib/ip";
import { resetRateLimiter } from "@/lib/rate-limit";

const TEST_PUBLIC_IP_IRAQ = "37.236.1.10";
const TEST_PUBLIC_IP_OTHER = "8.8.8.8";
const ORIGINAL_ENV = { ...process.env };

function createPostRequest(headers: Record<string, string> = {}, body?: string): Request {
  return new Request("https://example.vercel.app/api/verify-country", {
    method: "POST",
    headers,
    body,
  });
}

function mockUpstream(options: {
  geoResponse: Response | (() => Response);
  securityResponse?: Response | (() => Response);
}) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    if (url.includes("proxycheck.io")) {
      if (options.securityResponse) {
        return typeof options.securityResponse === "function"
          ? options.securityResponse()
          : options.securityResponse.clone();
      }
      return new Response(
        JSON.stringify({
          status: "ok",
          [TEST_PUBLIC_IP_IRAQ]: { proxy: "no", type: "Residential", risk: 0 },
          [TEST_PUBLIC_IP_OTHER]: { proxy: "no", type: "Business", risk: 0 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    return typeof options.geoResponse === "function"
      ? options.geoResponse()
      : options.geoResponse.clone();
  });
}

describe("Privacy-First Country Verification API (/api/verify-country)", () => {
  beforeEach(() => {
    resetRateLimiter();
    process.env = {
      ...ORIGINAL_ENV,
      IPGEOLOCATION_API_KEY: "test-secret-api-key",
      VERIFIED_IRAQ_CODE: "ID-77",
      VERCEL: "1",
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...ORIGINAL_ENV };
  });

  it("1. Detects clean visitor in Iraq and returns minimal verified response with ID-77", async () => {
    const fetchSpy = mockUpstream({
      geoResponse: new Response(
        JSON.stringify({
          ip: TEST_PUBLIC_IP_IRAQ,
          country_code2: "IQ",
          country_name: "Iraq",
          city: "Baghdad",
          isp: "Example ISP",
          latitude: "33.3152",
          longitude: "44.3661",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      ),
    });

    const response = await POST(
      createPostRequest(
        {
          "x-vercel-forwarded-for": TEST_PUBLIC_IP_IRAQ,
          "Content-Type": "application/json",
        },
        JSON.stringify({
          tz: "Asia/Baghdad",
          tzOffset: -180,
          langs: ["ar-IQ", "en-US"],
        })
      )
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.country).toBe("IQ");
    expect(json.status).toBe("verified");
    expect(json.code).toMatch(/^\d{11}$/);
    expect(json.code.endsWith("77")).toBe(true);
    // Verify embedded Baghdad MMDD date at digits 4-7 (index 3..7)
    const baghdad = new Date(Date.now() + 3 * 60 * 60 * 1000);
    const expectedMmDd = `${String(baghdad.getUTCMonth() + 1).padStart(2, "0")}${String(baghdad.getUTCDate()).padStart(2, "0")}`;
    expect(json.code.slice(3, 7)).toBe(expectedMmDd);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(response.headers.get("Set-Cookie")).toBeNull();
    const geoCall = fetchSpy.mock.calls.find((c) =>
      String(c[0]).includes("api.ipgeolocation.io")
    );
    expect(String(geoCall?.[0])).toContain("fields=country_code2");
  });

  it("2. Detects visitor outside Iraq and returns OTHER with random non-matching code", async () => {
    mockUpstream({
      geoResponse: new Response(
        JSON.stringify({
          ip: TEST_PUBLIC_IP_OTHER,
          country_code2: "US",
          country_name: "United States",
          city: "Mountain View",
          state_prov: "California",
          isp: "Google LLC",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      ),
    });

    const response = await POST(
      createPostRequest({ "x-vercel-forwarded-for": TEST_PUBLIC_IP_OTHER })
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.country).toBe("OTHER");
    expect(json.status).toBe("verified");
    expect(json.code).toMatch(/^\d{11}$/);
    expect(json.code.endsWith("77")).toBe(false);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
  });

  it("3. Handles upstream API unavailability gracefully", async () => {
    mockUpstream({
      geoResponse: new Response(
        JSON.stringify({ message: "Service temporarily unavailable" }),
        { status: 503 }
      ),
    });

    const response = await POST(
      createPostRequest({ "x-vercel-forwarded-for": TEST_PUBLIC_IP_IRAQ })
    );
    const json = await response.json();

    expect(response.status).toBe(503);
    expect(json).toEqual({ country: null, status: "unavailable" });
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
  });

  it("4. Handles invalid or missing API key without leaking details", async () => {
    mockUpstream({
      geoResponse: new Response(
        JSON.stringify({ message: "Provided API key is not valid" }),
        { status: 401 }
      ),
    });

    const invalidKeyRes = await POST(
      createPostRequest({ "x-vercel-forwarded-for": TEST_PUBLIC_IP_IRAQ })
    );
    expect(invalidKeyRes.status).toBe(503);
    expect(await invalidKeyRes.json()).toEqual({ country: null, status: "unavailable" });

    delete process.env.IPGEOLOCATION_API_KEY;
    const missingKeyRes = await POST(
      createPostRequest({ "x-vercel-forwarded-for": TEST_PUBLIC_IP_OTHER })
    );
    expect(missingKeyRes.status).toBe(503);
    expect(await missingKeyRes.json()).toEqual({ country: null, status: "unavailable" });
  });

  it("5. Enforces request timeout when upstream API stalls", async () => {
    const slowFetch: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });

    const result = await lookupCountryCode(TEST_PUBLIC_IP_IRAQ, {
      apiKey: "test-key",
      timeoutMs: 30,
      fetchImpl: slowFetch,
    });

    expect(result).toBeNull();
  });

  it("6. Rejects missing visitor IP, untrusted x-forwarded-for outside Vercel, private IPs, and client-supplied IPs", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    // No headers at all
    const missingRes = await POST(createPostRequest());
    expect(missingRes.status).toBe(503);
    expect(await missingRes.json()).toEqual({ country: null, status: "unavailable" });

    // Untrusted x-forwarded-for outside Vercel + client JSON body attempting to inject an IP
    delete process.env.VERCEL;
    const spoofedRes = await POST(
      createPostRequest(
        { "x-forwarded-for": TEST_PUBLIC_IP_IRAQ, "Content-Type": "application/json" },
        JSON.stringify({ ip: TEST_PUBLIC_IP_IRAQ })
      )
    );
    expect(spoofedRes.status).toBe(503);
    expect(await spoofedRes.json()).toEqual({ country: null, status: "unavailable" });
    process.env.VERCEL = "1";

    // Loopback / private IP in platform header
    const privateRes = await POST(
      createPostRequest({ "x-vercel-forwarded-for": "127.0.0.1" })
    );
    expect(privateRes.status).toBe(503);
    expect(await privateRes.json()).toEqual({ country: null, status: "unavailable" });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(isPublicIp("10.0.0.1")).toBe(false);
    expect(isPublicIp("192.168.1.5")).toBe(false);
    expect(isPublicIp("::1")).toBe(false);
    delete process.env.VERCEL;
    expect(extractTrustedVisitorIp(new Headers({ "x-forwarded-for": "8.8.8.8" }))).toBeNull();
  });

  it("7. Rejects malformed upstream API responses", async () => {
    mockUpstream({
      geoResponse: new Response("<html>Bad Gateway</html>", { status: 200 }),
    });
    const nonJsonRes = await POST(
      createPostRequest({ "x-vercel-forwarded-for": TEST_PUBLIC_IP_IRAQ })
    );
    expect(nonJsonRes.status).toBe(503);
    expect(await nonJsonRes.json()).toEqual({ country: null, status: "unavailable" });

    vi.restoreAllMocks();
    mockUpstream({
      geoResponse: new Response(JSON.stringify({ country_code2: "IRAQ_INVALID" }), {
        status: 200,
      }),
    });
    const invalidCodeRes = await POST(
      createPostRequest({ "x-vercel-forwarded-for": TEST_PUBLIC_IP_OTHER })
    );
    expect(invalidCodeRes.status).toBe(503);
    expect(await invalidCodeRes.json()).toEqual({ country: null, status: "unavailable" });
  });

  it("8. Rate limits repeated requests without storing raw IPs", async () => {
    mockUpstream({
      geoResponse: () =>
        new Response(JSON.stringify({ country_code2: "IQ" }), { status: 200 }),
    });

    for (let i = 0; i < 10; i++) {
      const res = await POST(
        createPostRequest({ "x-vercel-forwarded-for": TEST_PUBLIC_IP_IRAQ })
      );
      expect(res.status).toBe(200);
    }

    const blocked = await POST(
      createPostRequest({ "x-vercel-forwarded-for": TEST_PUBLIC_IP_IRAQ })
    );
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ country: null, status: "unavailable" });
  });

  it("9. Never returns IP addresses, API keys, or detailed location fields to the client", async () => {
    mockUpstream({
      geoResponse: new Response(
        JSON.stringify({
          ip: TEST_PUBLIC_IP_IRAQ,
          country_code2: "IQ",
          country_name: "Iraq",
          city: "Basra",
          state_prov: "Basra",
          latitude: "30.5085",
          longitude: "47.7804",
          isp: "Private Telecom",
          organization: "Private Org",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      ),
    });

    const response = await POST(
      createPostRequest({ "x-vercel-forwarded-for": TEST_PUBLIC_IP_IRAQ })
    );
    const rawText = await response.text();
    const parsed = JSON.parse(rawText) as Record<string, unknown>;

    expect(Object.keys(parsed).sort()).toEqual(["code", "country", "status"]);
    expect(rawText).not.toContain(TEST_PUBLIC_IP_IRAQ);
    expect(rawText).not.toContain("Basra");
    expect(rawText).not.toContain("Telecom");
    expect(rawText).not.toContain("test-secret-api-key");

    const getRes = await GET();
    expect(getRes.status).toBe(405);
    expect(await getRes.json()).toEqual({ country: null, status: "unavailable" });
  });

  it("10. Contains no database, persistent storage, cookies, or tracking in application source", () => {
    const srcRoot = path.resolve(process.cwd(), "src");
    const files: string[] = [];

    function walk(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
          files.push(full);
        }
      }
    }
    walk(srcRoot);

    const forbiddenPatterns = [
      /\blocalStorage\b/,
      /\bsessionStorage\b/,
      /\bdocument\.cookie\b/,
      /\bSet-Cookie\b/i,
      /\bconsole\.(log|info|debug|warn|error)\b/,
      /\bNEXT_PUBLIC_IPGEOLOCATION/,
      /\bprisma\b|\bmongoose\b|\bsqlite\b|\bpg\b/i,
    ];

    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      for (const pattern of forbiddenPatterns) {
        expect(content, `Forbidden pattern ${pattern} found in ${file}`).not.toMatch(pattern);
      }
    }
  });

  it("11. Silent-traps Iraqi Proxy/VPN/Datacenter IPs with a non-matching code", async () => {
    mockUpstream({
      geoResponse: new Response(JSON.stringify({ country_code2: "IQ" }), { status: 200 }),
      securityResponse: new Response(
        JSON.stringify({
          status: "ok",
          [TEST_PUBLIC_IP_IRAQ]: {
            proxy: "yes",
            type: "VPN",
            risk: 100,
          },
        }),
        { status: 200 }
      ),
    });

    const response = await POST(
      createPostRequest(
        {
          "x-vercel-forwarded-for": TEST_PUBLIC_IP_IRAQ,
          "Content-Type": "application/json",
        },
        JSON.stringify({ tz: "Asia/Baghdad", tzOffset: -180, langs: ["ar-IQ"] })
      )
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.country).toBe("IQ");
    expect(json.status).toBe("verified");
    expect(json.code).toMatch(/^\d{11}$/);
    expect(json.code.endsWith("77")).toBe(false);
  });

  it("12. Silent-traps spoofers from Egypt and Syria using Iraqi IPs via timezone & locale", async () => {
    mockUpstream({
      geoResponse: () =>
        new Response(JSON.stringify({ country_code2: "IQ" }), { status: 200 }),
    });

    // Egypt spoofer (Africa/Cairo, UTC+2 winter, ar-EG)
    const egyptRes = await POST(
      createPostRequest(
        {
          "x-vercel-forwarded-for": TEST_PUBLIC_IP_IRAQ,
          "Content-Type": "application/json",
        },
        JSON.stringify({ tz: "Africa/Cairo", tzOffset: -120, langs: ["ar-EG", "en-US"] })
      )
    );
    const egyptJson = await egyptRes.json();
    expect(egyptJson.country).toBe("IQ");
    expect(egyptJson.code).toMatch(/^\d{11}$/);
    expect(egyptJson.code.endsWith("77")).toBe(false);

    // Syria spoofer (Asia/Damascus, UTC+3, ar-SY)
    const syriaRes = await POST(
      createPostRequest(
        {
          "x-vercel-forwarded-for": TEST_PUBLIC_IP_IRAQ,
          "Content-Type": "application/json",
        },
        JSON.stringify({ tz: "Asia/Damascus", tzOffset: -180, langs: ["ar-SY"] })
      )
    );
    const syriaJson = await syriaRes.json();
    expect(syriaJson.country).toBe("IQ");
    expect(syriaJson.code).toMatch(/^\d{11}$/);
    expect(syriaJson.code.endsWith("77")).toBe(false);
  });

  it("13. Does not false-positive real Iraqi users with Gulf UTC+3 Windows timezone or ipapi.is downtime", async () => {
    mockUpstream({
      geoResponse: new Response(JSON.stringify({ country_code2: "IQ" }), { status: 200 }),
      securityResponse: new Response("Rate limited", { status: 429 }),
    });

    const response = await POST(
      createPostRequest(
        {
          "x-vercel-forwarded-for": TEST_PUBLIC_IP_IRAQ,
          "Content-Type": "application/json",
        },
        JSON.stringify({ tz: "Asia/Riyadh", tzOffset: -180, langs: ["en-US", "ar"] })
      )
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.country).toBe("IQ");
    expect(json.status).toBe("verified");
    expect(json.code).toMatch(/^\d{11}$/);
    expect(json.code.endsWith("77")).toBe(true);
  });
});
