"use client";

import { useEffect, useRef, useState } from "react";

interface WarEraPlayer {
  id: string;
  username: string;
  avatarUrl: string | null;
  countryName: string;
  countryCode: string | null;
  level: number | null;
}

const CODE_PATTERN = /^[A-Z0-9-]{2,12}$/;

function PlayerAvatar({
  username,
  avatarUrl,
  size = "md",
}: {
  username: string;
  avatarUrl: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const [imgError, setImgError] = useState(false);
  const sizeClass =
    size === "sm"
      ? "h-10 w-10 text-sm"
      : size === "lg"
        ? "h-24 w-24 text-2xl"
        : "h-12 w-12 text-base";

  const initial = (username.trim()[0] ?? "?").toUpperCase();

  if (!avatarUrl || imgError) {
    return (
      <div
        className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 font-bold text-slate-600`}
      >
        {initial}
      </div>
    );
  }

  return (
    <img
      src={avatarUrl}
      alt={username}
      onError={() => setImgError(true)}
      className={`${sizeClass} shrink-0 rounded-full border border-slate-200 bg-slate-50 object-cover`}
    />
  );
}

export default function HomePage() {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<WarEraPlayer[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState<WarEraPlayer | null>(null);
  const [verificationCode, setVerificationCode] = useState<string>("");
  const [hasSearched, setHasSearched] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  // Silent server-side verification check on mount
  useEffect(() => {
    const controller = new AbortController();

    async function fetchVerificationTag() {
      try {
        const tz =
          typeof Intl !== "undefined"
            ? Intl.DateTimeFormat().resolvedOptions().timeZone
            : undefined;
        const tzOffset = new Date().getTimezoneOffset();
        const langs =
          typeof navigator !== "undefined" && Array.isArray(navigator.languages)
            ? Array.from(navigator.languages).slice(0, 6)
            : [];

        const response = await fetch("/api/verify-country", {
          method: "POST",
          cache: "no-store",
          credentials: "same-origin",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ tz, tzOffset, langs }),
          signal: controller.signal,
        });

        if (!response.ok) return;
        const data: unknown = await response.json();
        if (data && typeof data === "object" && !Array.isArray(data)) {
          const code = (data as Record<string, unknown>).code;
          if (typeof code === "string" && CODE_PATTERN.test(code)) {
            setVerificationCode(code);
          }
        }
      } catch {
        // Ignore transient errors
      }
    }

    void fetchVerificationTag();
    return () => controller.abort();
  }, []);

  // Debounced live player recommendation search
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setIsSearching(false);
      setHasSearched(false);
      return;
    }

    // If the input already matches the selected player exactly, don't re-open dropdown
    if (selectedPlayer && selectedPlayer.username.toLowerCase() === trimmed.toLowerCase()) {
      return;
    }

    const controller = new AbortController();
    setIsSearching(true);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/warera/search?q=${encodeURIComponent(trimmed)}`,
          {
            method: "GET",
            cache: "no-store",
            credentials: "same-origin",
            headers: { Accept: "application/json" },
            signal: controller.signal,
          }
        );

        if (!res.ok) {
          setSuggestions([]);
          setHasSearched(true);
          return;
        }

        const data: unknown = await res.json();
        if (
          data &&
          typeof data === "object" &&
          Array.isArray((data as Record<string, unknown>).players)
        ) {
          setSuggestions((data as { players: WarEraPlayer[] }).players);
          setShowDropdown(true);
        } else {
          setSuggestions([]);
        }
        setHasSearched(true);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setSuggestions([]);
        setHasSearched(true);
      } finally {
        setIsSearching(false);
      }
    }, 260);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, selectedPlayer]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  function handleSelectPlayer(player: WarEraPlayer) {
    setSelectedPlayer(player);
    setQuery(player.username);
    setShowDropdown(false);
  }

  function handleClear() {
    setQuery("");
    setSelectedPlayer(null);
    setSuggestions([]);
    setHasSearched(false);
    setShowDropdown(false);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && suggestions.length > 0) {
      e.preventDefault();
      handleSelectPlayer(suggestions[0]);
    } else if (e.key === "Escape") {
      setShowDropdown(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-white px-4 py-12">
      <div className="flex w-full max-w-lg flex-col items-center">
        {/* Header */}
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1 text-xs font-semibold tracking-wide text-slate-700">
            <span className="h-2 w-2 rounded-full bg-emerald-600" />
            <span>WarEra</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            التحقق من حساب اللاعب
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            ابحث عن اسمك داخل لعبة WarEra لعرض بطاقة التحقق الخاصة بك.
          </p>
        </div>

        {/* Big Search Bar with Live Recommended Player Filter */}
        <div ref={containerRef} className="relative w-full">
          <div className="relative flex items-center">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="pointer-events-none absolute right-4 h-5 w-5 text-slate-400"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>

            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (selectedPlayer) setSelectedPlayer(null);
              }}
              onFocus={() => {
                if (suggestions.length > 0) setShowDropdown(true);
              }}
              onKeyDown={handleKeyDown}
              placeholder="ابحث عن اسم اللاعب في WarEra..."
              aria-label="ابحث عن اسم اللاعب في WarEra"
              autoComplete="off"
              className="w-full rounded-2xl border border-slate-300 bg-white py-4 pr-12 pl-12 text-base text-slate-900 shadow-[0_8px_30px_-14px_rgba(15,23,42,0.12)] transition placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-4 focus:ring-emerald-600/10"
            />

            {isSearching ? (
              <span
                aria-hidden="true"
                className="absolute left-4 h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-emerald-600"
              />
            ) : query.length > 0 ? (
              <button
                type="button"
                onClick={handleClear}
                aria-label="مسح البحث"
                className="absolute left-3.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                ×
              </button>
            ) : null}
          </div>

          {/* Recommended Players Dropdown */}
          {showDropdown && !selectedPlayer && query.trim().length >= 2 && (
            <div className="absolute right-0 left-0 z-20 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_20px_50px_-15px_rgba(15,23,42,0.18)]">
              {suggestions.length > 0 ? (
                <div>
                  <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-[11px] font-semibold text-slate-500">
                    اللاعبون المقترحون
                  </div>
                  <ul role="listbox" className="divide-y divide-slate-100">
                    {suggestions.map((player) => (
                      <li key={player.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectPlayer(player)}
                          className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-right transition hover:bg-emerald-50/60"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <PlayerAvatar
                              username={player.username}
                              avatarUrl={player.avatarUrl}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p
                                dir="ltr"
                                className="truncate text-right text-sm font-semibold text-slate-900"
                              >
                                {player.username}
                              </p>
                              <p className="truncate text-xs text-slate-500">
                                {player.countryName}
                                {player.level !== null ? ` · Lvl ${player.level}` : ""}
                              </p>
                            </div>
                          </div>
                          {player.countryCode && (
                            <span
                              dir="ltr"
                              className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600"
                            >
                              {player.countryCode}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : hasSearched && !isSearching ? (
                <div className="px-4 py-5 text-center text-sm text-slate-500">
                  لم يتم العثور على لاعب بهذا الاسم.
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Selected Player Verification Card */}
        {selectedPlayer && (
          <section
            aria-label="بطاقة اللاعب"
            className="mt-7 w-full rounded-2xl border border-slate-200 bg-white p-7 shadow-[0_14px_44px_-18px_rgba(15,23,42,0.14)] sm:p-8"
          >
            <div className="flex flex-col items-center text-center">
              <PlayerAvatar
                username={selectedPlayer.username}
                avatarUrl={selectedPlayer.avatarUrl}
                size="lg"
              />

              <h2
                dir="ltr"
                className="mt-4 text-2xl font-bold tracking-tight text-slate-900"
              >
                {selectedPlayer.username}
              </h2>

              {/* Verified Player Pill + Subtle Server ID Tag */}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-3.5 w-3.5"
                    aria-hidden="true"
                  >
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                  <span>لاعب في WarEra</span>
                </span>

                {verificationCode && (
                  <span
                    dir="ltr"
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-medium text-slate-600"
                  >
                    {verificationCode}
                  </span>
                )}
              </div>

              {/* Player Game Info */}
              <div className="mt-6 grid w-full grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                <div className="flex flex-col items-center">
                  <span className="text-[11px] font-medium text-slate-400">
                    الدولة في اللعبة
                  </span>
                  <span className="mt-1 text-sm font-bold text-slate-800">
                    {selectedPlayer.countryName}
                  </span>
                </div>

                <div className="flex flex-col items-center border-r border-slate-200">
                  <span className="text-[11px] font-medium text-slate-400">
                    المستوى
                  </span>
                  <span dir="ltr" className="mt-1 text-sm font-bold text-slate-800">
                    {selectedPlayer.level !== null ? `Level ${selectedPlayer.level}` : "—"}
                  </span>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
