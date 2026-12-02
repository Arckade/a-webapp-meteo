---
id: SPEC-DATA
title: Dati e schema
status: draft
version: 0.1
updated: 2026-12-02
audience: [human, llm]
---

# 02 — Dati

## Scopo

Postgres 16 è l'unica persistenza. Vive su Supabase in cloud e in Docker in locale. Lo schema comprende due tabelle di dominio (`locations`, `observations`), una tabella operativa (`sync_runs`) e una vista di lettura (`observation_feed`).

```text
locations 1 ─── n observations
sync_runs           (indipendente, una riga per sync)
observation_feed    (vista: observations + locations)
```

## Schema

File `api/db/001_schema.sql`, idempotente:

```sql
create table if not exists locations (
  id         smallint generated always as identity primary key,
  slug       text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name       text not null,
  country    text not null default 'IT',
  lat        double precision not null check (lat between -90 and 90),
  lon        double precision not null check (lon between -180 and 180),
  created_at timestamptz not null default now()
);

create table if not exists observations (
  id               bigint generated always as identity primary key,
  location_id      smallint not null references locations(id),
  observed_at      timestamptz not null,
  temperature_c    real,
  humidity_pct     smallint check (humidity_pct between 0 and 100),
  precipitation_mm real check (precipitation_mm >= 0),
  wind_kmh         real check (wind_kmh >= 0),
  weather_code     smallint check (weather_code between 0 and 99),
  fetched_at       timestamptz not null default now(),
  unique (location_id, observed_at)
);

create index if not exists observations_time_idx on observations (observed_at desc);
create index if not exists observations_temp_idx on observations (temperature_c);

create table if not exists sync_runs (
  id              bigint generated always as identity primary key,
  started_at      timestamptz not null default now(),
  finished_at     timestamptz,
  status          text not null default 'running' check (status in ('running','ok','error')),
  locations_total smallint,
  rows_upserted   integer,
  upstream_calls  smallint,
  error           text
);

create index if not exists sync_runs_started_idx on sync_runs (started_at desc);

create or replace view observation_feed as
select
  o.id,
  l.slug as location_slug,
  l.name as location_name,
  o.observed_at,
  o.temperature_c,
  o.humidity_pct,
  o.precipitation_mm,
  o.wind_kmh,
  o.weather_code,
  o.fetched_at
from observations o
join locations l on l.id = o.location_id;
```

La chiave unica `(location_id, observed_at)` è anche l'indice usato dai filtri per città e tempo: non aggiungere un indice duplicato.

## Invarianti

| ID | Invariante |
|---|---|
| DATA-001 | Esiste al più una riga per `(location_id, observed_at)`. |
| DATA-002 | La sync non esegue mai `DELETE` sulle osservazioni. |
| DATA-003 | `fetched_at` è l'istante dell'ultima scrittura della riga. |
| DATA-004 | Tutti i `timestamptz` sono in UTC; la conversione avviene nella sync e nella UI. |
| DATA-005 | Unità fisse: `°C`, `%`, `mm`, `km/h`; `weather_code` è WMO. |
| DATA-006 | Gli slug sono minuscoli, stabili e unici; non cambiano dopo il seed. |
| DATA-007 | `observation_feed` è l'unica superficie di lettura per `GET /observations`. |
| DATA-008 | Ogni modifica allo schema è un nuovo file `api/db/NNN_*.sql`, idempotente e forward-only. |
| DATA-009 | Il seed è idempotente e non cancella righe esistenti. |
| DATA-010 | `sync_runs.status` vale `running`, `ok` o `error`; una riga `running` più vecchia di 5 minuti è considerata interrotta dalla UI. |

## Seed

File `api/db/002_seed.sql`:

```sql
insert into locations (slug, name, lat, lon) values
  ('roma',    'Roma',    41.8933, 12.4829),
  ('milano',  'Milano',  45.4642,  9.1900),
  ('napoli',  'Napoli',  40.8518, 14.2681),
  ('torino',  'Torino',  45.0703,  7.6869),
  ('palermo', 'Palermo', 38.1157, 13.3615),
  ('bologna', 'Bologna', 44.4949, 11.3426),
  ('firenze', 'Firenze', 43.7696, 11.2558),
  ('bari',    'Bari',    41.1171, 16.8719)
on conflict (slug) do update
  set name = excluded.name, lat = excluded.lat, lon = excluded.lon;
```

Otto città, ordine stabile: è anche l'ordine del batch verso Open-Meteo.

## Query di riferimento

`GET /observations` usa questa forma (parametri bind, mai interpolazione):

```sql
select *
from observation_feed
where ($1::text[] is null or location_slug = any($1::text[]))
  and observed_at >= $2
  and observed_at <  $3
  and ($4::real is null or temperature_c >= $4)
  and ($5::real is null or temperature_c <= $5)
order by observed_at desc
limit $6 offset $7;
```

`$2`/`$3` derivano dalle date richieste interpretate in `Europe/Rome`; `to` è inclusivo, quindi `$3` è la mezzanotte successiva. Il `count(*)` usa la stessa `where`. L'ordinamento è scelto da una whitelist (`observed_at.desc`, `observed_at.asc`, `temperature_c.desc`, `temperature_c.asc`), con secondario `observed_at desc` per stabilità.

## Timezone

- La sync riceve da Open-Meteo orari locali senza offset e li localizza con `ZoneInfo("Europe/Rome")`, poi converte in UTC.
- Le date di filtro (`YYYY-MM-DD`) sono giorni civili italiani: `from` alle 00:00, `to` alle 24:00.
- La UI formatta con `Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome' })`.

## Migrazioni e retention

- Applicazione: `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f api/db/NNN_*.sql` in ordine lessicografico.
- Non esistono down-migration: ogni modifica è additiva e compatibile; un rollback è un nuovo file.
- Le osservazioni non scadono automaticamente. Un cleanup oltre 365 giorni **MAY** essere aggiunto come script manuale, mai dentro la sync.
