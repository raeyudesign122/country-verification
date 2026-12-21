import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Country Verification",
  description: "Privacy-first country detection.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#060b16] text-slate-100 antialiased selection:bg-emerald-500/20 selection:text-emerald-200">
        {children}
      </body>
    </html>
  );
}
