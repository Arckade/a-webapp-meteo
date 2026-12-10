"use client";

import { useState } from "react";

import {
  triggerDebugError,
  type DebugActionResult,
} from "@/app/actions/debug";

export default function DebugButtons({
  apiDebugEnabled,
  clientDebugEnabled,
}: {
  apiDebugEnabled: boolean;
  clientDebugEnabled: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<DebugActionResult | null>(null);
  const [explode, setExplode] = useState(false);

  if (explode) {
    throw new Error("errore client volontario da /stack");
  }

  async function handleApiError() {
    setPending(true);
    setResult(null);
    try {
      setResult(await triggerDebugError());
    } finally {
      setPending(false);
    }
  }

  if (!apiDebugEnabled && !clientDebugEnabled) {
    return null;
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {apiDebugEnabled ? (
          <button
            type="button"
            onClick={handleApiError}
            disabled={pending}
            className="rounded-md border border-rose-300 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/50"
          >
            {pending ? "Genero…" : "Genera errore API"}
          </button>
        ) : null}
        {clientDebugEnabled ? (
          <button
            type="button"
            onClick={() => setExplode(true)}
            className="rounded-md border border-rose-300 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/50"
          >
            Genera errore client
          </button>
        ) : null}
      </div>
      {result ? (
        <p className="text-xs text-rose-700 dark:text-rose-300">
          {result.message}
          {result.eventId ? ` — evento ${result.eventId}` : ""}
        </p>
      ) : null}
    </div>
  );
}
