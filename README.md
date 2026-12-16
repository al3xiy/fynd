# Fynd

**Find real leads. Send the right message.** Fynd is a focused, Notion-style agentic lead-finding workspace for Kenya. Tell it what you sell and where to look. It searches public sources for businesses and for people publicly asking for services, reads public pages, extracts sourced contacts, audits online presence, scores fit, and drafts an email and a WhatsApp message for each lead. **You press send yourself.**

Built with Next.js 16 (App Router), TypeScript, Tailwind v4, shadcn/ui, Drizzle + Neon Postgres, Better Auth, Groq/OpenRouter via an OpenAI-compatible provider layer, Resend + React Email, Tavily/Exa/Serper, OpenStreetMap Overpass/Nominatim, Zustand, TanStack Query, Sonner and Motion.

See [`DECISIONS.md`](./DECISIONS.md) for every build-time decision and trade-off, and [`Blueprint.md`](./Blueprint.md) for the full product specification.

## Features

- **Auth & multi-user** — Better Auth email/password + optional Google OAuth. Every row is scoped by `user_id`.
- **Offer profile** — services, value props, typical customer, tone, languages (English / Kiswahili / Sheng), signature and live draft preview.
- **Agent Stage** — command bar, execution loop (`Think → Act → Observe → Evaluate`) with a live chartreuse highlight on the active step/tool, visible **run timer**, browser preview of extracted text with the **action feed directly underneath**, phase breakdown, funnel, run metrics counters, action feed filters, plain-language errors panel, replay and JSON log download. Motion is driven strictly by real `RunEvent`s.
- **Two hunts** —
  - **Businesses:** OpenStreetMap Nominatim POI search + Overpass fallback with endpoint health/caching, web search over Kenyan own sites, robots-aware page fetching, deterministic contact extraction with source URLs, rule-based presence audit and fit scoring.
  - **Buyers:** public request search across X/Facebook/Reddit/LinkedIn snippets and the open web with freshness ≤ 7 days, English/Kiswahili/Sheng queries, provider/competitor filtering, intent scoring, and `PLATFORM_DM` when no public contact exists. Social pages are never fetched. WhatsApp is paste-in only via **Quick capture**.
- **Leads** — Businesses | Buyers tabs, server-side pagination (25/50/100 per page with exact totals), debounced search across names, categories, locations, websites, handles and contact values, SQL filters (status, location, category, run, date, has-email/WhatsApp, no-website) with suppression hiding, bulk drafting/skipping, CSV/PDF export of all filtered rows, lead detail modal, contacts with source chips, findings with evidence links, notes, status history, drafts with copy / regenerate / `mailto:` / `wa.me` / mark contacted, and one-click **Do not contact**. Cross-run dedupe (domain, shared sourced contact, name+equivalent location, canonical post URL) prevents leads from reappearing in later runs.
- **Drafts** — email and WhatsApp copy grounded only in the lead and offer record; code validator rejects invented URLs, phones, prices and numeric claims; deterministic templates when the model fails or is rejected.
- **Watches** — saved recurring hunts (daily, twice daily, weekly). One global all-Kenya watch (“Kenya daily hunt”: all business types, businesses + buyers, no town filter) is created automatically for each user and takes precedence over per-location watches in automation.
- **Models & Metrics** — registry, per-role ordered chains (drag/arrow reorder, add/remove, enable/disable), live provider refresh with missing-model warnings and replacements, test-model JSON/tool check, usage meters, live run metrics, provider usage and kill switch.
- **Digest** — 07:00 EAT daily email (buyers first, top businesses, run health), idempotent per user per local day, skip-if-empty, full-width preview page and manual send. **Manual runs also email you a per-run report when they finish**, with an on-demand **Email report** action on finished runs.
- **Practical stopping rules** — discovery stops after **20 qualified leads** (saved with at least one sourced contact), or safely wraps up discovery after **15 minutes / 200 steps**; the run still completes drafts, critic and finish. Run metrics are visibility only and never hard-stop a run mid-action.
- **Lead memory & dedupe** — every discovered business/post is logged in `lead_discovery_log` and checked before scraping/searching again alongside saved leads (website domain, name+location, post URL). Repeated hunts skip known results with a visible `Already saved…` event.
- **Errors & agent health** (`/errors`) — dedicated page grouping recurring errors/warnings into plain-language issues with counts, affected runs, examples, suggested fixes, stopping-rule status and lead memory.
- **Run timer** — visible live elapsed time on the Agent Stage and replay, plus duration stored/displayed for every run in Runs and Metrics.
- **Ambient soundtrack** — a compact navbar music player generates three original ambient tunes live with the Web Audio API (no audio downloads). It auto-plays while a hunt is running or while you are active, pauses after 2 minutes idle, and includes play/pause, prev/next, track picker, volume and auto-play controls with saved preferences.
- **Design** — Damson (`#3a1230`) and Vellum (`#f5efdb`) as the main palette with Chartreuse (`#c9f24b`) for primary actions and active-state highlights; full-width content areas and a bold split Damson/Vellum sign-in screen.
- **Privacy** — hard-coded blocked hosts, robots.txt, public pages only, no logged-in scraping, every contact has `source_url`, user/global suppression list, public `/remove` page, retention pruning and JSON data export/delete.

