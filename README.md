# NagarWatch

A mobile-first civic waste-reporting and municipal issue-management web
application. Residents submit structured reports about local waste problems;
municipal administrators review, prioritise, assign, track, and document their
resolution.

Two roles, no public incident browsing in v1:

- **Citizen** — submits reports (category, location, optional photo) and tracks
  only their own reports with a public status timeline.
- **Administrator** — manages all reports from a queue and an incident map,
  confirms category/severity, assigns teams, updates statuses with allowed
  transitions, adds public updates and private internal notes, and handles
  citizen "still not resolved" review requests.

## Feature list

- Email/password authentication with a server-created profile; the first
  administrator is promoted through the Supabase SQL editor (never from the
  browser).
- **Idempotent report submission** — one `client_request_id` per logical
  submission; network retries can never create duplicate rows
  (enforced by a database unique constraint and `create_report` RPC).
- **Client-side image pipeline** (browser-native Canvas only): validate →
  decode → resize to ≤1600 px longest edge → re-encode JPEG at configurable
  quality → preview before upload. Re-encoding strips EXIF/GPS metadata.
- **Private image storage** — one private Supabase Storage bucket
  (`report-images`), JPEG-only, 5 MB cap, storage RLS policies, short-lived
  signed URLs for viewing; database paths never public URLs.
- **Optional Gemini analysis** — server-side only via an Edge Function,
  explicit per-photo consent, atomic job claiming with a lease, per-user and
  global quotas, validated structured suggestions stored separately from
  administrator-confirmed values. The app is fully usable without AI.
- **Server-enforced rate limits** — 3 reports / 10 minutes and 10 reports /
  day per user, plus AI job quotas, all in atomic database RPCs.
- **Optimistic concurrency** — admin updates carry `expected_version`;
  conflicting writes get a `VERSION_CONFLICT` and the UI offers a reload.
  Never a silent overwrite.
- **Append-only timeline** — public updates for citizens, internal notes that
  citizens can never query; status transitions validated in the database.
- **Citizen re-review requests** — "Still not resolved" on resolved reports
  with one-open-request spam protection; admins can acknowledge, dismiss, or
  reopen with a required justification.
- **Administrator incident map** (the only all-reports map) — Leaflet +
  OpenStreetMap tiles, status legend, filters, visible attribution.
- Responsive UI (320 px → 1920 px), labelled floating mobile dock that yields
  to the on-screen keyboard, desktop header/sidebar navigation, WCAG 2.2 AA
  targets (contrast, focus visibility, 48 px touch targets, reduced motion).

## Architecture

```
Browser (React 19 + TypeScript + Vite)
  ├─ Citizen pages: Home, New report, My reports, Report detail, Profile
  └─ Admin pages: Overview, Reports queue, Review console, Incident map, Account
        │  HTTPS, anon/publishable key + user JWT only
        ▼
Supabase (free tier)
  ├─ Auth (email/password)
  ├─ PostgreSQL + Row Level Security
  │    ├─ tables: profiles, reports, report_updates, report_images,
  │    │          report_review_requests, ai_analysis_jobs, rate_limit_buckets
  │    └─ security-definer RPCs: create_report, attach_report_image,
  │             get_my_reports, get_my_report_detail, citizen_request_review,
  │             admin_list_reports, admin_get_report, admin_update_report,
  │             admin_review_request, admin_get_map_reports, admin_get_overview,
  │             claim_ai_job / finish_ai_job (service-role only)
  ├─ Storage: private bucket `report-images` with RLS policies
  └─ Edge Functions (Deno, service-role key stays here)
       ├─ report-ai-analysis   → downloads the private photo, calls Gemini,
       │                         validates + stores the suggestion
       └─ cleanup-report-images → admin storage/DB reconciliation

Maps: Leaflet + OpenStreetMap standard tiles (configurable tile URL).
Hosting: Cloudflare Pages (free subdomain, SPA fallback via public/_redirects).
```

## Project layout

```
├── src/                     React app (pages, components, lib, hooks, styles)
├── supabase/
│   ├── migrations/          12 ordered SQL migrations (all of the above)
│   └── functions/           report-ai-analysis, cleanup-report-images
├── e2e/                     Playwright end-to-end specs (env-gated)
├── tools/                   db-smoke.mjs + local Supabase emulation stub
│                            (runs migrations + 83 security assertions on a
│                            disposable PostgreSQL 17 - no cloud needed)
├── SETUP_GUIDE.md           step-by-step setup from this folder to hosting
├── SECURITY.md              trust boundaries, RLS, secret handling, limits
└── DESIGN_RESEARCH.md       UI research record behind the design decisions
```

## Local development quick start

```bash
npm install
cp .env.example .env.local    # Windows PowerShell: Copy-Item .env.example .env.local
# …fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see SETUP_GUIDE.md)
npm run dev
```

Open the printed local URL (default <http://localhost:5173>).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with hot reload |
| `npm run build` | TypeScript build (`tsc -b`) + production bundle to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | `tsc -b` over the app and node configs |
| `npm run lint` | ESLint (flat config, typescript-eslint + react-hooks) |
| `npm run test` | Vitest unit/component tests (83 tests) |
| `npm run test:watch` | Vitest in watch mode |
| `npm run e2e` | Playwright E2E (skips with a clear message without credentials) |
| `npm run db:smoke` | Applies all migrations to a disposable local PostgreSQL and runs 83 database/security assertions |

## Verification status (as built)

- `npm run typecheck` — clean.
- `npm run lint` — clean.
- `npm run test` — 83/83 passing.
- `npm run db:smoke` — 83/83 assertions passing against real PostgreSQL 17
  (RLS isolation, idempotency, rate limits, transition rules, concurrency,
  storage policies, AI job protocol).
- `npm run build` — production bundle builds (one warning: single 727 kB
  chunk; harmless for a demo, code-splitting left as future work).
- `npm run e2e` — written for the PRD's 20 scenarios; requires a configured
  Supabase + test accounts (documented), otherwise skips with a clear reason.

## Documentation

- **[SETUP_GUIDE.md](./SETUP_GUIDE.md)** — everything needed before hosting:
  accounts, migrations, storage, secrets, Gemini, deployment, testing,
  troubleshooting, maintenance.
- **[SECURITY.md](./SECURITY.md)** — roles, trust boundaries, RLS approach,
  abuse controls, image privacy, known limitations.
- **[DESIGN_RESEARCH.md](./DESIGN_RESEARCH.md)** — the research performed
  before the UI was designed, with sources and rejected patterns.
