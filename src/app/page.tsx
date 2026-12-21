"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type VerificationState =
  | { kind: "loading" }
  | { kind: "iraq"; code: string }
  | { kind: "outside"; code: string }
  | { kind: "unavailable" };

const CODE_PATTERN = /^[A-Z0-9-]{2,12}$/;

function parseVerificationPayload(payload: unknown): VerificationState {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { kind: "unavailable" };
  }

  const record = payload as Record<string, unknown>;
  const code =
    typeof record.code === "string" && CODE_PATTERN.test(record.code)
      ? record.code
      : "";

  if (record.status === "verified" && record.country === "IQ") {
    return { kind: "iraq", code };
  }
  if (record.status === "verified" && record.country === "OTHER") {
    return { kind: "outside", code };
  }

  return { kind: "unavailable" };
}

function IraqFlag({ className = "h-11 w-16" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 900 600"
      role="img"
      aria-label="علم العراق"
      className={`${className} overflow-hidden rounded-md border border-slate-200 shadow-xs`}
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

export default function HomePage() {
  const [state, setState] = useState<VerificationState>({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();

    async function runVerification() {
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

        if (!response.ok) {
          setState({ kind: "unavailable" });
          return;
        }

        const data: unknown = await response.json();
        setState(parseVerificationPayload(data));
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setState({ kind: "unavailable" });
      }
    }

    void runVerification();

    return () => {
      controller.abort();
    };
  }, []);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-white px-4 py-12">
      <div className="flex w-full max-w-md flex-col items-center">
        {/* Minimal trust badge */}
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-medium text-emerald-800">
          <span className="h-2 w-2 rounded-full bg-emerald-600" />
          <span>خصوصية أولاً · بدون جمع بيانات</span>
        </div>

        {/* Centered clean white verification card */}
        <section
          aria-label="التحقق من الدولة"
          className="w-full rounded-2xl border border-slate-200 bg-white p-7 shadow-[0_12px_40px_-18px_rgba(15,23,42,0.12)] sm:p-8"
        >
          {/* Header with Iraq Flag */}
          <div className="flex flex-col items-center text-center">
            <IraqFlag className="mb-4 h-11 w-16" />

            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              التحقق من الدولة
            </h1>
            <p className="mt-1.5 text-sm text-slate-500">
              فحص فوري وبسيط للدولة مع احترام كامل للخصوصية.
            </p>
          </div>

          {/* Immediate Result / Status Panel */}
          <div
            role="status"
            aria-live="polite"
            className="mt-7 rounded-xl border border-slate-200/90 bg-slate-50/70 p-6 text-center"
          >
            {state.kind === "loading" && (
              <div className="flex flex-col items-center gap-3 py-3">
                <span
                  aria-hidden="true"
                  className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-200 border-t-emerald-600"
                />
                <p className="text-sm font-medium text-emerald-700">
                  جاري التحقق من الدولة...
                </p>
              </div>
            )}

            {state.kind === "iraq" && (
              <div className="flex flex-col items-center gap-2.5 py-1">
                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-emerald-200 bg-emerald-100 text-emerald-700">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-5 w-5"
                    aria-hidden="true"
                  >
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <h2 className="text-lg font-bold text-emerald-800">
                    العراق — تم التحقق
                  </h2>
                  {state.code && (
                    <span
                      dir="ltr"
                      className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-slate-500"
                    >
                      {state.code}
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-600">
                  يظهر أن اتصالك الحالي صادر من العراق.
                </p>
              </div>
            )}

            {state.kind === "outside" && (
              <div className="flex flex-col items-center gap-2.5 py-1">
                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-amber-200 bg-amber-50 text-amber-700">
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
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <h2 className="text-lg font-bold text-amber-800">
                    خارج العراق
                  </h2>
                  {state.code && (
                    <span
                      dir="ltr"
                      className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-slate-500"
                    >
                      {state.code}
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-600">
                  لا يظهر أن اتصالك الحالي صادر من العراق.
                </p>
              </div>
            )}

            {state.kind === "unavailable" && (
              <div className="flex flex-col items-center gap-2.5 py-1">
                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-300 bg-slate-100 text-slate-600">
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
                <h2 className="text-lg font-bold text-slate-800">
                  تعذّر التحقق
                </h2>
                <p className="text-sm text-slate-500">
                  يرجى المحاولة مرة أخرى لاحقاً.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Short Privacy Notice & Transparency Links */}
        <footer className="mt-6 max-w-md px-2 text-center">
          <p className="text-xs leading-relaxed text-slate-500">
            يتم التحقق من الدولة بشكل مؤقت فقط.
          </p>
          <div className="mt-2.5 flex items-center justify-center gap-3 text-[11px] text-slate-400">
            <Link
              href="/privacy"
              className="transition hover:text-slate-700 hover:underline underline-offset-4"
            >
              سياسة الخصوصية
            </Link>
            <span aria-hidden="true">·</span>
            <a
              href="https://github.com/raeyudesign122/country-verification"
              target="_blank"
              rel="noopener noreferrer"
              className="transition hover:text-slate-700 hover:underline underline-offset-4"
            >
              الكود المفتوح
            </a>
          </div>
        </footer>
      </div>
    </main>
  );
}
