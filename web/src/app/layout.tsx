import type { Metadata } from "next";
import Link from "next/link";

import "./globals.css";

export const metadata: Metadata = {
  title: "Meteo Lab",
  description:
    "Webapp didattica: Next.js, FastAPI, Postgres su Supabase, Render, Vercel e Sentry.",
};

export const maxDuration = 60;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="it">
      <body className="min-h-screen bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
            <Link
              href="/"
              className="text-lg font-semibold tracking-tight text-slate-900"
            >
              Meteo Lab
            </Link>
            <nav className="flex gap-4 text-sm text-slate-600">
              <Link href="/" className="transition hover:text-slate-900">
                Dashboard
              </Link>
              <Link href="/stack" className="transition hover:text-slate-900">
                Stack
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
