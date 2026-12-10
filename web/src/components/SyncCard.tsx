import type { RunSummary } from "@/lib/api";
import {
  formatDateTime,
  formatDuration,
  formatRunStatus,
} from "@/lib/format";

import SyncButton from "./SyncButton";

export default function SyncCard({ run }: { run: RunSummary | null }) {
  const stale =
    run?.status === "running" &&
    Date.now() - new Date(run.started_at).getTime() > 5 * 60_000;
  const status = run ? (stale ? "interrotta" : formatRunStatus(run.status)) : null;
  const tone = !run
    ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
    : stale || run.status === "error"
      ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
      : run.status === "ok"
        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
        : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300";

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Ultima sincronizzazione
        </h2>
        {status ? (
          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>
            {status}
          </span>
        ) : null}
      </div>

      {run ? (
        <dl className="mt-3 space-y-1 text-sm text-slate-600 dark:text-slate-400">
          <div className="flex justify-between gap-4">
            <dt>Avviata</dt>
            <dd className="text-slate-900 dark:text-slate-100">
              {formatDateTime(run.started_at)}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt>Righe scritte</dt>
            <dd className="text-slate-900 dark:text-slate-100">
              {run.rows_upserted ?? "—"}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt>Durata</dt>
            <dd className="text-slate-900 dark:text-slate-100">
              {run.finished_at
                ? formatDuration(
                    new Date(run.finished_at).getTime() -
                      new Date(run.started_at).getTime(),
                  )
                : "—"}
            </dd>
          </div>
          {run.error ? (
            <p className="pt-2 text-xs text-rose-700 dark:text-rose-300">
              {run.error}
            </p>
          ) : null}
        </dl>
      ) : (
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
          Nessuna sync registrata. I dati arrivano da Open-Meteo e vengono
          salvati in Postgres.
        </p>
      )}

      <div className="mt-4">
        <SyncButton />
      </div>

      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
        Il backend su Render può impiegare 30–60 secondi al primo risveglio.
      </p>
    </section>
  );
}
