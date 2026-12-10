import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";

import ObservationsTable from "@/components/ObservationsTable";
import TemperatureChart from "@/components/TemperatureChart";
import {
  getLocations,
  getObservations,
  type Location,
  type Observation,
} from "@/lib/api";
import { formatNumber, isoDateInRome } from "@/lib/format";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

const loadLocations = cache(getLocations);

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { slug } = await params;
  let locations: Location[];
  try {
    locations = await loadLocations();
  } catch {
    return {};
  }
  const location = locations.find((item) => item.slug === slug);
  if (!location) {
    notFound();
  }
  return { title: `${location.name} · Meteo Lab` };
}

export default async function LocationPage({
  params,
}: {
  params: Params;
}) {
  const { slug } = await params;

  let locations: Location[];
  try {
    locations = await loadLocations();
  } catch {
    return (
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200">
        <p className="font-medium">Backend non raggiungibile o in avvio.</p>
        <p className="mt-1">
          Il primo risveglio di Render può richiedere 30–60 secondi.
        </p>
        <Link
          href={`/locations/${slug}`}
          className="mt-2 inline-block font-medium underline"
        >
          Riprova
        </Link>
      </div>
    );
  }

  const location = locations.find((item) => item.slug === slug);
  if (!location) {
    notFound();
  }

  const from = isoDateInRome(-1);
  const to = isoDateInRome(0);

  let items: Observation[] = [];
  let readError: string | null = null;
  try {
    const page = await getObservations({
      location: slug,
      from,
      to,
      limit: 500,
      order: "observed_at.desc",
    });
    items = page.items;
  } catch (error) {
    readError = error instanceof Error ? error.message : "errore di lettura";
  }

  const temperatures = items
    .map((item) => item.temperature_c)
    .filter((value): value is number => value != null);
  const min = temperatures.length ? Math.min(...temperatures) : null;
  const max = temperatures.length ? Math.max(...temperatures) : null;
  const average = temperatures.length
    ? temperatures.reduce((sum, value) => sum + value, 0) / temperatures.length
    : null;
  const precipitation = items.reduce(
    (sum, item) => sum + (item.precipitation_mm ?? 0),
    0,
  );

  return (
    <div className="space-y-6">
      <header>
        <Link
          href="/"
          className="text-sm font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
        >
          ← Torna alla dashboard
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {location.name}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {location.lat.toFixed(4)}, {location.lon.toFixed(4)} · ultime 48 ore
          disponibili
        </p>
      </header>

      {readError ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200">
          <p className="font-medium">Dati non disponibili.</p>
          <p className="mt-1">
            {readError}. Riprova tra qualche secondo se il backend era in pausa.
          </p>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard label="Temp. minima" value={`${formatNumber(min)} °C`} />
        <SummaryCard label="Temp. massima" value={`${formatNumber(max)} °C`} />
        <SummaryCard label="Temp. media" value={`${formatNumber(average)} °C`} />
        <SummaryCard
          label="Precipitazioni"
          value={`${formatNumber(precipitation)} mm`}
        />
      </div>

      {items.length > 0 ? (
        <TemperatureChart items={items} locationName={location.name} />
      ) : null}

      {items.length > 0 ? (
        <ObservationsTable items={items} />
      ) : (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
          Nessuna osservazione per questa città nel periodo selezionato.
        </div>
      )}
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100">
        {value}
      </p>
    </div>
  );
}
