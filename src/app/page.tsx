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

const CODE_PATTERN = /^\d{11}$/;
const REVEAL_DELAY_MS = 2_000;

function IraqFlag({ className = "h-14 w-21" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 900 600"
      role="img"
      aria-label="علم العراق"
      className={`${className} overflow-hidden rounded-lg border border-slate-200 shadow-sm`}
    >
      <rect width="900" height="200" y="0" fill="#CE1126" />
      <rect width="900" height="200" y="200" fill="#FFFFFF" />
      <rect width="900" height="200" y="400" fill="#000000" />
      <text
        x="450"
        y="328"
        textAnchor="middle"
        fill="#007A3D"
        fontSize="118"
        fontWeight="700"
        fontFamily="Tahoma, 'Segoe UI', Arial, sans-serif"
      >
        الله أكبر
      </text>
    </svg>
  );
}

function CountryFlag({
  countryCode,
  countryName,
}: {
  countryCode: string | null;
  countryName: string;
}) {
  const [imgError, setImgError] = useState(false);
  const code = countryCode?.trim().toUpperCase() ?? "";

  if (code === "IQ") {
    return <IraqFlag className="animate-flag-pop h-14 w-21" />;
  }

  if (/^[A-Z]{2}$/.test(code) && !imgError) {
    return (
      <img
        src={`https://flagcdn.com/w160/${code.toLowerCase()}.png`}
        alt={countryName}
        loading="eager"
        decoding="async"
        onError={() => setImgError(true)}
        className="animate-flag-pop h-14 w-21 rounded-lg border border-slate-200 object-cover shadow-sm"
      />
    );
  }

  return (
    <div className="animate-flag-pop flex h-14 w-21 items-center justify-center rounded-lg border border-slate-200 bg-white font-mono text-sm font-bold text-slate-600 shadow-xs">
      {code || "—"}
    </div>
  );
}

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
      ? "h-9 w-9 text-xs"
      : size === "lg"
        ? "h-20 w-20 text-xl"
        : "h-11 w-11 text-sm";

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
      loading="eager"
      decoding="async"
      onError={() => setImgError(true)}
      className={`${sizeClass} shrink-0 rounded-full border border-slate-200 bg-slate-50 object-cover`}
    />
  );
}

/**
 * Reveals Arabic text sequentially character-by-character while keeping
 * full connected Arabic ligature shaping intact via string slicing.
 */
function SequentialArabicText({ text }: { text: string }) {
  const chars = Array.from(text);
  const [count, setCount] = useState(0);

  useEffect(() => {
    setCount(0);
    let i = 0;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const startTimer = setTimeout(() => {
      intervalId = setInterval(() => {
        i += 1;
        setCount(i);
        if (i >= chars.length && intervalId !== null) {
          clearInterval(intervalId);
          intervalId = null;
        }
      }, 55);
    }, 320);

    return () => {
      clearTimeout(startTimer);
      if (intervalId !== null) {
        clearInterval(intervalId);
      }
    };
  }, [text, chars.length]);

  const displayed = chars.slice(0, count).join("");
  const done = count >= chars.length;

  return (
    <span className="inline-flex items-center text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
      <span>{displayed}</span>
      {!done && (
        <span
          aria-hidden="true"
          className="mr-0.5 inline-block h-4 w-0.5 animate-pulse bg-emerald-600"
        />
      )}
    </span>
  );
}

