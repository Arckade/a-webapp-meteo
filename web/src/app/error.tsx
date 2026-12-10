"use client";

import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { useEffect, useState } from "react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [eventId, setEventId] = useState<string | null>(null);

  useEffect(() => {
    setEventId(Sentry.captureException(error));
  }, [error]);

  return (
    <div className="rounded-lg border border-rose-300 bg-rose-50 p-6 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-100">
      <h1 className="text-lg font-semibold">Qualcosa è andato storto.</h1>
      <p className="mt-2">
        L&apos;errore è stato registrato su Sentry
        {eventId ? ` con l'evento ${eventId}` : ""}.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
        >
          Riprova
        </button>
        <Link
          href="/stack"
          className="rounded-md border border-rose-300 px-4 py-2 text-sm font-medium text-rose-900 hover:bg-rose-100 dark:border-rose-800 dark:text-rose-100 dark:hover:bg-rose-950"
        >
          Stato dello stack
        </Link>
      </div>
    </div>
  );
}
