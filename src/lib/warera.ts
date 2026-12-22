const WARERA_GATEWAY_BASE = "https://gateway.warerastats.io/trpc";
const WARERA_FALLBACK_BASE = "https://api2.warera.io/trpc";
const WARERA_TIMEOUT_MS = 3_000;
const COUNTRIES_CACHE_TTL_MS = 30 * 60 * 1_000; // 30 minutes (static game countries only)
const MAX_SEARCH_RESULTS = 5;

export interface WarEraCountry {
  id: string;
  name: string;
  code: string;
}

export interface WarEraPlayer {
  id: string;
  username: string;
  avatarUrl: string | null;
  countryName: string;
  countryCode: string | null;
  level: number | null;
}

let cachedCountries: { map: Map<string, WarEraCountry>; expiresAt: number } | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getWarEraApiKey(): string | null {
  const key = process.env.WARERA_API_KEY?.trim() ?? "";
  return key.length > 0 ? key : null;
}

async function callWarEraProcedure(
  procedure: string,
  input?: unknown,
  fetchImpl: typeof fetch = fetch
): Promise<unknown | null> {
  const apiKey = getWarEraApiKey();
  const baseUrl = apiKey ? WARERA_GATEWAY_BASE : WARERA_FALLBACK_BASE;

  const tryBase = async (base: string, attachKey: boolean): Promise<unknown | null> => {
    const url = new URL(`${base}/${procedure}`);
    if (input !== undefined) {
      url.searchParams.set("input", JSON.stringify(input));
    }

    const headers: Record<string, string> = { Accept: "application/json" };
    if (attachKey && apiKey) {
      headers["x-api-key"] = apiKey;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), WARERA_TIMEOUT_MS);

    try {
      const response = await fetchImpl(url.toString(), {
        method: "GET",
        headers,
        cache: "no-store",
        signal: controller.signal,
      });

      if (!response.ok) {
        return null;
      }

      const json: unknown = await response.json();
      if (!isRecord(json)) return null;
      const result = json.result;
      if (!isRecord(result)) return null;
      return result.data ?? null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  const primary = await tryBase(baseUrl, Boolean(apiKey));
  if (primary !== null) return primary;

  // Fallback to keyless api2.warera.io if gateway fails
  if (baseUrl !== WARERA_FALLBACK_BASE) {
    return tryBase(WARERA_FALLBACK_BASE, false);
  }
  return null;
}

async function getCountriesMap(
  fetchImpl: typeof fetch = fetch
): Promise<Map<string, WarEraCountry>> {
  const now = Date.now();
  if (cachedCountries && cachedCountries.expiresAt > now) {
    return cachedCountries.map;
  }

  const data = await callWarEraProcedure("country.getAllCountries", undefined, fetchImpl);
  const map = new Map<string, WarEraCountry>();

  if (Array.isArray(data)) {
    for (const item of data) {
      if (!isRecord(item)) continue;
      const id = typeof item._id === "string" ? item._id : null;
      const name = typeof item.name === "string" ? item.name : null;
      const code = typeof item.code === "string" ? item.code.toUpperCase() : "";
      if (id && name) {
        map.set(id, { id, name, code });
      }
    }
  }

  if (map.size > 0) {
    cachedCountries = { map, expiresAt: now + COUNTRIES_CACHE_TTL_MS };
  }

  return map;
}

function sanitizeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.trim().length === 0) return null;
  try {
    const parsed = new URL(raw.trim());
    if (
      parsed.protocol === "https:" &&
      (parsed.hostname === "media.warera.io" || parsed.hostname.endsWith(".warera.io"))
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Searches WarEra players by text and resolves their username, avatar, and in-game country.
 * All WarEra API keys remain strictly server-side.
 */
export async function searchWarEraPlayers(
  query: string,
  options?: { fetchImpl?: typeof fetch; limit?: number }
): Promise<WarEraPlayer[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2 || trimmed.length > 50) {
    return [];
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  const limit = Math.min(options?.limit ?? MAX_SEARCH_RESULTS, MAX_SEARCH_RESULTS);

  const [searchData, countriesMap] = await Promise.all([
    callWarEraProcedure("search.searchAnything", { searchText: trimmed }, fetchImpl),
    getCountriesMap(fetchImpl),
  ]);

  if (!isRecord(searchData) || !Array.isArray(searchData.userIds)) {
    return [];
  }

  const userIds = searchData.userIds
    .filter((id): id is string => typeof id === "string" && id.length > 0)
    .slice(0, limit);

  if (userIds.length === 0) {
    return [];
  }

  const users = await Promise.all(
    userIds.map((userId) =>
      callWarEraProcedure("user.getUserLite", { userId }, fetchImpl)
    )
  );

  const players: WarEraPlayer[] = [];
  for (const rawUser of users) {
    if (!isRecord(rawUser)) continue;
    const id = typeof rawUser._id === "string" ? rawUser._id : null;
    const username = typeof rawUser.username === "string" ? rawUser.username.trim() : null;
    if (!id || !username) continue;

    const countryId = typeof rawUser.country === "string" ? rawUser.country : "";
    const country = countriesMap.get(countryId);
    const leveling = isRecord(rawUser.leveling) ? rawUser.leveling : null;
    const level =
      leveling && typeof leveling.level === "number" && Number.isFinite(leveling.level)
        ? leveling.level
        : null;

    players.push({
      id,
      username,
      avatarUrl: sanitizeAvatarUrl(rawUser.avatarUrl),
      countryName: country?.name ?? "Unknown",
      countryCode: country?.code || null,
      level,
    });
  }

  return players;
}

export function resetCountriesCache(): void {
  cachedCountries = null;
}
