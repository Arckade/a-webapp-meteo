---
id: SPEC-SYNC
title: Sincronizzazione meteo
status: draft
version: 0.1
updated: 2026-12-02
audience: [human, llm]
---

# 05 — Sincronizzazione

## Scopo

La sync porta dati orari da Open-Meteo a Postgres. È manuale (click) nella v1 e deve essere idempotente, osservabile e sicura da esporre.

## Flusso

1. web invoca la Server Action con eventuale sottoinsieme di città.
2. web chiama `POST /sync` con `X-Sync-Token`.
3. api valida token e cooldown.
4. api inserisce una riga `sync_runs` con `status='running'` e la committa.
5. api chiama Open-Meteo **una sola volta**, con tutte le coordinate.
6. api valida la risposta, converte gli orari in UTC e fa upsert in blocchi da 500 righe.
7. api aggiorna la run (`ok` o `error`) e risponde.
8. web invalida la cache e mostra il riepilogo.

## Richiesta a Open-Meteo

```text
{OPEN_METEO_BASE_URL}/forecast
  ?latitude=41.8933,45.4642,40.8518,45.0703,38.1157,44.4949,43.7696,41.1171
  &longitude=12.4829,9.1900,14.2681,7.6869,13.3615,11.3426,11.2558,16.8719
  &hourly=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code
  &timezone=Europe%2FRome
  &past_days=2
  &forecast_days=5
  &temperature_unit=celsius
  &wind_speed_unit=kmh
  &precipitation_unit=mm
```

- Una chiamata per tutte le città richieste; l'ordine delle coordinate è quello del seed (o del sottoinsieme richiesto).
- Con una sola città Open-Meteo restituisce un oggetto invece di una lista: il client lo normalizza a lista di un elemento.
- 7 giorni × 24 ore = 168 righe per città; 8 città = 1344 righe.
- Timeout 10 s; un solo retry su timeout o 5xx, con attesa 0,5 s. Nessun retry sui 4xx.

## Validazione e mapping

- La risposta **MUST** essere una lista della stessa lunghezza delle coordinate richieste, con array `hourly.time` e metriche di pari lunghezza; altrimenti `502 upstream_malformed` e nessuna scrittura.
- Ogni orario è locale senza offset: viene localizzato con `ZoneInfo("Europe/Rome")` e convertito in UTC. In caso di ora ambigua (fine ora legale) si usa `fold=0`; l'eventuale collisione è assorbita dall'upsert.
- Una riga viene inserita solo se `temperature_c` non è nullo; le altre metriche possono essere nulle.
- `weather_code` è il codice WMO restituito dal provider.

## Upsert

```sql
insert into observations
  (location_id, observed_at, temperature_c, humidity_pct, precipitation_mm, wind_kmh, weather_code, fetched_at)
values ($1, $2, $3, $4, $5, $6, $7, now())
on conflict (location_id, observed_at) do update set
  temperature_c    = excluded.temperature_c,
  humidity_pct     = excluded.humidity_pct,
  precipitation_mm = excluded.precipitation_mm,
  wind_kmh         = excluded.wind_kmh,
  weather_code     = excluded.weather_code,
  fetched_at       = now();
```

Eseguito con `executemany` in blocchi da 500. Non esiste `DELETE`.

## Transazioni

| Fase | Transazione | Motivo |
|---|---|---|
| apertura run | TX1, commit immediato | la riga di run deve sopravvivere a un crash |
| scrittura dati | TX2, commit o rollback totale | batch tutto-o-niente |
| chiusura run | TX3, commit | registra esito, conteggi, errore |

Se il DB è irraggiungibile prima di TX1: `503 db_unavailable`, nessuna run. Se TX2 fallisce: rollback dei dati, TX3 scrive `error`. Se fallisce anche TX3: la run resta `running` e la UI la mostra come interrotta dopo 5 minuti.

## Token e cooldown

- `X-Sync-Token` obbligatorio; confronto con `secrets.compare_digest`; assente o errato → `401 invalid_token`.
- Se esiste una run `running` o `ok` con `started_at > now() - 60 s` → `429 sync_cooldown`, header `Retry-After` con i secondi mancanti.
- Il cooldown è best-effort: due richieste simultanee possono superarlo. Accettabile nella v1; un advisory lock è **MAY**.

## Matrice dei fallimenti

| Caso | HTTP | Run | Scritture |
|---|---|---|---|
| token errato | 401 | nessuna | nessuna |
| cooldown attivo | 429 | nessuna | nessuna |
| Open-Meteo 4xx | 502 | `error` | nessuna; nessun retry |
| Open-Meteo 5xx o timeout | 502 | `error` | nessuna; un retry |
| payload malformato | 502 | `error` | nessuna |
| DB down prima di TX1 | 503 | non creata | nessuna |
| DB down durante TX2 | 503 | `error` | rollback |
| errore interno | 500 | `error` | rollback |

## Requisiti

| ID | Requisito |
|---|---|
| SYNC-001 | La sync **MUST** fare una sola chiamata upstream per tutte le città richieste. |
| SYNC-002 | La sync **MUST** essere autenticata con `X-Sync-Token`. |
| SYNC-003 | La sync **MUST** applicare un cooldown di 60 s. |
| SYNC-004 | La sync **MUST** usare upsert su `(location_id, observed_at)` e **MUST NOT** cancellare righe. |
| SYNC-005 | Gli orari **MUST** essere memorizzati in UTC. |
| SYNC-006 | La run **MUST** essere registrata prima della scrittura dei dati e chiusa con esito. |
| SYNC-007 | Ogni fallimento **MUST** essere registrato in `sync_runs.error` quando il DB è raggiungibile. |
| SYNC-008 | La risposta upstream **MUST** essere validata prima di qualsiasi scrittura. |
| SYNC-009 | Ogni log **MUST** includere `run_id`, esito, durata e numero di righe; **MUST NOT** includere token o `DATABASE_URL`. |
| SYNC-010 | Una sync ripetuta **MUST** lasciare invariato il numero di righe e aggiornare `fetched_at`. |
| SYNC-011 | La durata target è < 5 s a servizio caldo, < 70 s includendo il cold start di Render. |
| SYNC-012 | L'esecuzione periodica non fa parte della v1; un cron esterno è **MAY**. |