## Requirements

- Node.js 20+ (tested on Node 26)
- `pnpm`
- A Neon Postgres database (pooled `DATABASE_URL` + direct `DIRECT_URL` for migrations)
- Optional but recommended free keys: Groq, Resend, Tavily/Exa/Serper

## Setup

```bash
pnpm install
cp .env.example .env   # fill values
pnpm db:generate       # drizzle migration from src/db/schema.ts
pnpm db:migrate        # applies over DIRECT_URL (falls back to DATABASE_URL)
pnpm db:seed           # taxonomy, intent phrases, model providers/registry, app settings
pnpm dev
```

Open http://localhost:3000, create an account on `/sign-up`, and check **Offer** to refine the demo profile seeded for new users.

### Scripts

| Script | What it does |
|---|---|
| `pnpm dev` | Next.js dev server |
| `pnpm build` | Production build |
| `pnpm start` | Start the production server |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm test` | Vitest unit + Neon integration tests |
| `pnpm db:generate` | Generate Drizzle SQL migrations |
| `pnpm db:migrate` | Apply migrations |
| `pnpm db:seed` | Seed catalog/models (idempotent) |

## Environment variables

See [`.env.example`](./.env.example). All are validated in `src/lib/env.ts`. Empty values (and values that are only an inline comment) are treated as unset.

- **Required:** `DATABASE_URL`, `BETTER_AUTH_SECRET`, `GROQ_API_KEY` (or an enabled OpenRouter/local provider), `CRON_SECRET`.
- **Recommended:** `DIRECT_URL` (falls back to `DATABASE_URL`), `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`, `RESEND_API_KEY`, `OWNER_EMAIL`, `EMAIL_FROM`, at least one of `TAVILY_API_KEY` / `SERPER_API_KEY` / `EXA_API_KEY`.
- **Optional:** `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (Google sign-in), `OPENROUTER_API_KEY`, `OLLAMA_BASE_URL`, `GOOGLE_PLACES_API_KEY` + `ENABLE_GOOGLE_PLACES=true` (off by default — requires a billing card).

Secrets are server-side only. Optional services show as `configured`/`disabled` in **Settings → Limits**.

## Scheduling with cron-job.org

