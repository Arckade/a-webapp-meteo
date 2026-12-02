---
id: SPEC-OBS
title: Observability
status: draft
version: 0.1
updated: 2026-12-02
audience: [human, llm]
---

# 07 — Observability

## Obiettivo

Rendere visibile ciò che normalmente resta invisibile: errori su due runtime diversi e una richiesta che attraversa Vercel → Render → Open-Meteo. Sentry è usato per errori e trace, non per metriche di business.

## Progetto Sentry

- Un solo progetto: `meteo-lab`, organizzazione `meteo-lab` (slug modificabili).
- Ambienti da `ENVIRONMENT`: `development`, `preview`, `production`.
- Tag comuni: `service` = `web` oppure `api`, `environment`, `release` = commit git.
- Sulle sync, tag `run_id` su span ed eventi.

## web (Next.js)

- SDK `@sentry/nextjs` v11: init server/edge in `instrumentation.ts` con `sentry.server.config.ts` e `sentry.edge.config.ts`; init browser in `instrumentation-client.ts`. `withSentryConfig` si importa da `@sentry/nextjs/config`.
- `tracePropagationTargets: [process.env.API_BASE_URL]` per propagare `sentry-trace` e `baggage` verso FastAPI.
- `tracesSampleRate` server da `SENTRY_TRACES_SAMPLE_RATE`, browser da `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE`.
- Raccolta PII disattivata esplicitamente con `dataCollection` (user info, cookie, header, query, body).
- Release = `VERCEL_GIT_COMMIT_SHA`; source map caricate in build con `SENTRY_AUTH_TOKEN`.
- `error.tsx` e `global-error.tsx` catturano l'eccezione e mostrano `eventId`.

## api (FastAPI)

- SDK `sentry-sdk[fastapi]`, inizializzato in `app/main.py` prima della creazione dell'app.
- Integrazioni Starlette/FastAPI di default; `traces_sample_rate` da env; `data_collection` con categorie PII disattivate; `max_request_body_size="never"`.
- Release = `RENDER_GIT_COMMIT`.
- Gli errori di connessione DB e upstream sono catturati con tag `run_id` quando disponibile.

## Trace attesa

```text
browser pageload                         service=web
└─ Server Action syncNow                 service=web
   └─ HTTP POST /sync                    service=web
      └─ POST /sync                      service=api
         ├─ HTTP GET open-meteo          service=api
         └─ DB upsert (span manuale MAY) service=api
```

Una sola trace collega i due servizi: è la prova visiva che il confine è HTTP e che gli header di propagazione funzionano.

## Cosa diventa evento

| Situazione | Evento Sentry |
|---|---|
| eccezione non gestita in web o api | sì |
| risposta 5xx di api | sì |
| errore di render o di Server Action | sì |
| 4xx (401, 422, 429) | no |
| `/debug/boom` con flag attivo | sì, volontario |

## Debug controllato

- `GET /debug/boom` esiste solo con `ENABLE_DEBUG_ENDPOINTS=true`; solleva un'eccezione e restituisce `500 internal`.
- In `/stack`, il pulsante "Genera errore API" (visibile solo se `/stats` riporta `debug_enabled: true`) invoca una Server Action che chiama `/debug/boom`, cattura l'eccezione lato web e restituisce l'`eventId`.
- Il pulsante "Genera errore client" esiste solo in development e serve a verificare il SDK browser.
- Risultato atteso: due eventi (api e web) nella stessa trace, con gli span di entrambi i servizi.

## PII e rumore

- Nessun dato personale raccolto: niente utenti, niente body delle richieste, niente cookie.
- Token, `DATABASE_URL` e connection string **MUST NOT** comparire in eventi, breadcrumb o log.
- I 4xx previsti non sono errori e non vanno inviati; l'envelope resta la fonte per la UI.
- Filtrare eventuali eccezioni di validazione Pydantic per non generare rumore.

## Log

api scrive JSON su stdout, una riga per request e una per sync:

```json
{"level":"info","event":"sync","run_id":42,"status":"ok","rows":1344,"duration_ms":1840}
```

Campi minimi: `level`, `event`, `run_id` (quando applicabile), `status`, `duration_ms`. Nessun segreto. Render raccoglie stdout; un log drain è **MAY**.

## Pagina `/stack`

| Card | Fonte | Se la fonte fallisce |
|---|---|---|
| web | versione, `ENVIRONMENT`, commit | mostra "non disponibile" |
| api | `/health` + `/stats` | card degradata, link a Render |
| db | `/stats` | card degradata |
| Sentry | presenza DSN | mostra "non configurato", nessuna chiamata API |

Il caricamento usa `Promise.allSettled`: nessuna card può impedire il render delle altre.

## Requisiti

| ID | Requisito |
|---|---|
| OBS-001 | Entrambi i runtime **MUST** inizializzare Sentry con il DSN da env. |
| OBS-002 | La trace di una sync **MUST** includere span di web e api con lo stesso `trace_id`. |
| OBS-003 | La raccolta PII **MUST** essere disattivata esplicitamente (`dataCollection` su web, `data_collection` su api). |
| OBS-004 | Token e stringhe di connessione **MUST NOT** comparire negli eventi. |
| OBS-005 | Gli endpoint di debug **MUST** essere disabilitati in production. |
| OBS-006 | Le source map di web **MUST** essere caricate per leggere gli stack trace. |
| OBS-007 | Gli eventi **MUST** avere tag `service`, `environment` e release = commit. |
| OBS-008 | I 4xx previsti **MUST NOT** generare eventi. |
| OBS-009 | `/stack` **MUST** degradare per card, mai fallire in blocco. |
| OBS-010 | I log applicativi di api (eventi di sync e errori) **MUST** essere JSON su stdout e privi di segreti; i traceback possono essere multilinea. |
