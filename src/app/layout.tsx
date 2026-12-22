import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WarEra | التحقق من اللاعب",
  description: "التحقق من حساب اللاعب في لعبة WarEra.",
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
