---
id: SPEC-ARCH
title: Architettura
status: draft
version: 0.4
updated: 2026-12-10
audience: [human, llm]
---

# 01 — Architettura

## Obiettivo

Meteo Lab rende osservabili i concetti del corso: webapp Next.js, backend FastAPI, Postgres gestito (Supabase), deploy su Vercel e Render, error tracking con Sentry, comunicazione server-to-server, persistenza con upsert. Il successo è didattico: seguire un click fino al database e riconoscere il ruolo di ogni servizio.

## Attori e sistemi esterni

| Soggetto | Ruolo |
|---|---|
| Studente | usa la UI, legge `specs/` e `docs/`, esegue gli esercizi |
| Browser | parla solo con l'origine Vercel |
| Open-Meteo | fonte dati pubblica, senza API key |
| Sentry | errori e trace distribuite |
| GitHub | sorgente dei due deploy |

## Componenti

| Componente | Tecnologia | Dove | Responsabilità |
|---|---|---|---|
| web | Next.js 15 App Router, TypeScript | Vercel | UI, filtri, BFF |
| api | FastAPI, Python 3.12, asyncpg | Render | contratto REST, sync, accesso DB |
| db | Postgres 16 | Supabase | persistenza |
| provider | Open-Meteo | internet | dati orari |

```text
browser ──HTTPS──▶ web (Vercel)
                     │ HTTP + X-Sync-Token
                     ▼
                   api (Render) ──HTTPS──▶ Open-Meteo
                     │ asyncpg (session pooler)
                     ▼
                   db (Supabase)

web + api ──eventi e trace──▶ Sentry
```

## Flussi

### Lettura (`ARCH-F1`)

1. Browser: `GET /?location=roma`.
2. web (RSC) chiama `GET {API_BASE_URL}/observations` e `GET /sync-runs?limit=1`.
3. api legge la vista `observation_feed` e risponde JSON.
4. web renderizza HTML; il browser non vede mai api né db.

### Sync (`ARCH-F2`)

1. Click "Sincronizza" → Server Action.
2. `POST {API_BASE_URL}/sync` con `X-Sync-Token`.
3. api chiama Open-Meteo una volta, con tutte le coordinate in batch.
4. api converte gli orari locali in UTC ed esegue upsert in transazione.
5. api aggiorna `sync_runs` e risponde con il riepilogo.
6. web invalida la cache e mostra l'esito.

### Errore (`ARCH-F3`)

1. Eccezione in web o api.
2. Sentry registra l'evento con lo stesso `trace_id`.
3. web mostra messaggio ed `eventId`.
4. `/stack` riflette lo stato degradato.

## Requisiti

| ID | Requisito |
|---|---|
| ARCH-001 | Il browser **MUST** comunicare solo con l'origine Next.js e **MUST NOT** chiamare FastAPI o Supabase. |
| ARCH-002 | Il server Next.js **MUST** essere l'unico client di FastAPI e **MUST NOT** accedere al database. |
| ARCH-003 | Solo `api/` **MUST** possedere `DATABASE_URL` e le variabili del provider meteo. |
| ARCH-004 | Il sistema **MUST NOT** configurare CORS: non esistono richieste cross-origin dal browser. |
| ARCH-005 | `web` e `api` **MUST** essere deployabili in modo indipendente dallo stesso repository. |
| ARCH-006 | Le quattro integrazioni (web, api, db, Sentry) **MUST** essere visibili in `/stack`. |
| ARCH-007 | Ogni errore 5xx **MUST** produrre un evento Sentry correlato da una trace. |
| ARCH-008 | Lo stack **MUST** funzionare in locale con Postgres Docker e Open-Meteo pubblico, senza account cloud. |
| ARCH-009 | Se api è irraggiungibile, web **MUST** mostrare la shell con banner e azione di retry. |
| ARCH-010 | Se il db è irraggiungibile, api **MUST** rispondere `503 db_unavailable` e Sentry **MUST** ricevere l'evento. |

## Stack e versioni

| Pezzo | Scelta |
|---|---|
| Runtime web | Node.js 22 LTS |
| Framework web | Next.js 15 App Router, TypeScript, Tailwind |
| Runtime api | Python 3.12, venv + pip |
| Framework api | FastAPI, Pydantic v2, httpx, asyncpg, sentry-sdk |
| Database | Postgres 16 |
| Deploy | Vercel (web), Render (api), Supabase (db) |
| Osservabilità | Sentry, un progetto, due SDK |

Le versioni puntuali stanno nei lockfile; qui si fissano solo i major.

## Layout del repository

```text
/
├── api/
│   ├── app/main.py, config.py, db.py, models.py, errors.py
│   ├── app/routes/health.py, locations.py, observations.py, sync.py, sync_runs.py
│   ├── app/services/open_meteo.py, sync_service.py
│   ├── db/001_schema.sql, 002_seed.sql
│   ├── tests/
│   └── requirements.txt
├── web/
│   ├── src/app/page.tsx, loading.tsx, error.tsx, global-error.tsx
│   ├── src/app/locations/[slug]/page.tsx, not-found.tsx
│   ├── src/app/stack/page.tsx
│   ├── src/app/actions/sync.ts, debug.ts
│   ├── src/components/SyncCard.tsx, SyncButton.tsx, FiltersForm.tsx, ObservationsTable.tsx, TemperatureChart.tsx, Pagination.tsx, StatusBadge.tsx, DebugButtons.tsx, ThemeToggle.tsx
│   ├── src/lib/api.ts, format.ts, theme.ts
│   ├── instrumentation.ts, instrumentation-client.ts, sentry.server.config.ts, sentry.edge.config.ts
│   └── package.json
├── specs/
├── docs/                 # didattica derivata (da scrivere)
├── docker-compose.yml
├── render.yaml
└── README.md
```

## Non-obiettivi

Autenticazione utenti, multi-tenant, misure da stazioni reali, notifiche, app mobile, i18n, alta disponibilità, cache CDN avanzata. Le decisioni relative sono in `09-decisioni.md`.