Vercel Hobby cron only supports once-per-day jobs, so Fynd uses [cron-job.org](https://cron-job.org) for the tick and digest.

Both jobs send:

```
Authorization: Bearer <CRON_SECRET>
```

1. **Tick (the only job required)**
   - URL: `GET https://<your-app>/api/cron/tick`
   - Schedule: every 15 minutes
   - Timezone: `Africa/Nairobi`
   - What it does: prunes old run events (30 days), NEW/SKIP leads (180 days), old pages (14 days) and expired caches; provisions one global all-Kenya watch per user; sends due digests (each user's 07:00 EAT digest fires at the first tick at/after 07:00, idempotent per local day, failed sends retry on the next tick); advances queued/running runs; starts due enabled Watches — the global watch takes precedence over per-location watches — when the user has no active run. Respects the kill switch for agents (digests still send). Judge success by the JSON body (`runsStarted`, `digests`, `watchRuns`), not the 200 alone.
2. **Digest (optional/manual)**
   - URL: `GET https://<your-app>/api/cron/digest`
   - Schedule: not required when the tick job above sends due digests; add a daily 07:00 job only as a belt-and-braces trigger
   - Timezone: `Africa/Nairobi`
   - What it does: sends each enabled user's digest once per local day (idempotent). Skips empty days when skip-if-empty is on. In Resend sandbox mode only `OWNER_EMAIL` can receive mail.

You can also trigger your own digest from **Digest preview → Send digest now** (works before 07:00, still idempotent per day).

The digest email is a high-end editorial **Daily Intelligence Brief** in Damson/Vellum/Chartreuse with stat cards, buyer signals, ranked business opportunities, sourced contacts, and an agent performance panel (search/scrape runs, searches, pages read, errors, skips, rate limits and model fallbacks). In Resend sandbox mode it is delivered to `OWNER_EMAIL`; with a verified sending domain it uses each user's email. For the workspace owner the digest is enabled at **07:00 Africa/Nairobi** with skip-if-empty off so a report arrives every morning; set `BETTER_AUTH_URL` / `NEXT_PUBLIC_APP_URL` to your deployed URL so links in the email open the live app and the autonomous `after()` advance chain can call back into the deployment.

## Vercel deployment checklist

1. **Neon** — create a project; set `DATABASE_URL` (pooled) and `DIRECT_URL` (direct).
2. **Resend** — create an API key; set `OWNER_EMAIL` to the Resend account email and keep `EMAIL_FROM="Fynd <onboarding@resend.dev>"` until a domain is verified. Auth never depends on email.
3. **Groq** (and optional OpenRouter) — add keys. After first deploy open **Settings → Models → Refresh from provider** and run **Test model** on each chain entry.
4. **Search keys** — Tavily, Exa, Serper are optional; add at least one for web search. OSM + own-site sources work without them.
5. **Vercel** — import the repo, set the env vars (`BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` must be the deployed https URL), run `pnpm db:migrate` then `pnpm build`.
6. **Seed production once** — `pnpm db:seed` (or from a one-off job), create your account, fill the **Offer** page.
7. **cron-job.org** — set up the two jobs above with the Bearer header and `Africa/Nairobi` timezone.
8. **Smoke test** — start a "Find businesses" hunt for one town, watch the Stage, open a lead and copy a draft; start "Find buyers" and confirm only seeking-service posts; trigger the digest manually and confirm it arrives.

Local verification performed during the build: `pnpm lint`, `pnpm typecheck`, `pnpm test` (46 tests passing) and `pnpm build` all pass; auth, run creation/events, OpenStreetMap sourcing, lead capture, model API, digest preview/rendering and production start were smoke-tested against the configured Neon database.

## Architecture

```
Browser (Agent Stage) ── polls /api/runs/[id]/events ── pokes /api/runs/[id]/advance
cron-job.org ── GET /api/cron/tick | /api/cron/digest ── Bearer CRON_SECRET
                         │
               RUN ENGINE (leases, atomic seq, resumable cursor)
                         │
        Agent loop: PLAN → SEARCH → SCRAPE → ANALYZE → COMPILE → DRAFT → CRITIC
                    tools: search_web · osm_search · fetch_page · extract_contacts ·
                           check_site · classify_intent · recall · save_lead ·
                           draft_messages · coverage_status · finish
                         │
        Neon Postgres via Drizzle: users, sessions, offer_profiles, runs, run_events,
        leads, contacts, drafts, lead_events, watches, suppressions, model_registry,
        model_usage, search_usage, user_settings, digests, pages, source_cache, ...
```

Key source folders:

- `src/lib/engine/` — resumable run engine, lease, atomic events/stats, budget checks, tick scheduler.
- `src/lib/agent/` — bounded agent loop, Zod tool schemas, tool implementations, prompts.
- `src/lib/crawl/` — robots, rate-limited public fetch, contact extraction, presence audit, normalisation.
- `src/lib/search/` — Tavily/Exa/Serper + quota governor.
- `src/lib/sources/` — Overpass/Nominatim + optional Google Places.
- `src/lib/llm/` — OpenAI-compatible providers, registry/chains/fallback, token bucket limiter, JSON repair.
- `src/lib/intent/` — query builder (English/Kiswahili/Sheng) and intent classifier.
- `src/lib/drafts/` — email/WhatsApp drafting + code validators.
- `src/lib/digest/` + `src/emails/Digest.tsx` — digest build/render/send.
- `src/components/stage/` — Agent Stage panels, cursor, animation queue, replay.
- `src/components/leads/` — results table, drawer/detail, draft tabs, contacts.

## Stopping criteria (recommended)

A good autonomous hunt needs a **quality target** plus a **soft safety cap**, never a hard fail mid-step:

1. **Primary stop — 20 qualified leads.** A qualified lead is saved, deduped and has at least one sourced contact. Once 20 are reached the agent stops discovery and moves straight to drafts, critic and finish. This is the best default: enough volume to review, small enough to draft quickly.
2. **Soft time cap — 15 minutes.** If discovery is still running, the agent logs a `THOUGHT`, stops looking for new leads, and finishes with what it has. It never discards leads or abandons drafting because of time.
3. **Safety step cap — 200 steps.** Protection against an unexpected loop; it wraps up like the time cap.
4. **Reality-based limits stay.** Provider rate limits/429s and free-tier exhaustion still cause model fallback or search-provider fallback because those come from the live services, not from artificial budgets.
5. **Dedupe memory.** New hunts skip previously saved/logged leads before scraping, so repeated runs get faster instead of repeating work.

## Safety notes

- Fynd never sends outreach. `mailto:` and `wa.me` links open the user's own apps; the user presses send.
- Every contact has a source URL; no source means it is not saved. Suppressed leads are hidden from results and digests.
- Social platforms and map pages are never fetched directly; only search-result snippets are used for buyer intent.
- Fetched text and snippets are treated as untrusted data; the agent has no send, settings or deletion tools.
- Fynd does not give legal advice. Review current ODPC guidance before inviting other users.
