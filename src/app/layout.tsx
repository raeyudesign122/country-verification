import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "التحقق من الدولة | Country Verification",
  description: "موقع بسيط للتحقق من الدولة مع احترام كامل للخصوصية وبدون جمع أي بيانات.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen bg-white text-slate-900 antialiased selection:bg-emerald-100 selection:text-emerald-900">
        {children}
      </body>
    </html>
  );
}
