import type { ReactNode } from "react";

import packageJson from "../../../package.json";
import DebugButtons from "@/components/DebugButtons";
import { getHealth, getStats } from "@/lib/api";

export const dynamic = "force-dynamic";

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
        {title}
      </h2>
      <div className="mt-3 space-y-1 text-sm text-slate-600 dark:text-slate-400">
        {children}
      </div>
    </section>
  );
}

export default async function StackPage() {
  const [healthResult, statsResult] = await Promise.allSettled([
    getHealth(),
    getStats(),
  ]);

  const health =
    healthResult.status === "fulfilled" ? healthResult.value : null;
  const stats = statsResult.status === "fulfilled" ? statsResult.value : null;
  const healthError =
    healthResult.status === "rejected" && healthResult.reason instanceof Error
      ? healthResult.reason.message
      : null;

  const sentryConfigured = Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN);
  const sentryOrg = process.env.SENTRY_ORG;
  const sentryProject = process.env.SENTRY_PROJECT;
  const sentryUrl =
    sentryOrg && sentryProject
      ? `https://sentry.io/organizations/${sentryOrg}/issues/?project=${sentryProject}`
      : "https://sentry.io";

  const nextVersion = packageJson.dependencies.next;
  const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "locale";
  const environment =
    process.env.ENVIRONMENT ?? process.env.NODE_ENV ?? "development";

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Stato dello stack
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Ogni card interroga un pezzo diverso dell&apos;architettura. Un guasto
          non blocca le altre.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card title="web · Next.js">
          <p>Versione app: {packageJson.version}</p>
          <p>Next.js: {nextVersion}</p>
          <p>Ambiente: {environment}</p>
          <p>Commit: {commit}</p>
        </Card>

        <Card title="api · FastAPI">
          {health ? (
            <>
              <p>Stato: {health.status}</p>
              <p>Versione: {health.version}</p>
              {stats ? <p>Latenza DB: {stats.db_latency_ms} ms</p> : null}
            </>
          ) : (
            <p className="text-amber-700 dark:text-amber-300">
              Non raggiungibile{healthError ? `: ${healthError}` : "."}
            </p>
          )}
        </Card>

        <Card title="db · Postgres / Supabase">
          {stats ? (
            <>
              <p>Città: {stats.counts.locations}</p>
              <p>Osservazioni: {stats.counts.observations}</p>
              <p>Sync registrate: {stats.counts.sync_runs}</p>
              <p>Latenza: {stats.db_latency_ms} ms</p>
            </>
          ) : (
            <p className="text-amber-700 dark:text-amber-300">
              Statistiche non disponibili.
            </p>
          )}
        </Card>

        <Card title="Sentry">
          <p>Configurato: {sentryConfigured ? "sì" : "no"}</p>
          <a
            href={sentryUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-block font-medium text-slate-900 underline dark:text-slate-100"
          >
            Apri il progetto Sentry
          </a>
        </Card>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Errori di prova
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Disponibili solo quando il backend espone il debug o in development.
          Servono a osservare la trace distribuita su Sentry.
        </p>
        <div className="mt-3">
          <DebugButtons
            apiDebugEnabled={stats?.debug_enabled ?? false}
            clientDebugEnabled={environment === "development"}
          />
        </div>
      </section>
    </div>
  );
}
