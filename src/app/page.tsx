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

function IraqFlag({ className = "h-10 w-15" }: { className?: string }) {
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
              فحص بسيط وسريع للدولة مع احترام كامل للخصوصية.
            </p>
          </div>

          {/* Result / Status Panel */}
          <div
            role="status"
            aria-live="polite"
            className="mt-7 rounded-xl border border-slate-200/90 bg-slate-50/70 p-5 text-center"
          >
            {state.kind === "idle" && (
              <div className="flex flex-col items-center gap-2 py-2">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
                <p className="text-sm font-medium text-slate-600">
                  جاهز للتحقق.
                </p>
              </div>
            )}

            {state.kind === "loading" && (
              <div className="flex flex-col items-center gap-3 py-2">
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
              <div className="flex flex-col items-center gap-2 py-1">
                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-emerald-200 bg-emerald-100 text-emerald-700">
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
                <h2 className="text-base font-bold text-emerald-800">
                  العراق — تم التحقق
                </h2>
                <p className="text-sm text-slate-600">
                  يظهر أن اتصالك الحالي صادر من العراق.
                </p>
              </div>
            )}

            {state.kind === "outside" && (
              <div className="flex flex-col items-center gap-2 py-1">
                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-amber-200 bg-amber-50 text-amber-700">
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
                <h2 className="text-base font-bold text-amber-800">
                  خارج العراق
                </h2>
                <p className="text-sm text-slate-600">
                  لا يظهر أن اتصالك الحالي صادر من العراق.
                </p>
              </div>
            )}

            {state.kind === "unavailable" && (
              <div className="flex flex-col items-center gap-2 py-1">
                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 bg-slate-100 text-slate-600">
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
                <h2 className="text-base font-bold text-slate-800">
                  تعذّر التحقق
                </h2>
                <p className="text-sm text-slate-500">
                  يرجى المحاولة مرة أخرى لاحقاً.
                </p>
              </div>
            )}
          </div>

          {/* Primary Action Button */}
          <button
            type="button"
            onClick={handleVerify}
            disabled={isLoading}
            className="mt-6 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/50 focus:ring-offset-2 focus:ring-offset-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoading ? "جاري التحقق من الدولة..." : "تحقق من دولتي"}
          </button>

          {/* Transparent zero-collection indicators for visitors & security reviewers */}
          <div className="mt-6 grid grid-cols-2 gap-2 border-t border-slate-100 pt-5 text-center text-[11px] text-slate-500">
            <div className="rounded-lg bg-slate-50 px-2.5 py-2">
              لا قاعدة بيانات
            </div>
            <div className="rounded-lg bg-slate-50 px-2.5 py-2">
              لا ملفات تعريف ارتباط
            </div>
            <div className="rounded-lg bg-slate-50 px-2.5 py-2">
              لا تخزين لعنوان IP
            </div>
            <div className="rounded-lg bg-slate-50 px-2.5 py-2">
              بدون تتبع أو إعلانات
            </div>
          </div>
        </section>

        {/* Privacy Notice */}
        <footer className="mt-6 max-w-md px-2 text-center">
          <p className="text-xs leading-relaxed text-slate-500">
            يتم التحقق من الدولة بشكل مؤقت فقط. لا نقوم بتخزين عنوان IP أو
            تفاصيل الموقع أو سجل الزيارات، وتُعاد نتيجة الدولة فقط.
          </p>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
            هذا الفحص يقدّر الدولة المرتبطة بالاتصال الحالي فقط ولا يُعدّ
            إثباتاً للجنسية أو المواطنة.
          </p>
        </footer>
      </div>
    </main>
  );
}