export default function HomePage() {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<WarEraPlayer[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState<WarEraPlayer | null>(null);
  const [isRevealingCard, setIsRevealingCard] = useState(false);
  const [verificationCode, setVerificationCode] = useState<string>("");
  const [isVerifying, setIsVerifying] = useState(true);
  const [hasSearched, setHasSearched] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Silent server-side verification check on mount (with 1 automatic retry)
  useEffect(() => {
    const controller = new AbortController();

    async function fetchVerificationTag(attempt: number): Promise<void> {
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

        if (response.ok) {
          const data: unknown = await response.json();
          if (data && typeof data === "object" && !Array.isArray(data)) {
            const code = (data as Record<string, unknown>).code;
            if (typeof code === "string" && CODE_PATTERN.test(code)) {
              setVerificationCode(code);
              setIsVerifying(false);
              return;
            }
          }
        }

        if (attempt === 0 && !controller.signal.aborted) {
          setTimeout(() => void fetchVerificationTag(1), 800);
          return;
        }
        setIsVerifying(false);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (attempt === 0 && !controller.signal.aborted) {
          setTimeout(() => void fetchVerificationTag(1), 800);
          return;
        }
        setIsVerifying(false);
      }
    }

    void fetchVerificationTag(0);
    return () => controller.abort();
  }, []);

  // Cleanup reveal timer on unmount
  useEffect(() => {
    return () => {
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    };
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
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, selectedPlayer]);

  // Close dropdown on outside click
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
    if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    setQuery(player.username);
    setShowDropdown(false);
    setSelectedPlayer(player);
    setIsRevealingCard(true);

    revealTimerRef.current = setTimeout(() => {
      setIsRevealingCard(false);
    }, REVEAL_DELAY_MS);
  }

  function handleClear() {
    if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    setQuery("");
    setSelectedPlayer(null);
    setIsRevealingCard(false);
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

  const citizenPhrase =
    selectedPlayer?.countryCode === "IQ"
      ? "أنت مواطن عراقي"
      : selectedPlayer
        ? `أنت مواطن في ${selectedPlayer.countryName}`
        : "";

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-white px-4 py-6">
      <div className="flex w-full max-w-md flex-col items-center">
        {/* Clean Compact Header */}
        <div className="mb-5 flex flex-col items-center text-center">
          <span className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-0.5 text-xs font-semibold text-slate-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
            <span>WarEra</span>
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            التحقق من حساب اللاعب
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            ابحث عن اسمك في WarEra لعرض بطاقة التحقق.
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
              className="pointer-events-none absolute right-3.5 h-5 w-5 text-slate-400"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>

            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (selectedPlayer) {
                  if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
                  setSelectedPlayer(null);
                  setIsRevealingCard(false);
                }
              }}
              onFocus={() => {
                if (suggestions.length > 0) setShowDropdown(true);
              }}
              onKeyDown={handleKeyDown}
              placeholder="ابحث عن اسم اللاعب في WarEra..."
              aria-label="ابحث عن اسم اللاعب في WarEra"
              autoComplete="off"
              className="w-full rounded-xl border border-slate-300 bg-white py-3.5 pr-11 pl-11 text-base text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-3 focus:ring-emerald-600/10"
            />

            {isSearching ? (
              <span
                aria-hidden="true"
                className="absolute left-3.5 h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-emerald-600"
              />
            ) : query.length > 0 ? (
              <button
                type="button"
                onClick={handleClear}
                aria-label="مسح البحث"
                className="absolute left-3 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                ×
              </button>
            ) : null}
          </div>

          {/* Recommended Players Dropdown */}
          {showDropdown && !selectedPlayer && query.trim().length >= 2 && (
            <div className="absolute right-0 left-0 z-20 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
              {suggestions.length > 0 ? (
                <div>
                  <div className="border-b border-slate-100 bg-slate-50/70 px-3.5 py-1.5 text-[11px] font-semibold text-slate-500">
                    اللاعبون المقترحون
                  </div>
                  <ul role="listbox" className="divide-y divide-slate-100">
                    {suggestions.map((player) => (
                      <li key={player.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectPlayer(player)}
                          className="flex w-full cursor-pointer items-center justify-between gap-2.5 px-3.5 py-2.5 text-right transition hover:bg-emerald-50/60"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <PlayerAvatar
                              key={player.avatarUrl ?? player.id}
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
                              className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-600"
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
                <div className="px-4 py-4 text-center text-xs text-slate-500">
                  لم يتم العثور على لاعب بهذا الاسم.
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* 2-Second Verification Spinner */}
        {selectedPlayer && isRevealingCard && (
          <section
            aria-label="جاري التحقق"
            className="animate-card-reveal mt-5 flex w-full flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-10 shadow-sm"
          >
            <span
              aria-hidden="true"
              className="h-7 w-7 animate-spin rounded-full border-2 border-emerald-100 border-t-emerald-600"
            />
            <p className="text-xs font-medium text-slate-500">
              جاري تحميل بطاقة اللاعب...
            </p>
          </section>
        )}

        {/* Selected Player Verification Card with Cinematic Stamp + Sequential Text */}
        {selectedPlayer && !isRevealingCard && (
          <section
            key={selectedPlayer.id}
            aria-label="بطاقة اللاعب"
            className="animate-card-reveal mt-5 w-full rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex flex-col items-center text-center">
              <PlayerAvatar
                key={selectedPlayer.avatarUrl ?? selectedPlayer.id}
                username={selectedPlayer.username}
                avatarUrl={selectedPlayer.avatarUrl}
                size="lg"
              />

              <h2
                dir="ltr"
                className="mt-3 text-xl font-bold tracking-tight text-slate-900"
              >
                {selectedPlayer.username}
              </h2>

              {/* Verified Player Pill + Subtle 11-Digit Verification UID */}
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-xs font-semibold text-emerald-800">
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

                {verificationCode ? (
                  <span
                    dir="ltr"
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-600"
                  >
                    {verificationCode}
                  </span>
                ) : isVerifying ? (
                  <span
                    aria-hidden="true"
                    className="h-5 w-20 animate-pulse rounded-full bg-slate-100"
                  />
                ) : null}
              </div>

              {/* Player Country Flag + Cinematic Stamp Box + Game Info */}
              <div className="mt-4 flex w-full flex-col items-center gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                <CountryFlag
                  key={selectedPlayer.countryCode ?? selectedPlayer.countryName}
                  countryCode={selectedPlayer.countryCode}
                  countryName={selectedPlayer.countryName}
                />

                {/* Cinematic Official Stamp + Sequential Arabic Text Box */}
                {selectedPlayer.countryCode === "IQ" ? (
                  <div className="flex w-full items-center justify-center gap-3 rounded-xl border border-emerald-200/80 bg-gradient-to-l from-emerald-50/90 via-white to-emerald-50/60 px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                    <span className="animate-stamp-slam inline-flex shrink-0 items-center justify-center rounded-lg border-2 border-emerald-700 bg-emerald-700/10 px-3 py-1 text-sm font-black tracking-wide text-emerald-800 shadow-[0_0_0_2px_rgba(255,255,255,0.85),0_0_0_3.5px_rgba(4,120,87,0.35)]">
                      مقبول
                    </span>
                    <SequentialArabicText
                      key={`${selectedPlayer.id}-${citizenPhrase}`}
                      text={citizenPhrase}
                    />
                  </div>
                ) : (
                  <div className="flex w-full items-center justify-center gap-3 rounded-xl border border-amber-200/90 bg-gradient-to-l from-amber-50/90 via-white to-amber-50/60 px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                    <span className="animate-stamp-slam inline-flex shrink-0 items-center justify-center rounded-lg border-2 border-amber-600 bg-amber-500/10 px-3 py-1 text-sm font-black tracking-wide text-amber-800 shadow-[0_0_0_2px_rgba(255,255,255,0.85),0_0_0_3.5px_rgba(217,119,6,0.35)]">
                      يجب التأكد
                    </span>
                    <SequentialArabicText
                      key={`${selectedPlayer.id}-${citizenPhrase}`}
                      text={citizenPhrase}
                    />
                  </div>
                )}

                <div className="grid w-full grid-cols-2 gap-2 border-t border-slate-200/70 pt-3">
                  <div className="flex flex-col items-center">
                    <span className="text-[11px] font-medium text-slate-400">
                      الدولة في اللعبة
                    </span>
                    <span className="mt-0.5 text-sm font-bold text-slate-800">
                      {selectedPlayer.countryName}
                    </span>
                  </div>

                  <div className="flex flex-col items-center border-r border-slate-200">
                    <span className="text-[11px] font-medium text-slate-400">
                      المستوى
                    </span>
                    <span dir="ltr" className="mt-0.5 text-sm font-bold text-slate-800">
                      {selectedPlayer.level !== null ? `Level ${selectedPlayer.level}` : "—"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
