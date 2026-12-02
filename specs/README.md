---
id: SPEC-INDEX
title: Meteo Lab — indice e convenzioni
status: draft
version: 0.2
updated: 2026-12-02
audience: [human, llm]
---

# Meteo Lab — specifiche

Webapp didattica che mostra come cooperano Next.js, FastAPI, Postgres su Supabase, Render, Vercel e Sentry. Questi documenti sono la fonte normativa: descrivono comportamenti e configurazione, non l'implementazione riga per riga.

## Per chi legge

**Umani** — leggere nell'ordine dell'indice; ogni file sta in una o due schermate.

**LLM** — prima di modificare codice:

1. leggere `README.md` e `01-architettura.md`;
2. trattare **MUST** come vincolo, **SHOULD** come default motivabile, **MAY** come opzione;
3. citare gli ID (`API-003`, `SYNC-002`, ...) in commit, test e commenti;
4. se il codice contraddice la specifica, aggiornare prima la specifica;
5. non introdurre servizi, dipendenze o endpoint non elencati: ciò che manca è fuori scope.

## Indice

| File | Contenuto |
|---|---|
| `01-architettura.md` | componenti, confini, flussi, layout repo |
| `02-dati.md` | schema Postgres, vista, invarianti, seed |
| `03-api.md` | contratto REST, errori, esempi curl |
| `04-web.md` | rotte, filtri, stati UI, Server Action |
| `05-sync.md` | sincronizzazione da Open-Meteo, idempotenza, fallimenti |
| `06-deploy.md` | Supabase, Render, Vercel, variabili d'ambiente |
| `07-observability.md` | Sentry, trace distribuite, debug |
| `08-lezioni.md` | concetti → dove vederli → esercizi |
| `09-decisioni.md` | ADR e questioni aperte |

## Convenzioni

- Requisiti: `MUST` obbligatorio, `SHOULD` default, `MAY` opzionale. ID stabili: non riassegnare; un requisito rimosso resta con stato `ritirato`.
- Lingua: prosa italiana; codice, path, variabili e servizi in inglese.
- Date: ISO 8601. DB in UTC; UI in `Europe/Rome`.
- Unità: `°C`, `km/h`, `mm`, `%`.
- I limiti dei piani free citati sono indicativi (dicembre 2026): nessun requisito deve dipenderne.
- Link relativi dentro `specs/`.

## Gerarchia delle fonti

1. `specs/` — normativa
2. codice e configurazione — implementazione
3. `docs/` — didattica derivata (da scrivere)

Una divergenza tra codice e specifica è un bug: si corregge uno dei due, mai si ignora.

## Glossario

| Termine | Significato |
|---|---|
| BFF | backend-for-frontend: il server Next.js è l'unico client di FastAPI |
| RSC | React Server Component, eseguito solo sul server |
| Server Action | funzione server invocata da un'azione Next.js |
| upsert | `INSERT ... ON CONFLICT ... DO UPDATE` |
| pooler | proxy di connessioni Postgres di Supabase (IPv4) |
| cold start | riavvio dopo spin-down; su Render free 30–60 s |
| trace / span | traccia distribuita / sua unità, correlate da Sentry |
| run | esecuzione di sync registrata in `sync_runs` |

## Stato

- v0.2 — DB, API, sync e frontend implementati in locale; deploy cloud e DSN Sentry da attivare con le credenziali.
- Fuori scope: autenticazione utenti, notifiche, mobile, i18n, stazioni meteo reali, alta disponibilità.

## Protocollo di modifica

1. Aggiornare la specifica prima del codice quando cambia un comportamento osservabile.
2. Incrementare `version` e `updated`; aggiornare "Stato" se cambia lo scope.
3. Nuovo requisito = ID successivo nel documento; ID mai riusati.
4. Aggiornare `08-lezioni.md` se il cambio aggiunge o toglie un concetto didattico.


cd api && .venv/bin/uvicorn app.main:app --reload --port 8000
cd web && npm run dev