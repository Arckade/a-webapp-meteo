import Link from "next/link";

import FiltersForm from "@/components/FiltersForm";
import ObservationsTable from "@/components/ObservationsTable";
import Pagination from "@/components/Pagination";
import StatusBadge from "@/components/StatusBadge";
import SyncCard from "@/components/SyncCard";
import TemperatureChart from "@/components/TemperatureChart";
import {
  ApiClientError,
  getLocations,
  getObservations,
  getSyncRuns,
  OBSERVATION_ORDERS,
  type ObservationOrder,
} from "@/lib/api";
import { isoDateInRome } from "@/lib/format";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function errorMessage(result: PromiseSettledResult<unknown>): string | null {
  return result.status === "rejected" && result.reason instanceof Error
    ? result.reason.message
    : null;
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;

  const location = first(params.location);
  const selectedSlug = location.includes(",") ? "" : location;
  const from = first(params.from) || isoDateInRome(-2);
  const to = first(params.to) || isoDateInRome(2);
  const minTemp = first(params.min_temp_c);
  const maxTemp = first(params.max_temp_c);
  const rawOrder = first(params.order);
  const order: ObservationOrder = OBSERVATION_ORDERS.some(
    (item) => item.value === rawOrder,
  )
    ? (rawOrder as ObservationOrder)
    : "observed_at.desc";

  const page = Math.max(1, Number.parseInt(first(params.page), 10) || 1);
  const limit = 50;
  const offset = (page - 1) * limit;

  const chartFrom = isoDateInRome(-1);
  const chartTo = isoDateInRome(0);

  const [locationsResult, observationsResult, runsResult, chartResult] =
    await Promise.allSettled([
      getLocations(),
      getObservations({
        location: location || undefined,
        from,
        to,
        min_temp_c: minTemp || undefined,
        max_temp_c: maxTemp || undefined,
        order,
        limit,
        offset,
      }),
      getSyncRuns(1),
      selectedSlug
        ? getObservations({
            location: selectedSlug,
            from: chartFrom,
            to: chartTo,
            order: "observed_at.asc",
            limit: 500,
          })
        : Promise.resolve(null),
    ]);

  const locations =
    locationsResult.status === "fulfilled" ? locationsResult.value : [];
  const observations =
    observationsResult.status === "fulfilled" ? observationsResult.value : null;
  const lastRun =
    runsResult.status === "fulfilled" ? (runsResult.value[0] ?? null) : null;
  const chartItems =
    chartResult.status === "fulfilled" && chartResult.value
      ? chartResult.value.items
      : [];
  const selectedLocation = locations.find(
    (item) => item.slug === selectedSlug,
  );
  const readError = errorMessage(observationsResult);
  const readFailure =
    observationsResult.status === "rejected" ? observationsResult.reason : null;
  const invalidFilters =
    readFailure instanceof ApiClientError && readFailure.status < 500;
  const online = observationsResult.status === "fulfilled" || invalidFilters;

  const filterValues = {
    location,
    from,
    to,
    minTemp,
    maxTemp,
    order,
  };

  const paginationFilters: Record<string, string> = {
    location,
    from,
    to,
    min_temp_c: minTemp,
    max_temp_c: maxTemp,
    order,
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Previsioni orarie
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Previsioni da Open-Meteo salvate in Postgres. Filtra, ordina,
            sincronizza.
          </p>
        </div>
        <StatusBadge online={online} />
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <FiltersForm locations={locations} values={filterValues} />

          {!location ? (
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Seleziona una città nei filtri per vedere il grafico della
              temperatura e la scheda della città.
            </p>
          ) : null}

          {readError ? (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200">
              <p className="font-medium">
                {invalidFilters
                  ? "Filtri non validi."
                  : "Backend non raggiungibile o in avvio."}
              </p>
              <p className="mt-1">
                {readError}
                {invalidFilters
                  ? "."
                  : ". Se Render era in pausa, riprova tra qualche secondo: il primo risveglio richiede 30–60 s."}
              </p>
              <Link href="/" className="mt-2 inline-block font-medium underline">
                {invalidFilters ? "Azzera i filtri" : "Riprova"}
              </Link>
            </div>
          ) : null}

          {selectedLocation && chartItems.length > 0 ? (
            <TemperatureChart
              items={chartItems}
              locationName={selectedLocation.name}
            />
          ) : null}

          {observations && observations.total === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
              <p className="font-medium text-slate-900 dark:text-slate-100">
                Nessun dato disponibile.
              </p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Avvia la prima sincronizzazione dalla card a destra.
              </p>
            </div>
          ) : null}

          {observations && observations.total > 0 ? (
            <>
              {observations.items.length > 0 ? (
                <ObservationsTable items={observations.items} />
              ) : (
                <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                  Nessuna riga in questa pagina. Usa la paginazione per
                  tornare indietro.
                </div>
              )}
              <Pagination
                total={observations.total}
                limit={observations.limit}
                offset={observations.offset}
                filters={paginationFilters}
              />
            </>
          ) : null}
        </div>

        <aside className="space-y-6">
          <SyncCard run={lastRun} />

          <section className="rounded-lg border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Come funziona
            </h2>
            <ol className="mt-3 list-decimal space-y-2 pl-4">
              <li>La sync chiama Open-Meteo una volta per tutte le città.</li>
              <li>FastAPI converte gli orari in UTC e fa upsert in Postgres.</li>
              <li>Questa pagina legge i dati filtrati dal server Next.js.</li>
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
