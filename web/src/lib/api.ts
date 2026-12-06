import "server-only";

const READ_TIMEOUT_MS = 55_000;
const SYNC_TIMEOUT_MS = 60_000;

export const OBSERVATION_ORDERS = [
  { value: "observed_at.desc", label: "Più recenti prima" },
  { value: "observed_at.asc", label: "Più vecchie prima" },
  { value: "temperature_c.desc", label: "Temperatura decrescente" },
  { value: "temperature_c.asc", label: "Temperatura crescente" },
] as const;

export type ObservationOrder = (typeof OBSERVATION_ORDERS)[number]["value"];

export type Location = {
  slug: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
};

export type Observation = {
  id: number;
  location_slug: string;
  location_name: string;
  observed_at: string;
  temperature_c: number | null;
  humidity_pct: number | null;
  precipitation_mm: number | null;
  wind_kmh: number | null;
  weather_code: number | null;
  fetched_at: string;
};

export type ObservationPage = {
  items: Observation[];
  total: number;
  limit: number;
  offset: number;
};

export type RunSummary = {
  id: number;
  started_at: string;
  finished_at: string | null;
  status: string;
  rows_upserted: number | null;
  error: string | null;
};

export type SyncRun = RunSummary & {
  locations_total: number | null;
  upstream_calls: number | null;
};

export type Stats = {
  version: string;
  debug_enabled: boolean;
  db_latency_ms: number;
  counts: {
    locations: number;
    observations: number;
    sync_runs: number;
  };
  last_run: RunSummary | null;
};

export type Health = {
  status: string;
  version: string;
};

export type ObservationFilters = {
  location?: string;
  from?: string;
  to?: string;
  min_temp_c?: string;
  max_temp_c?: string;
  order?: ObservationOrder;
  limit?: number;
  offset?: number;
};

export type SyncResult = {
  runId: number;
  rows: number;
  locations: number;
  durationMs: number;
};

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
  }
}

function apiBaseUrl(): string {
  const base = process.env.API_BASE_URL;
  if (!base) {
    throw new ApiClientError("config_missing", "API_BASE_URL non configurata", 500);
  }
  return base.replace(/\/$/, "");
}

async function request<T>(
  path: string,
  timeoutMs: number,
  init?: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl()}${path}`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const message =
      error instanceof Error && error.name === "TimeoutError"
        ? "il backend non ha risposto entro il timeout"
        : "backend non raggiungibile";
    throw new ApiClientError("api_unreachable", message, 503);
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const envelope = payload as
      | { error?: { code?: string; message?: string } }
      | null;
    throw new ApiClientError(
      envelope?.error?.code ?? "internal",
      envelope?.error?.message ?? `HTTP ${response.status}`,
      response.status,
    );
  }
  return payload as T;
}

function queryString(filters: ObservationFilters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

export async function getLocations(): Promise<Location[]> {
  const data = await request<{ items: Location[] }>("/locations", READ_TIMEOUT_MS);
  return data.items;
}

export async function getObservations(
  filters: ObservationFilters,
): Promise<ObservationPage> {
  return request<ObservationPage>(
    `/observations${queryString(filters)}`,
    READ_TIMEOUT_MS,
  );
}

export async function getSyncRuns(limit = 5): Promise<SyncRun[]> {
  const data = await request<{ items: SyncRun[] }>(
    `/sync-runs?limit=${limit}`,
    READ_TIMEOUT_MS,
  );
  return data.items;
}

export async function getStats(): Promise<Stats> {
  return request<Stats>("/stats", READ_TIMEOUT_MS);
}

export async function getHealth(): Promise<Health> {
  return request<Health>("/health", READ_TIMEOUT_MS);
}

export async function postSync(): Promise<SyncResult> {
  const token = process.env.SYNC_TOKEN;
  if (!token) {
    throw new ApiClientError("config_missing", "SYNC_TOKEN non configurato", 500);
  }

  const data = await request<{
    run_id: number;
    rows_upserted: number;
    locations_total: number;
    duration_ms: number;
  }>("/sync", SYNC_TIMEOUT_MS, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Sync-Token": token,
    },
    body: "{}",
  });

  return {
    runId: data.run_id,
    rows: data.rows_upserted,
    locations: data.locations_total,
    durationMs: data.duration_ms,
  };
}

export async function triggerApiError(): Promise<never> {
  return request<never>("/debug/boom", READ_TIMEOUT_MS);
}
