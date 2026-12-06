---
id: SPEC-DEPLOY
title: Deploy e configurazione
status: draft
version: 0.1
updated: 2026-12-02
audience: [human, llm]
---

# 06 — Deploy e configurazione

## Topologia

| Servizio | Platform | Cosa contiene |
|---|---|---|
| web | Vercel | Next.js, Server Actions |
| api | Render | FastAPI, accesso DB, chiamate a Open-Meteo |
| db | Supabase | Postgres 16 |
| errori | Sentry | un progetto, SDK web e api |

Regione consigliata per api e db: Francoforte (UE). web segue la regione Vercel più vicina.

## Variabili d'ambiente

| Nome | Letta da | Segreta | Locale | Cloud |
|---|---|---|---|---|
| `DATABASE_URL` | api | sì | `postgresql://meteo:meteo@127.0.0.1:5432/meteo` | session pooler Supabase |
| `SYNC_TOKEN` | api, web | sì | `dev-token` | ≥ 32 caratteri casuali |
| `OPEN_METEO_BASE_URL` | api | no | `https://api.open-meteo.com/v1` | uguale |
| `ENABLE_DEBUG_ENDPOINTS` | api | no | `true` | `false` in production |
| `ENVIRONMENT` | api, web | no | `development` | `production` o `preview` |
| `SENTRY_DSN` | api | sì | vuoto | DSN del progetto |
| `NEXT_PUBLIC_SENTRY_DSN` | web | no (pubblico) | vuoto | stesso DSN |
| `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` | web (browser) | no | `1.0` | `0.2` |
| `SENTRY_TRACES_SAMPLE_RATE` | api, web | no | `1.0` | `0.2` |
| `API_BASE_URL` | web | no, ma solo server | `http://127.0.0.1:8000` | URL del servizio Render |
| `SENTRY_AUTH_TOKEN` | web (build) | sì | assente | token per source map |
| `SENTRY_ORG` | web (build) | no | assente | slug organizzazione |
| `SENTRY_PROJECT` | web (build) | no | assente | slug progetto |

`SYNC_TOKEN` **MUST NOT** avere prefisso `NEXT_PUBLIC_`: quel prefisso rende il valore visibile nel bundle. `API_BASE_URL` **MUST NOT** essere pubblico.

## Sviluppo locale

`docker-compose.yml` atteso:

```yaml
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_DB: meteo
      POSTGRES_USER: meteo
      POSTGRES_PASSWORD: meteo
    ports: ["5432:5432"]
    volumes: [pgdata:/var/lib/postgresql/data]
volumes:
  pgdata:
```

```bash
docker compose up -d db
export DATABASE_URL='postgresql://meteo:meteo@127.0.0.1:5432/meteo'
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f api/db/001_schema.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f api/db/002_seed.sql

cd api
python3.12 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# altro terminale
cd web
npm install
npm run dev
```

`web/.env.local`: `API_BASE_URL=http://127.0.0.1:8000`, `SYNC_TOKEN=dev-token`. `api/.env`: `DATABASE_URL`, `SYNC_TOKEN=dev-token`, `ENABLE_DEBUG_ENDPOINTS=true`. Entrambi i file sono ignorati da git; `.env.example` riporta solo i nomi.

Su una macchina senza Docker si può puntare `DATABASE_URL` direttamente al progetto Supabase (host diretto, richiede IPv6) e applicare i due file SQL con `psql` o asyncpg; la procedura canonica resta quella con Docker.

## Supabase

1. Creare il progetto Postgres nella regione Francoforte.
2. Copiare la connection string del **session pooler**:
   `postgresql://postgres.<ref>:<password>@aws-0-eu-central-1.pooler.supabase.com:5432/postgres?sslmode=require`
3. Applicare `001_schema.sql` e `002_seed.sql` con `psql` come in locale.
4. Verificare: `select count(*) from locations;` → 8.

Note operative:

- La connessione diretta `db.<ref>.supabase.co` è IPv6-only di default: da Render può non essere raggiungibile. Usare il pooler (IPv4).
- Il pooler di sessione (`:5432`) supporta i prepared statement di asyncpg; il transaction pooler (`:6543`) no e richiederebbe `statement_cache_size=0`.
- Su piano free il progetto va in pausa dopo circa una settimana di inattività: documentarlo, non aggirarlo.
- La `anon key` di Supabase non viene usata da nessun componente. Il DB è raggiungibile solo da api.

## Render

