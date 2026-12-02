---
id: SPEC-API
title: Contratto API
status: draft
version: 0.1
updated: 2026-12-02
audience: [human, llm]
---

# 03 — Contratto API

## Base

- Locale: `http://127.0.0.1:8000`
- Produzione: URL del servizio Render, fornito a web come `API_BASE_URL`
- Formato: JSON UTF-8, campi `snake_case`
- Documentazione viva: `/docs`, schema in `/openapi.json`

## Endpoint

| Metodo | Path | Auth | Scopo |
|---|---|---|---|
| GET | `/health` | no | liveness, non tocca il DB |
| GET | `/stats` | no | versioni, latenza DB, conteggi, ultima run |
| GET | `/locations` | no | elenco città |
| GET | `/observations` | no | osservazioni filtrate e paginate |
| GET | `/sync-runs` | no | ultime run |
| GET | `/sync-runs/{id}` | no | dettaglio run |
| POST | `/sync` | `X-Sync-Token` | sincronizza da Open-Meteo |
| GET | `/debug/boom` | flag | errore volontario per Sentry |

## `GET /health`

```json
{ "status": "ok", "version": "0.1.0" }
```

Non interroga il DB: è il probe di Render e deve restare veloce anche con il database lento.

## `GET /stats`

```json
{
  "version": "0.1.0",
  "debug_enabled": false,
  "db_latency_ms": 7,
  "counts": { "locations": 8, "observations": 1344, "sync_runs": 3 },
  "last_run": {
    "id": 3, "started_at": "2026-12-02T09:00:00Z", "finished_at": "2026-12-02T09:00:02Z",
    "status": "ok", "rows_upserted": 1344, "error": null
  }
}
```

Se il DB non risponde: `503 db_unavailable`.

## `GET /locations`

```json
{
  "items": [
    { "slug": "roma", "name": "Roma", "country": "IT", "lat": 41.8933, "lon": 12.4829 }
  ]
}
```

## `GET /observations`

| Parametro | Tipo | Default | Regole |
|---|---|---|---|
| `location` | CSV di slug | tutte | slug sconosciuto → 422; duplicati ignorati |
| `from` | data `YYYY-MM-DD` | oggi − 2 giorni | incluso, giorno civile `Europe/Rome` |
| `to` | data `YYYY-MM-DD` | oggi + 5 giorni | incluso; `from <= to`; intervallo massimo 31 giorni |
| `min_temp_c` | float | assente | `min_temp_c <= max_temp_c` |
| `max_temp_c` | float | assente | |
| `order` | enum | `observed_at.desc` | `observed_at.desc`, `observed_at.asc`, `temperature_c.desc`, `temperature_c.asc` |
| `limit` | int | 100 | 1–500 |
| `offset` | int | 0 | ≥ 0 |

```json
{
  "items": [
    {
      "id": 1234,
      "location_slug": "roma",
      "location_name": "Roma",
      "observed_at": "2026-12-02T09:00:00Z",
      "temperature_c": 12.4,
      "humidity_pct": 78,
      "precipitation_mm": 0.0,
      "wind_kmh": 9.1,
      "weather_code": 3,
      "fetched_at": "2026-12-02T10:15:03Z"
    }
  ],
  "total": 1344,
  "limit": 100,
  "offset": 0
}
```

`total` è il conteggio con gli stessi filtri, indipendente da `limit`/`offset`. `limit` e `offset` sono sempre restituiti.

## `POST /sync`

Header obbligatorio: `X-Sync-Token: <token>`. Body opzionale:

```json
{ "locations": ["roma", "milano"] }
```

Senza body sincronizza tutte le città. Risposta `200`:

```json
{
  "run_id": 42,
  "status": "ok",
  "locations_total": 8,
  "rows_upserted": 1344,
  "upstream_calls": 1,
  "duration_ms": 1840
}
```

Errori: `401 invalid_token`, `429 sync_cooldown` con `Retry-After`, `502 upstream_unavailable`, `502 upstream_malformed`, `503 db_unavailable`. Dettagli in `05-sync.md`.

## `GET /sync-runs`

`?limit=10` (default 10, massimo 50), ordinate per `started_at desc`.

```json
{
  "items": [
    {
      "id": 42, "started_at": "2026-12-02T10:15:00Z", "finished_at": "2026-12-02T10:15:02Z",
      "status": "ok", "locations_total": 8, "rows_upserted": 1344,
      "upstream_calls": 1, "error": null
    }
  ]
}
```

`GET /sync-runs/{id}` restituisce lo stesso oggetto; ID sconosciuto → `404 not_found`.

## Envelope di errore

Ogni risposta non-2xx usa:

```json
{
  "error": {
    "code": "invalid_filter",
    "message": "from deve essere una data YYYY-MM-DD",
    "details": { "field": "from" }
  }
}
```

| code | HTTP | Quando |
|---|---|---|
| `invalid_filter` | 422 | parametro malformato o fuori range |
| `invalid_token` | 401 | token sync assente o errato |
| `sync_cooldown` | 429 | sync richiesta troppo presto |
| `upstream_unavailable` | 502 | Open-Meteo irraggiungibile o 5xx |
| `upstream_malformed` | 502 | payload inatteso, nessuna scrittura |
| `db_unavailable` | 503 | connessione o query al DB fallita |
| `not_found` | 404 | risorsa inesistente |
| `internal` | 500 | errore non previsto |

## Requisiti

| ID | Requisito |
|---|---|
| API-001 | Tutte le risposte **MUST** essere JSON UTF-8 con campi `snake_case`. |
| API-002 | I timestamp **MUST** essere ISO 8601 in UTC con suffisso `Z`. |
| API-003 | Ogni endpoint **MUST** avere response model Pydantic; `/docs` e `/openapi.json` **MUST** restare disponibili. |
| API-004 | Parametri sconosciuti **MUST** essere ignorati; valori invalidi **MUST** produrre 422 con envelope. |
| API-005 | Le risposte paginate **MUST** includere `items`, `total`, `limit`, `offset`. |
| API-006 | `X-Sync-Token` **MUST** essere confrontato con `secrets.compare_digest` e **MUST NOT** apparire in URL o log. |
| API-007 | Gli endpoint di lettura sono pubblici: scelta didattica, nessun dato personale. |
| API-008 | I 4xx **MUST NOT** generare eventi Sentry; i 5xx **MUST** sì. |
| API-009 | `/debug/boom` **MUST** esistere solo con `ENABLE_DEBUG_ENDPOINTS=true`. |
| API-010 | api **MUST NOT** montare middleware CORS. |
| API-011 | Tutti i GET **MUST** essere idempotenti e senza effetti collaterali. |
| API-012 | Ogni risposta non-2xx **MUST** usare l'envelope di errore. |

## Esempi

```bash
curl "$API_BASE_URL/observations?location=roma,milano&from=2026-11-30&to=2026-12-02&limit=5"

curl -X POST "$API_BASE_URL/sync" \
  -H "X-Sync-Token: $SYNC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"locations":["roma"]}'
```
