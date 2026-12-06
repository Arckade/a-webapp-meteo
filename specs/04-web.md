---
id: SPEC-WEB
title: Webapp Next.js
status: draft
version: 0.2
updated: 2026-12-06
audience: [human, llm]
---

# 04 — Webapp

## Stack e principi

Next.js 15 App Router, TypeScript, Tailwind. Server Components per default; Client Components solo per interazione locale (bottone di sync, toggle). Nessun SDK Supabase, nessuna chiamata diretta a FastAPI dal browser.

## Rotte

| Rotta | Tipo | Contenuto |
|---|---|---|
| `/` | RSC | filtri, tabella osservazioni, card ultima sync, pulsante sync |
| `/locations/[slug]` | RSC | riepilogo 48 h e tabella della città; slug ignoto → pagina 404 (soft 404: con lo streaming Next può rispondere 200) |
| `/stack` | RSC | stato di web, api, db, Sentry |
| Server Action `syncNow` | azione | `POST /sync`, poi `revalidatePath` |
| Server Action `triggerDebugError` | azione | chiama `/debug/boom`, solo fuori produzione |

## Dashboard `/`

Query string = stato dei filtri:

| Param UI | Param API | Default |
|---|---|---|
| città | `location` | tutte |
| dal | `from` | oggi − 2 giorni |
| al | `to` | oggi + 2 giorni |
| temp min | `min_temp_c` | vuoto |
| temp max | `max_temp_c` | vuoto |
| ordina | `order` | `observed_at.desc` |
| pagina | `offset` | 0 |

La tabella mostra 50 righe per pagina. Impaginazione e "azzera filtri" preservano o rimuovono i parametri in modo esplicito nell'URL.

Componenti: `FiltersForm` (form `method="GET"`), `ObservationsTable`, `Pagination`, `SyncCard`, `StatusBadge`.

## Pagina città `/locations/[slug]`

- Riepilogo ultime 48 ore: temperatura minima, massima, media; precipitazione cumulata.
- Tabella oraria, stesso componente della dashboard.
- Slug sconosciuto: `notFound()`.

## Pagina `/stack`

Quattro card, caricate con `Promise.allSettled` così un guasto non blocca le altre:

| Card | Fonte | Mostra |
|---|---|---|
| web | build/runtime | versione, `ENVIRONMENT`, commit |
| api | `GET /health`, `GET /stats` | stato, latenza, versione |
| db | `GET /stats` | latenza, conteggi |
| Sentry | configurazione | DSN configurato sì/no, link al progetto |

Il pulsante "Genera errore API" (Server Action) compare solo se `/stats` riporta `debug_enabled: true`. Il pulsante "Genera errore client" compare solo con `ENVIRONMENT=development`.

## Stati UI

| Stato | Trigger | Comportamento |
|---|---|---|
| vuoto | `total = 0` | messaggio e invito a sincronizzare |
| caricamento | navigazione | `loading.tsx` con skeleton |
| sync in corso | click | bottone disabilitato, testo "Sincronizzo…" |
| backend in avvio | fetch lettura oltre 55 s | banner "backend in avvio, riprova"; il retry di solito riesce |
| degradato | `/health` fallisce | banner persistente, tabella con ultimo contenuto disponibile |
| errore | eccezione | messaggio + `eventId` Sentry, link a `/stack` |
| run interrotta | `running` da oltre 5 min | badge "interrotta" nella card sync |

La copy **MUST** spiegare il cold start di Render: un primo caricamento lento non è un bug.

## Server Action di sync

```ts
type SyncResult =
  | { ok: true; runId: number; rows: number; locations: number; durationMs: number }
  | { ok: false; code: string; message: string; eventId?: string };

async function syncNow(): Promise<SyncResult>;
```

- timeout HTTP 60 s (tollera il cold start di Render);
- su successo: `revalidatePath('/')` e `revalidatePath('/locations/[slug]', 'page')`;
- su errore: `Sentry.captureException`, `eventId` restituito alla UI;
- nessun retry automatico lato web: il retry è un'azione dell'utente.

## Client API

`web/src/lib/api.ts` è l'unico punto che conosce `API_BASE_URL` e `SYNC_TOKEN`.

- `request<T>(path, timeoutMs, init)` con timeout di lettura 55 s;
- `postSync(body)` con timeout 60 s e header `X-Sync-Token`;
- mappa gli errori HTTP nell'envelope `{ code, message }`;
- nessuna funzione è importabile da un Client Component (solo `import 'server-only'`).

## Requisiti

| ID | Requisito |
|---|---|
| WEB-001 | Tutte le letture **MUST** avvenire nel server Next.js; il browser **MUST NOT** chiamare `API_BASE_URL`. |
| WEB-002 | I filtri **MUST** vivere nella query string ed essere applicati dal server. |
| WEB-003 | Il form dei filtri **MUST** funzionare senza JavaScript (form GET). |
| WEB-004 | `web/src/lib/api.ts` **MUST** essere marcato `server-only`. |
| WEB-005 | `web` **MUST NOT** dichiarare dipendenze Supabase né usare `NEXT_PUBLIC_API_BASE_URL`. |
| WEB-006 | Le letture **MUST** avere timeout di 55 s (tollera il cold start di Render); la sync di 60 s. |
| WEB-007 | Nella v1 le letture usano `cache: 'no-store'`; l'invalidazione avviene con `revalidatePath` dopo la sync. |
| WEB-008 | La route che invoca la sync **MUST** dichiarare `maxDuration = 60`. |
| WEB-009 | Un errore server **MUST** mostrare un `eventId` e non esporre stack trace o dettagli interni. |
| WEB-010 | Tabelle e form **MUST** essere accessibili: label associate, `scope` sulle intestazioni, focus visibile. |
| WEB-011 | Su mobile la tabella **MUST** scorrere in orizzontale senza rompere il layout. |
| WEB-012 | `/stack` **MUST** isolare i guasti per card e non fallire mai del tutto. |
| WEB-013 | Date e ore **MUST** essere mostrate in `Europe/Rome`, esplicitando che si tratta di previsioni. |
| WEB-014 | I pulsanti di errore volontario **MUST NOT** essere visibili in produzione. |
