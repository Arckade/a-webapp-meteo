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
