import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetCountriesCache, searchWarEraPlayers } from "@/lib/warera";

describe("WarEra Player Search", () => {
  beforeEach(() => {
    resetCountriesCache();
  });

  afterEach(() => {
    resetCountriesCache();
  });

  it("returns empty array for queries shorter than 2 characters", async () => {
    let called = false;
    const fakeFetch: typeof fetch = async () => {
      called = true;
      return new Response("{}");
    };
    const res = await searchWarEraPlayers("a", { fetchImpl: fakeFetch });
    expect(res).toEqual([]);
    expect(called).toBe(false);
  });

  it("resolves matching players with username, sanitized avatarUrl, country, and level", async () => {
    const fakeFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("country.getAllCountries")) {
        return new Response(
          JSON.stringify({
            result: {
              data: [{ _id: "c_iq", name: "Iraq", code: "iq" }],
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes("search.searchAnything")) {
        return new Response(
          JSON.stringify({
            result: {
              data: { userIds: ["u1", "u2"] },
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes("u1")) {
        return new Response(
          JSON.stringify({
            result: {
              data: {
                _id: "u1",
                username: "BaghdadHero",
                country: "c_iq",
                avatarUrl: "https://media.warera.io/avatars/u1.jpg",
                leveling: { level: 12 },
              },
            },
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          result: {
            data: {
              _id: "u2",
              username: "ExternalAvatar",
              country: "c_unknown",
              avatarUrl: "https://evil.example.com/tracker.png",
              leveling: { level: 3 },
            },
          },
        }),
        { status: 200 }
      );
    };

    const players = await searchWarEraPlayers("ba", { fetchImpl: fakeFetch });
    expect(players).toEqual([
      {
        id: "u1",
        username: "BaghdadHero",
        avatarUrl: "https://media.warera.io/avatars/u1.jpg",
        countryName: "Iraq",
        countryCode: "IQ",
        level: 12,
      },
      {
        id: "u2",
        username: "ExternalAvatar",
        avatarUrl: null,
        countryName: "Unknown",
        countryCode: null,
        level: 3,
      },
    ]);
  });
});
