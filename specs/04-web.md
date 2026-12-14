---
id: SPEC-WEB
title: Webapp Next.js
status: draft
version: 0.5
updated: 2026-12-14
audience: [human, llm]
---

# 04 — Webapp

## Stack e principi

Next.js 15 App Router, TypeScript, Tailwind. Server Components per default; Client Components solo per interazione locale (bottone di sync, toggle del tema). Nessun SDK Supabase, nessuna chiamata diretta a FastAPI dal browser.

## Tema

- Default: `prefers-color-scheme`; la scelta esplicita è salvata in `localStorage` con chiave `theme` (`light` o `dark`).
- La classe `dark` su `<html>` attiva le varianti Tailwind; uno script inline nel layout la applica prima del primo paint.
- `ThemeToggle` è un Client Component isolato: mostra l'icona dell'azione disponibile, ha nome accessibile e non causa mismatch di idratazione.
- Senza JavaScript resta il tema chiaro: il tema è una preferenza visiva, non un requisito di funzionamento no-JS.

## Rotte

| Rotta | Tipo | Contenuto |
|---|---|---|
| `/` | RSC | filtri, grafico temperatura per città selezionata, tabella osservazioni, card ultima sync, pulsante sync |
| `/locations/[slug]` | RSC | riepilogo 48 h, grafico della temperatura e tabella della città; slug ignoto → pagina 404 (soft 404: con lo streaming Next può rispondere 200) |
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

Il grafico della temperatura compare quando il filtro `location` indica una sola città; usa le ultime 48 ore, come la scheda città, indipendentemente dagli altri filtri. Il nome della città nella tabella è un link a `/locations/[slug]`. Senza città selezionata la pagina indica di selezionarne una per vedere il grafico.

Componenti: `FiltersForm` (form `method="GET"`), `ObservationsTable`, `Pagination`, `SyncCard`, `StatusBadge`, `TemperatureChart`.

## Pagina città `/locations/[slug]`

- Riepilogo ultime 48 ore: temperatura minima, massima, media; precipitazione cumulata.
- Grafico dell'andamento orario della temperatura (componente `TemperatureChart`), sulla stessa finestra di 48 ore già letta dalla pagina. È un SVG renderizzato dal Server Component, con assi in `Europe/Rome`, valori mancanti non interpolati e una tabella equivalente per screen reader. Il grafico mostra la variazione tra primo e ultimo valore disponibile.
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
| WEB-015 | Il grafico della temperatura **MUST** essere un SVG renderizzato lato server, visibile senza JavaScript, con `role="img"`, titolo/descrizione e una tabella equivalente per screen reader. |
| WEB-016 | Il grafico **MUST** usare la stessa finestra dati e il fuso `Europe/Rome` della tabella; i valori `null` **MUST NOT** essere interpolati. |
| WEB-017 | Tema chiaro e scuro **MUST** essere applicati tramite la classe `dark` su `<html>`; senza preferenza salvata **MUST** seguire `prefers-color-scheme`. |
| WEB-018 | La preferenza **MUST** essere persistita in `localStorage` e applicata prima del primo paint; il toggle **MUST** avere un nome accessibile. |
| WEB-019 | Pagine e componenti **MUST** avere varianti `dark:` per sfondi, testi, bordi e stati semantici (successo, avviso, errore). |
| WEB-020 | Con una sola città selezionata la dashboard **MUST** mostrare il grafico della temperatura; il nome città nella tabella **MUST** linkare a `/locations/[slug]`. |
