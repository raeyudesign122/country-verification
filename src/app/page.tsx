"use client";

import { useState } from "react";

type VerificationState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "iraq" }
  | { kind: "outside" }
  | { kind: "unavailable" };

function parseVerificationPayload(payload: unknown): VerificationState {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { kind: "unavailable" };
  }

  const record = payload as Record<string, unknown>;
  if (record.status === "verified" && record.country === "IQ") {
    return { kind: "iraq" };
  }
  if (record.status === "verified" && record.country === "OTHER") {
    return { kind: "outside" };
  }

  return { kind: "unavailable" };
}

export default function HomePage() {
  const [state, setState] = useState<VerificationState>({ kind: "idle" });

  async function handleVerify() {
    if (state.kind === "loading") return;
    setState({ kind: "loading" });

    try {
      const response = await fetch("/api/verify-country", {
        method: "POST",
        cache: "no-store",
        credentials: "omit",
        headers: {
          Accept: "application/json",
        },
      });

      if (!response.ok) {
        setState({ kind: "unavailable" });
        return;
      }

      const data: unknown = await response.json();
      setState(parseVerificationPayload(data));
    } catch {
      setState({ kind: "unavailable" });
    }
  }

  const isLoading = state.kind === "loading";

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-12">
      {/* Subtle dark-navy atmospheric backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(16,185,129,0.09),transparent_55%),radial-gradient(circle_at_85%_90%,rgba(30,64,175,0.12),transparent_50%)]"
      />

      <div className="relative z-10 flex w-full max-w-md flex-col items-center">
        {/* Top security badge */}
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3.5 py-1.5 text-xs font-medium tracking-wide text-emerald-300">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span>No Storage · Country-Level Only</span>
        </div>

        {/* Centered verification card */}
        <section
          aria-label="Country Verification"
          className="w-full rounded-2xl border border-slate-800/90 bg-[#0b1324]/90 p-7 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.75)] backdrop-blur sm:p-8"
        >
          {/* Header */}
          <div className="flex flex-col items-center text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-6 w-6"
                aria-hidden="true"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-white">
              Country Verification
            </h1>
            <p className="mt-1.5 text-sm text-slate-400">
              Privacy-first country detection.
            </p>
          </div>

          {/* Status Panel */}
          <div
            role="status"
            aria-live="polite"
            className="mt-7 rounded-xl border border-slate-800/80 bg-[#070d1a]/80 p-5 text-center transition-colors"
          >
            {state.kind === "idle" && (
              <div className="flex flex-col items-center gap-2 py-2">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-500" />
                <p className="text-sm font-medium text-slate-300">
                  Ready to verify.
                </p>
              </div>
            )}

            {state.kind === "loading" && (
              <div className="flex flex-col items-center gap-3 py-2">
                <span
                  aria-hidden="true"
                  className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-400/25 border-t-emerald-400"
                />
                <p className="text-sm font-medium text-emerald-300">
                  Checking country...
                </p>
              </div>
            )}

            {state.kind === "iraq" && (
              <div className="flex flex-col items-center gap-2 py-1">
                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-5 w-5"
                    aria-hidden="true"
                  >
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                </div>
                <h2 className="text-base font-semibold text-emerald-300">
                  Iraq Detected
                </h2>
                <p className="text-sm text-slate-300">
                  Your connection is detected as originating from Iraq.
                </p>
              </div>
            )}

            {state.kind === "outside" && (
              <div className="flex flex-col items-center gap-2 py-1">
                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-amber-400/30 bg-amber-400/10 text-amber-300">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-5 w-5"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                </div>
                <h2 className="text-base font-semibold text-amber-200">
                  Outside Iraq
                </h2>
                <p className="text-sm text-slate-300">
                  Your connection is not detected as originating from Iraq.
                </p>
              </div>
            )}

            {state.kind === "unavailable" && (
              <div className="flex flex-col items-center gap-2 py-1">
                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-600/50 bg-slate-700/30 text-slate-300">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-5 w-5"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <path d="m15 9-6 6" />
                    <path d="m9 9 6 6" />
                  </svg>
                </div>
                <h2 className="text-base font-semibold text-slate-200">
                  Unable to Verify
                </h2>
                <p className="text-sm text-slate-400">
                  Please try again later.
                </p>
              </div>
            )}
          </div>

          {/* Primary Action Button */}
          <button
            type="button"
            onClick={handleVerify}
            disabled={isLoading}
            className="mt-6 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/70 focus:ring-offset-2 focus:ring-offset-[#0b1324] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoading ? "Checking country..." : "Verify My Country"}
          </button>
        </section>

        {/* Privacy Notice */}
        <footer className="mt-6 max-w-md px-2 text-center">
          <p className="text-xs leading-relaxed text-slate-400">
            Your country is checked temporarily. We do not intentionally store
            your IP address, location details, or verification history. Only the
            country-level result is returned.
          </p>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
            This check only estimates the country associated with your current
            network connection and does not verify nationality or citizenship.
          </p>
        </footer>
      </div>
    </main>
  );
}
