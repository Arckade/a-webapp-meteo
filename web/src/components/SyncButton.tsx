"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { syncNow, type SyncActionResult } from "@/app/actions/sync";

export default function SyncButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<SyncActionResult | null>(null);

  async function handleClick() {
    setPending(true);
    setResult(null);
    try {
      const actionResult = await syncNow();
      setResult(actionResult);
      if (actionResult.ok) {
        router.refresh();
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={pending}
        className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
      >
        {pending ? "Sincronizzo…" : "Sincronizza ora"}
      </button>

      {result?.ok ? (
        <p className="text-sm text-emerald-700 dark:text-emerald-300">
          {result.rows} righe da {result.locations} città in{" "}
          {result.durationMs} ms.
        </p>
      ) : null}

      {result && !result.ok ? (
        <p className="text-sm text-rose-700 dark:text-rose-300">
          {result.message}
          {result.eventId ? ` (evento ${result.eventId})` : ""}
        </p>
      ) : null}
    </div>
  );
}