`render.yaml` atteso (Blueprint):

```yaml
services:
  - type: web
    name: meteo-lab-api
    runtime: python
    plan: free
    region: frankfurt
    rootDir: api
    buildCommand: pip install -r requirements.txt
    startCommand: uvicorn app.main:app --host 0.0.0.0 --port $PORT
    healthCheckPath: /health
    envVars:
      - key: DATABASE_URL
        sync: false
      - key: SYNC_TOKEN
        sync: false
      - key: SENTRY_DSN
        sync: false
      - key: ENVIRONMENT
        value: production
      - key: ENABLE_DEBUG_ENDPOINTS
        value: "false"
      - key: SENTRY_TRACES_SAMPLE_RATE
        value: "0.2"
```

- `sync: false` = valore inserito a mano nel dashboard, mai nel repo.
- Il servizio free va in spin-down dopo circa 15 minuti di inattività; il primo request successivo richiede 30–60 s.
- `/health` è il probe: non deve interrogare il DB.
- I log sono su stdout in JSON; errori e trace vanno su Sentry.

## Vercel

- Importare il repository, impostare **Root Directory** = `web`, framework Next.js, Node 22.
- Impostare `API_BASE_URL`, `SYNC_TOKEN`, `ENVIRONMENT`, `SENTRY_TRACES_SAMPLE_RATE`, `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`.
- La route che invoca la sync dichiara `maxDuration = 60`; verificare che il piano consenta tale durata.
- Nessuna configurazione CORS, né su Vercel né su Render.
- Le preview possono puntare alla stessa api di produzione (**MAY**); in tal caso usano lo stesso `SYNC_TOKEN` cloud.

## Sentry

Creare un progetto `meteo-lab`, copiare il DSN in entrambi i servizi e generare un auth token per le source map di web. Configurazione e comportamento in `07-observability.md`.

## Ordine di attivazione

1. Locale: DB Docker, schema, seed, api, web, sync.
2. Supabase: schema e seed sul DB gestito.
3. Render: deploy api, `/health` e `/stats` verdi.
4. Vercel: deploy web con `API_BASE_URL` di Render.
5. Sentry: DSN su entrambi, verifica della trace.
6. Esercizi di `08-lezioni.md`.

## Checklist di verifica

```bash
curl -s "$API_BASE_URL/health"            # {"status":"ok",...}
curl -s "$API_BASE_URL/stats"             # counts.locations = 8
```

- Aprire `/`: tabella vuota con invito a sincronizzare.
- Cliccare "Sincronizza": `rows_upserted = 1344` e tabella popolata.
- Ricliccare entro 60 s: risposta `429 sync_cooldown` gestita dalla UI.
- Aprire `/stack`: quattro card coerenti.
- In locale, con `ENABLE_DEBUG_ENDPOINTS=true`, generare l'errore API da `/stack`: due eventi Sentry nella stessa trace.
- Controllare che il browser non abbia mai chiamato il dominio Render.

## Requisiti

| ID | Requisito |
|---|---|
| DEP-001 | I segreti **MUST** vivere solo nei dashboard delle platform; **MUST NOT** essere committati. |
| DEP-002 | `.env` e `.env.local` **MUST** essere ignorati da git; `.env.example` contiene solo i nomi. |
| DEP-003 | Il token locale e quello cloud **MUST** essere distinti. |
| DEP-004 | In cloud tutto il traffico **MUST** essere HTTPS. |
| DEP-005 | `API_BASE_URL` **MUST NOT** essere esposto con prefisso `NEXT_PUBLIC_`. |
| DEP-006 | In cloud `DATABASE_URL` **MUST** usare il session pooler con `sslmode=require`. |
| DEP-007 | Il probe di Render **MUST** essere `GET /health` e non toccare il DB. |
| DEP-008 | Le migrazioni **MUST** essere applicate prima del deploy che le richiede; sono forward-only. |
| DEP-009 | La route Vercel che invoca la sync **MUST** avere `maxDuration = 60`. |
| DEP-010 | Non **MUST** esistere configurazione CORS. |
| DEP-011 | `ENABLE_DEBUG_ENDPOINTS` **MUST** essere `false` in production. |
| DEP-012 | Ogni deploy **MUST** essere tracciabile a un commit git (release Sentry). |

## Rollback

- web e api: redeploy del commit precedente dalla platform.
- db: nessuna down-migration; un errore si corregge con un nuovo file additivo. Prima di modifiche distruttive, `pg_dump` manuale.
