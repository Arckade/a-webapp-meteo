"use client";

import * as Sentry from "@sentry/nextjs";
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
    <div className="rounded-lg border border-rose-300 bg-rose-50 p-6 text-sm text-rose-900">
      <h1 className="text-lg font-semibold">Qualcosa è andato storto.</h1>
      <p className="mt-2">
        L&apos;errore è stato registrato su Sentry
        {eventId ? ` con l'evento ${eventId}` : ""}.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
      >
        Riprova
      </button>
    </div>
  );
}
