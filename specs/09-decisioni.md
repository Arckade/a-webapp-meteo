---
id: SPEC-ADR
title: Decisioni architetturali
status: draft
version: 0.3
updated: 2026-12-10
audience: [human, llm]
---

# 09 — Decisioni

## Registro

| ID | Decisione | Stato |
|---|---|---|
| ADR-001 | Next.js è BFF e unico client di FastAPI | accepted |
| ADR-002 | Supabase usato solo come Postgres gestito | accepted |
| ADR-003 | SQL puro con asyncpg, nessun ORM | accepted |
| ADR-004 | Sync sincrona con una chiamata batch | accepted |
| ADR-005 | Open-Meteo come unico provider | accepted |
| ADR-006 | Nessuna autenticazione utenti; token per la sync | accepted |
| ADR-007 | Un progetto Sentry, due SDK | accepted |
| ADR-008 | `no-store` nella v1, caching come lezione successiva | accepted |
| ADR-009 | Una sola api cloud, niente staging dedicato | accepted |
| ADR-010 | Grafico temperature in SVG lato server, nessuna libreria | accepted |
| ADR-011 | Dark mode con classe su `<html>` e script inline, nessuna dipendenza | accepted |

## Dettagli

**ADR-001 — BFF.** Contesto: il corso deve mostrare il confine server-to-server. Decisione: il browser vede solo Next.js; il server web chiama FastAPI via HTTP. Conseguenze: niente CORS, segreti fuori dal client, un salto in più rispetto a una chiamata diretta.

**ADR-002 — Supabase come Postgres.** Contesto: serve un Postgres gestito e gratuito. Decisione: si usa solo la connection string; nessun SDK, nessuna `anon key`, nessun accesso diretto dal web. Conseguenze: Auth, Realtime e Storage restano fuori scope; il DB ha una sola porta d'ingresso, FastAPI.

**ADR-003 — SQL puro.** Contesto: tre tabelle e query semplici; l'obiettivo è capire lo stack, non l'ORM. Decisione: asyncpg, SQL esplicito, migrazioni come file numerati. Conseguenze: nessuna generazione automatica, mapping manuale, più SQL visibile.

**ADR-004 — Sync sincrona batch.** Contesto: 8 città, una chiamata upstream, pochi secondi. Decisione: `POST /sync` risponde 200 con il riepilogo; niente coda, niente job. Conseguenze: il timeout della function è il limite; se cresce il volume si passa a `202` + polling, che è già documentato come evoluzione.

**ADR-005 — Open-Meteo.** Contesto: serve una fonte gratuita senza attrito per chi clona il repo. Decisione: Open-Meteo, nessuna API key, coordinate multiple in una richiesta. Conseguenze: niente esercizio sulla gestione di una chiave provider; il token di sync copre comunque il tema segreti.

**ADR-006 — Nessuna auth utenti.** Contesto: l'autenticazione sposterebbe il focus e aggiungerebbe un canale browser→Supabase. Decisione: letture pubbliche, sync protetta da token condiviso. Conseguenze: l'app non è multiutente; l'abuso della sync è limitato da token e cooldown, non da quote per utente.

**ADR-007 — Un progetto Sentry.** Contesto: la trace attraversa web e api. Decisione: un progetto, due SDK, tag `service`. Conseguenze: quota condivisa; filtro per servizio tramite tag.

**ADR-008 — `no-store` nella v1.** Contesto: la cache di Next.js è essa stessa un concetto da insegnare, ma non al primo giro. Decisione: letture senza cache, invalidazione esplicita dopo la sync. Conseguenze: più richieste a Render; cold start più visibile; il caching diventa una lezione successiva.

**ADR-009 — Una api cloud.** Contesto: un solo servizio Render gratuito. Decisione: preview Vercel possono puntare alla api di produzione; niente staging. Conseguenze: una sync di preview scrive sul DB di produzione; accettabile per un progetto didattico, da rivalutare con dati reali.

**ADR-011 — Dark mode senza dipendenze.** Contesto: serve un tema scuro coerente con Tailwind, senza introdurre una libreria di theming e senza il lampo bianco al primo paint. Decisione: variante Tailwind basata sulla classe `dark` su `<html>`, script inline nel layout per applicare la preferenza prima del rendering, scelta persistita in `localStorage`, default da `prefers-color-scheme`. Conseguenze: il toggle è un Client Component minimo e l'SSR resta identico per tutti; senza JavaScript resta il tema chiaro.

**ADR-010 — Grafico temperature in SVG lato server.** Contesto: serve mostrare l'andamento orario della temperatura nella pagina città, ma il progetto non elenca librerie di charting e limita i Client Component all'interazione locale. Decisione: il grafico è un SVG generato da un Server Component, senza dipendenze e senza JavaScript client; una tabella `sr-only` espone i valori agli screen reader e l'accessibile nome del grafico usa `aria-label`/`desc`, evitando `<title>` SVG che React 19 sposta nel `<head>`. Conseguenze: nessun bundle aggiuntivo e grafico visibile anche senza JS; niente hover/zoom evoluti, che restano possibili con una libreria client in una lezione successiva.

## Questioni aperte

| Domanda | Default v1 | Evoluzione |
|---|---|---|
| Grafico delle temperature a 48 h? | sì, SVG server-rendered (ADR-010) | storico multi-giorno con client component e libreria leggera |
| Sync periodica? | no | GitHub Actions con cron, non Render cron |
| Autenticazione utenti? | no | Supabase Auth, con impatto sul confine |
| Sync asincrona con `202` + polling? | no | solo se i timeout diventano un problema |
| Ambiente di staging? | no | secondo servizio Render e secondo progetto Supabase |
| Provider meteo alternativo? | no | secondo adapter dietro un'interfaccia comune |
| Dominio personalizzato? | no | domini Vercel/Render gratuiti |

## Come aggiungere un ADR

1. Prendere il primo ID libero (`ADR-010`, ...).
2. Aggiungere la riga al registro con stato `proposed`.
3. Scrivere contesto, decisione e conseguenze in una paragraph breve.
4. Passare a `accepted` solo dopo l'approvazione; una decisione sostituita diventa `superseded by ADR-NNN`.
5. Aggiornare i documenti di specifica toccati dalla decisione.
