---
id: SPEC-LESSONS
title: Mappa didattica
status: draft
version: 0.4
updated: 2026-12-10
audience: [human, llm]
---

# 08 — Mappa didattica

## Come usarla

Ogni lezione collega un concetto a un punto preciso del sistema e a un esercizio verificabile. L'ordine è quello dei milestone; un esercizio per volta, osservando l'effetto prima di passare al successivo.

## Lezioni

| ID | Concetto | Dove | Esercizio | Cosa osservare |
|---|---|---|---|---|
| LRN-001 | BFF e confini | `web/src/lib/api.ts` | apri `/` con DevTools → Network | nessuna richiesta al dominio Render: parla solo il server |
| LRN-002 | Segreti server-only | `06-deploy.md` | aggiungi `SYNC_TOKEN` come `NEXT_PUBLIC_` e builda | il token compare nel bundle; rimuovilo subito |
| LRN-003 | Schema e indici | `02-dati.md` | `EXPLAIN` sul filtro città + intervallo | uso dell'indice della chiave unica, non seq scan |
| LRN-004 | Upsert e idempotenza | `app/services/sync_service.py` | sincronizza due volte e conta le righe | conteggio invariato, `fetched_at` aggiornato |
| LRN-005 | Contratto HTTP | `/docs` | chiama `/observations` con `from` dopo `to` | `422` con envelope e campo `details` |
| LRN-006 | RSC e no-JS | `FiltersForm` | disabilita JavaScript e filtra | i filtri funzionano: sono un form GET |
| LRN-007 | Cache e revalidate | `app/actions/sync.ts` | commenta `revalidatePath` e sincronizza | la tabella resta vecchia finché non ricarichi |
| LRN-008 | Cold start | Render | attendi 15 min, apri `/` | banner "backend in avvio"; il retry riesce |
| LRN-009 | Pooler e IPv6 | `06-deploy.md` | usa l'host diretto Supabase | connessione fallita; torna al session pooler |
| LRN-010 | Trace distribuita | Sentry | in locale, "Genera errore API" da `/stack` | due eventi, una trace, span web + api + http |
| LRN-011 | Degradazione | `/` e `/stack` | spegni il servizio Render | shell e banner su `/`, card isolate su `/stack` |
| LRN-012 | Timezone | risposta API vs tabella | confronta `observed_at` UTC e ora mostrata | differenza di +1 h in inverno |
| LRN-013 | Cooldown e token | `POST /sync` | due click ravvicinati | il secondo produce `429` gestito dalla UI |
| LRN-014 | Filtro SQL vs JS | tabella | ispeziona l'HTML della pagina | le righe sono già filtrate dal server |
| LRN-015 | Error tracking | Sentry | apri un evento e leggi breadcrumb e tag | `service`, `environment`, release = commit |
| LRN-016 | SVG server-rendered | `web/src/components/TemperatureChart.tsx` | disabilita JavaScript e apri `/locations/roma` | il grafico resta visibile: nessun bundle client aggiunto |
| LRN-017 | Tema senza flash | `web/src/app/layout.tsx` | salva il tema scuro, ricarica e osserva il primo paint | la classe `dark` è già presente: nessun lampo bianco |

## Milestone

| # | Obiettivo | Fatto quando |
|---|---|---|
| 1 | Locale | DB Docker, seed, api su `:8000`, web su `:3000`, sync e filtri funzionano |
| 2 | Supabase | schema e seed sul DB gestito; api locale punta al pooler |
| 3 | Render | `/health` e `/stats` verdi da internet |
| 4 | Vercel | `/` e sync funzionano dalla URL pubblica |
| 5 | Sentry | errore volontario visibile con trace tra i due servizi |
| 6 | Docs | `docs/` racconta il percorso e gli esercizi sono riproducibili |

## Domande di verifica

1. Perché il browser non chiama FastAPI? — Perché il server Next.js fa da BFF: niente CORS, nessun segreto nel client, DB irraggiungibile dal browser.
2. Perché upsert invece di insert? — La sync può ripetersi: la chiave unica rende l'operazione idempotente.
3. Perché la sync non cancella mai righe? — Un guasto upstream non deve distruggere lo storico; l'assenza di dati non è un dato.
4. Cosa succede se Render è addormentato? — Primo request lento (30–60 s); le letture vanno in timeout a 55 s e mostrano un banner con retry, la sync ha 60 s.
5. perché il DB non è solo una cache? — Accumula storia oltre la finestra mobile dell'API gratuita e conserva l'esito delle sync.
6. Perché il session pooler? — È IPv4 e gestisce le connessioni; il transaction pooler richiederebbe di disabilitare i prepared statement.
7. Perché `revalidatePath` dopo la sync? — Le pagine sono server-rendered e la cache va invalidata esplicitamente.
8. Perché un solo progetto Sentry? — La trace attraversa i due servizi; un progetto unico semplifica correlazione e quota.
