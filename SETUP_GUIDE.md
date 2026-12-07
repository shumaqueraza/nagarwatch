# NagarWatch — Setup Guide

This guide is for the **generated project folder you are holding right now**.
You do not need to clone any repository — everything (code, migrations, Edge
Functions, tests, docs) is in this folder. Follow the sections in order.

Every step is marked:

- **[AUTOMATIC]** — already done by the generated code; you only verify.
- **[MANUAL]** — you must do this yourself (creating accounts, pasting keys).
- **[AUTOMATIC once configured]** — a script does it after you supply values.

Verified free-tier facts recorded during the build (checked 2026-12-06):

| Provider | Verified facts | Official source |
| --- | --- | --- |
| Supabase Free | 2 active projects; 500 MB database; 5 GB egress + 5 GB cached; 1 GB file storage (50 MB/file max); 500k edge-function invocations; 50k monthly active users; projects **pause after ~1 week of inactivity**; **no automatic backups** on Free | <https://supabase.com/pricing> |
| Supabase Edge Functions | 256 MB memory, 2 s CPU per worker, 150 s wall clock on Free, 20 MB bundle via CLI, 100 secrets per project | <https://supabase.com/docs/guides/functions/limits> |
| Gemini API | A free tier exists; on the free tier **Google may use submitted content to improve its products**; exact model list and rate limits change — check AI Studio for the model you configure. The app's model is configurable (`GEMINI_MODEL`). | <https://aistudio.google.com/docs/pricing> |
| Cloudflare Pages Free | 500 builds/month, 20-minute build timeout, 20,000 files, 25 MiB/file, unlimited static requests, Functions follow Workers limits | <https://developers.cloudflare.com/pages/platform/limits/> |
| OpenStreetMap tiles | Free, best-effort, **no SLA**; bulk downloading prohibited; visible attribution required; use exactly `https://tile.openstreetmap.org/{z}/{x}/{y}.png` | <https://operations.osmfoundation.org/policies/tiles/> |

Free tiers are finite, account-specific, and change over time — none of this
is an unlimited-production guarantee. Quota exhaustion degrades gracefully:
AI analysis stops, everything else keeps working.

---

## L1. What you need before starting

### Software (installed on your machine)

| Requirement | Tested with | Notes |
| --- | --- | --- |
| Node.js LTS | **Node 24 LTS** (`.nvmrc` = 24). Vite 8 needs ≥ 20.19, so Node 26.7.0 with npm 11.19.0 on Windows 11 also satisfies the requirement. | <https://nodejs.org> |
| npm | 11.x (ships with Node) | |
| Git | 2.47 | Optional — only if you want version control / Cloudflare Git deploys |
| Supabase CLI | v2.x | Optional but recommended — used for migrations + Edge Function deployment. <https://supabase.com/docs/guides/local-development/cli/getting-started> |

### Provider accounts to create

1. **Supabase** (free) — database, auth, storage. No payment method required
   to create a project. <https://supabase.com>
2. **Google AI Studio** (free) — one Gemini API key. Requires a Google
   account; no payment method required. <https://aistudio.google.com>
3. **Cloudflare** (free) — frontend hosting. No payment method required.
   <https://dash.cloudflare.com/sign-up>

No other services are used. No paid APIs, no paid image/CDN services, no
paid maps, no CAPTCHA service (Turnstile was deliberately **not**
implemented; see SECURITY.md "Known limitations").

---

## L2. Run the generated project locally (before any cloud setup)

The app builds and serves immediately; pages requiring the backend show a
clear configuration error until L3 is done.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Windows PowerShell: `Copy-Item .env.example .env.local`

Open <http://localhost:5173> (the URL Vite prints). Useful local commands:

```bash
npm run typecheck   # tsc over the whole project
npm run lint        # eslint
npm run test        # 83 unit/component tests (no backend needed)
npm run db:smoke    # optional: verifies all migrations against a disposable
                    # local PostgreSQL 17 (bundled binaries; no cloud, no psql)
npm run build       # production build to dist/
```

`npm run db:smoke` is **[AUTOMATIC]** — it needs only `npm install`. The
platform-specific PostgreSQL packages are `optionalDependencies`, so the same
`npm install` works on Windows, Linux and macOS (no `--force` needed) and the
smoke test picks the binaries for the current OS/architecture.

Visual QA without a backend: `npm run build && node tools/qa-shots.mjs`
mocks the Supabase API and screenshots every route across the viewport
matrix (320/390/768/844-landscape/1366/1920) into `tools/qa-shots/`.

### One-click demo accounts (evaluation only) **[AUTOMATIC once created]**

The sign-in page can show two ordinary demo accounts:

- **Demo citizen** — report a problem, follow its timeline, ask for a
  re-review.
- **Demo administrator** — triage the queue, assign a crew, resolve reports,
  open the incident map. It is an **ordinary** administrator and **cannot**
  change any account role (the database rejects the attempt anyway).

Create them through the normal signup flow (so they are ordinary accounts),
then point the app at them with optional public variables in `.env.local`:

```ini
# VITE_DEMO_LOGIN=true
# VITE_DEMO_CITIZEN_EMAIL=demo.citizen@nagarwatch.app
# VITE_DEMO_CITIZEN_PASSWORD=change-me
# VITE_DEMO_ADMIN_EMAIL=demo.admin@nagarwatch.app
# VITE_DEMO_ADMIN_PASSWORD=change-me
```

Set `VITE_DEMO_LOGIN=false` for a real municipal deployment: the panel and
the credentials disappear from the interface. Never point this at real
citizen or municipal accounts.

---

## L3. Create and configure Supabase

### 3.1 Create the project **[MANUAL]**

1. Sign up at <https://supabase.com> and click **New project**.
2. Choose any name (e.g. `nagarwatch`), set a database password (store it),
   pick a region near your users. The **Free** plan is preselected — you do
   not need a payment method.
3. Wait for provisioning (a couple of minutes).

### 3.2 Collect the public keys **[MANUAL]**

In **Project Settings → API**:

- **Project URL** → this is `VITE_SUPABASE_URL`
- **anon / publishable key** → this is `VITE_SUPABASE_ANON_KEY`

These two values are public by design (they ship in the browser bundle of
every Supabase app). Put them in `.env.local`:

```ini
VITE_SUPABASE_URL=https://YOUR-PROJECT-ref.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...your-anon-key...
```

The **service-role secret key** on the same page is DIFFERENT: it bypasses
all security. Never put it in `.env.local`, never commit it, never prefix it
with `VITE_`. It will only be stored as an Edge Function secret (L4.3).

Restart `npm run dev` after editing `.env.local`.

### 3.3 Apply the migrations — choose one workflow

All migrations live in `supabase/migrations/` and run in filename order:

```
20261206000000_init.sql                     extensions + baseline privileges
20261206000001_profiles.sql                 profiles, is_admin(), error helper, triggers
20261206000002_reports.sql                  reports table + indexes + RLS
20261206000003_report_updates.sql           append-only timeline + RLS
20261206000004_report_images.sql            image metadata (MIME, size, dimensions, owner)
20261206000005_report_review_requests.sql   re-review requests + spam guard
20261206000006_ai_analysis_jobs.sql         one AI job per report + RLS
20261206000007_rate_limit_buckets.sql       rate-limit state + atomic limiter
20261206000010_functions_core.sql           create_report, attach_report_image, …
20261206000011_functions_admin.sql          admin_* RPCs (queue, review, map, overview)
20261206000012_functions_ai.sql             claim_ai_job / finish_ai_job (service-role)
20261206000013_storage.sql                  private bucket + storage RLS policies
20261206000014_admin_roles.sql             admin role management RPCs + elevation guard
20261207000015_super_admin.sql             super-admin hierarchy, role audit, immutable super admin
20261207000016_admin_delete_report.sql    admin-only report deletion with cascade + gates
20261207000015_super_admin.sql             super-admin hierarchy, role audit, immutable super admin
```

**Option A — Supabase CLI [AUTOMATIC once linked]:**

```bash
npx supabase login                 # opens a browser to authorize
npx supabase link --project-ref YOUR-PROJECT-REF   # ref is in the project URL
npx supabase db push               # applies every migration in order
```

**Option B — Dashboard SQL editor [MANUAL]:**

Open **SQL Editor** in the Supabase dashboard, paste the content of each
migration file **in the order listed above**, and run each one. All 16 files
have been verified to apply cleanly, in order, on PostgreSQL 17 (the same
engine Supabase runs).

Verify afterwards **[MANUAL]** — in SQL Editor run:

```sql
select tablename, rowsecurity from pg_tables
where schemaname = 'public' order by tablename;
```

Every listed table must show `rowsecurity = true`
(`rate_limit_buckets` has RLS enabled and additionally no grants at all).

### 3.4 Storage bucket and policies **[AUTOMATIC via migration]**

Migration `20261206000013_storage.sql` creates the **private** bucket
`report-images` (never public) with `file_size_limit = 5242880` (5 MB) and
`allowed_mime_types = {'image/jpeg'}`, and attaches the storage RLS policies
(citizens: own folder only; admins: all, plus resolution-photo uploads).
Verify in **Storage** in the dashboard: the bucket exists, the globe/public
icon is OFF, and the four policies appear under its **Policies** tab.

The deterministic object layout is:

```
report-images/{user_id}/{report_id}/before.jpg   (citizen photo)
report-images/{user_id}/{report_id}/after.jpg    (admin resolution photo)
```

### 3.5 Auth settings **[MANUAL]**

In **Authentication → Providers**: Email provider is on by default.

In **Authentication → URL Configuration**:

- **Site URL**: `http://localhost:5173` for now.
- **Redirect URLs**: add `http://localhost:5173/**`.
- After deploying (L7), add your production URL (e.g.
  `https://YOUR-PROJECT.pages.dev/**`) too.

In **Authentication → Sign In / Up**: for a quick local start you may disable
**Confirm email**. For anything public-facing, keep email confirmation ON —
Supabase's built-in email sender works on Free with strict hourly limits
(Supabase branding on the emails cannot be removed on Free).

### 3.6 Bootstrap the Super Admin (owner) **[MANUAL — secure procedure]**

1. Open the app and **Sign up** normally with the email that will be the owner
   (e.g. `owner@example.com`). Every new account is a `citizen` — there is no
   self-service elevation anywhere in the code.
2. In the Supabase dashboard open **SQL Editor** and run (runs with table-owner
   privileges and no JWT identity — exactly the context the design expects):

   ```sql
   update public.profiles
   set role = 'super_admin'
   where id = (select id from auth.users where email = 'owner@example.com');

   -- verify
   select email, role from public.profiles where role = 'super_admin';
   ```

3. Sign in as that account: **Access control** (admin → Account) is now
   available. Only a super admin can appoint or remove ordinary
   administrators — and super admin accounts are immutable through the app
   (revoking/transferring is the same SQL-editor path, documented in
   `SECURITY.md`). Every in-app role change is written to `public.role_audit`.

This is the only supported path. Role changes are blocked at three levels for
regular clients: no column-level grant on `role`, the `profiles_protect_role`
trigger (now super-admin-only), and RLS. Never expose the service-role key in
the browser to "promote" users. Applies once migration
`20261207000015_super_admin.sql` has run (it is part of the ordered set).

---

## L4. Configure Gemini (optional feature)

### 4.1 Get an API key **[MANUAL]**

1. Sign in at <https://aistudio.google.com> with a Google account.
2. Click **Get API key → Create API key** (choose or create a project). This
   is free and needs no payment method.
3. Copy the key. **[AUTOMATIC once set]** — the app only ever reads it
   server-side.

### 4.2 Which model does the code use? **[AUTOMATIC + configurable]**

`supabase/functions/report-ai-analysis/index.ts` sends requests to
`https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`
with a structured JSON response schema. The model id comes from the
`GEMINI_MODEL` Edge Function secret and defaults to
**`gemini-3.5-flash-lite`**. If Google retires a model or your account has a
different default, change **only** the secret — no code change is needed:

```bash
npx supabase secrets set GEMINI_MODEL=gemini-3.6-flash
```

**Why Flash-Lite.** Free-tier daily request limits (RPD) are the binding
constraint for a voluntary add-on, and Google retired the per-model RPD table
from its docs on 2026-12-07, pointing developers at the AI Studio rate-limit
console instead (<https://ai.google.dev/gemini-api/docs/rate-limits>).
Dated third-party readings of unbilled projects put the **Flash-Lite family at
roughly 500 requests/day and 15 RPM**, roughly **25× the ~20 requests/day**
measured for the Flash family (`gemini-3.8-flash`, `gemini-3.6-flash`,
`gemini-3.5-flash`). The 2.5 generation is closed to new keys (a fresh key gets
404 with "no longer available to new users"). Treat these figures as dated
readings, not a vendor guarantee — check your own console.

Check the current free-tier model list and your project's limits at
<https://aistudio.google.com/rate-limit> (models and quotas change; the
page as verified on 2026-12-06 confirms a free tier exists and that free-tier
content may be used to improve Google products).

### 4.3 Set the Edge Function secrets **[MANUAL]**

```bash
npx supabase login
npx supabase link --project-ref YOUR-PROJECT-REF

# Required for AI analysis:
npx supabase secrets set GEMINI_API_KEY=AIza...your-key...

# Optional overrides (defaults shown):
npx supabase secrets set GEMINI_MODEL=gemini-3.5-flash-lite
npx supabase secrets set AI_USER_HOURLY=5
npx supabase secrets set AI_USER_DAILY=20
npx supabase secrets set AI_GLOBAL_DAILY=200
npx supabase secrets set AI_LEASE_SECONDS=180
npx supabase secrets set AI_MAX_ATTEMPTS=3
```

Keep `AI_GLOBAL_DAILY` comfortably **below** the verified provider quota for
your model. `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected into
functions by the platform automatically — never set them yourself, and never
place them in any `VITE_` variable.

### 4.4 Deploy the Edge Functions **[AUTOMATIC once linked]**

```bash
npx supabase functions deploy report-ai-analysis
npx supabase functions deploy cleanup-report-images
```

`supabase/config.toml` sets `verify_jwt = false` for these functions: JWT
verification happens **inside** each function (so CORS preflights work and
anonymous callers get structured JSON 401s). Every request still requires a
valid Supabase access token, and `cleanup-report-images` additionally
requires the caller to hold the `admin` role.

### 4.5 Consent, privacy, and quota behaviour **[AUTOMATIC]**

- The photo is never sent to Gemini by the browser. The Edge Function
  downloads it from the private bucket and sends **only image bytes + a
  static instruction** — never the user's email, name, coordinates, or
  report id.
- The consent checkbox (never pre-checked, separate step) explains that on
  the Gemini free tier Google may use submitted content to improve its
  products, and that analysis is optional.
- The consent timestamp is stored on the report (`reports.ai_consent_at`).
- Suggestions are stored separately (`reports.ai_*` columns + job result)
  and always labeled "Unverified suggestion". AI never sets status, never
  rejects, never assigns teams.
- One analysis job per report (`UNIQUE`), atomic claim/lease so concurrent
  requests never double-call Gemini, and per-user (5/h, 20/day) plus global
  (200/day) quotas enforced in the database.
- When Gemini is unavailable or exhausted, submission and admin review work
  exactly as before; the panel shows a plain-language message.

---

## L5. Optional bot protection

**Not implemented in this build — no configuration steps exist or are
needed.** The PRD allows Turnstile to be optional; the app instead relies on
server-side rate limits, idempotency keys, and (optionally) email
confirmation. If you later add Turnstile (free, <https://developers.cloudflare.com/turnstile/>),
verify tokens **server-side** in an Edge Function — never trust a
client-side checkbox.

---

## L6. Configure map behaviour

- **[AUTOMATIC]** Maps are Leaflet + OpenStreetMap. The tile URL is
  configurable via `VITE_MAP_TILE_URL` in `.env.local` (default
  `https://tile.openstreetmap.org/{z}/{x}/{y}.png`); the attribution
  `© OpenStreetMap contributors` is rendered visibly by Leaflet's attribution
  control on every map, with a link to the copyright page.
- The initial map view is configurable via `VITE_DEFAULT_MAP_LAT`,
  `VITE_DEFAULT_MAP_LNG`, `VITE_DEFAULT_MAP_ZOOM` (default: centre of India,
  zoom 5).
- **[MANUAL]** Read the tile usage policy: <https://operations.osmfoundation.org/policies/tiles/>.
  Normal interactive use is fine; bulk downloading, offline tile packs, and
  scraping are prohibited. Do not proxy tiles through Edge Functions.
- OSM data is free, but the standard tile server is capacity-limited,
  best-effort, and has **no SLA**. For heavy production traffic, switch
  `VITE_MAP_TILE_URL` to a self-hosted or commercial-free-tier tile source —
  the map components read the URL from configuration.
- Location permission is optional: "Use my location" is only triggered by an
  explicit button press, and denied permission falls back to manual pin
  placement on the map (tap/click to place — no dragging required).

---

## L7. Deploy the frontend (Cloudflare Pages)

### 7.1 Create the project **[MANUAL]**

Direct-upload route (no Git needed):

1. Run `npm run build` (produces `dist/`).
2. In the Cloudflare dashboard: **Workers & Pages → Create → Pages → Upload
   assets**, name the project (e.g. `nagarwatch`), drag the `dist` folder in.
3. Cloudflare gives you a free `*.pages.dev` subdomain. No custom domain
   purchase is needed or assumed.

Git-connected route (optional): push this folder to a Git host, then
**Create → Pages → Connect to Git** with:

- Build command: `npm run build`
- Output directory: `dist`

### 7.2 SPA routing fallback **[AUTOMATIC]**

`public/_redirects` (copied into `dist/`) contains `/* /index.html 200`, so
deep links like `/reports/abc` work on Cloudflare Pages.

### 7.3 Production environment variables **[MANUAL]**

In the Pages project → **Settings → Environment variables** (production):

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | your anon/publishable key |
| `VITE_MAP_TILE_URL` | (optional) override the tile source |
| `VITE_DEFAULT_MAP_LAT/LNG/ZOOM` | (optional) initial map view |
| `VITE_IMAGE_MAX_DIMENSION` | (optional, default 1600) |
| `VITE_IMAGE_JPEG_QUALITY` | (optional, default 0.82) |

Then re-deploy so the variables take effect.

### 7.4 Auth redirect URLs **[MANUAL]**

Back in Supabase → **Authentication → URL Configuration**:

- **Site URL**: your Pages URL (e.g. `https://nagarwatch.pages.dev`)
- **Redirect URLs**: add `https://nagarwatch.pages.dev/**`

### 7.5 Test the deployed site **[MANUAL]**

1. Open the Pages URL. Sign up a fresh citizen, submit a report without a
   photo, submit one with a photo.
2. Sign in as the admin, review the queue, move a status through
   assigned → in progress → resolved (with a note and optional after photo).
3. Confirm the citizen sees the timeline and can file a "Still not resolved"
   request; reopen it as admin.
4. If Gemini secrets are set, run one AI analysis from the report page.

---

## L8. Pre-hosting checklist

- [ ] Supabase project created (Free plan; no payment method added).
- [ ] All 16 migrations applied in order (`npx supabase db push` or SQL editor).
- [ ] RLS verified (`rowsecurity = true` on every public table).
- [ ] `report-images` bucket exists, private, JPEG-only, 5 MB limit, policies visible.
- [ ] First admin account created by app signup and promoted via SQL Editor.
- [ ] `GEMINI_API_KEY` (and optional `GEMINI_MODEL`) set as Edge Function secrets only.
- [ ] Both Edge Functions deployed.
- [ ] `.env.local` (local) and Pages environment variables (production) set; no `VITE_` variable contains a secret.
- [ ] Supabase Auth Site URL + Redirect URLs cover localhost and the production domain.
- [ ] `npm run build`, `npm run lint`, `npm run typecheck`, `npm run test` pass locally.
- [ ] Citizen and admin flows tested (see L7.5 and the test recipes below).
- [ ] No secrets committed (`.env*` is git-ignored; check `git status` if you use Git).
- [ ] Free-tier inactivity pausing and the absence of automated backups understood (L10).

### Testing image uploads locally **[MANUAL recipe]**

1. `npm run dev`, sign in, open **Report a problem**.
2. Choose a large JPEG (>1 MB): the preview must show the compressed size
   (≤ ~1 MB, longest edge ≤1600 px) and the form must stay responsive.
3. Submit with the photo; open the report — the photo renders through a
   signed URL (the URL contains `token=` and expires; refreshing the page
   re-signs).
4. Try a `.gif` or a renamed file (e.g. a text file named `.jpg`): you must
   get "That file could not be opened as an image…" or the type message.
5. Kill your network between create and upload (DevTools → offline) and
   submit: you should land on the "Photo upload failed — Retry photo
   upload / Continue without photo" recovery screen, and retrying must not
   create a duplicate report.

### Testing Gemini image analysis **[MANUAL recipe]**

1. With secrets deployed, open a report you own that has a photo.
2. Without checking consent, the "Analyze my photo with AI" button must stay
   disabled.
3. Tick consent → run → the panel shows an "Unverified suggestion" with
   category, priority, and a short visual note.
4. Re-clicking must reuse the stored result (no second Gemini call — the
   job is unique per report).
5. Remove the `GEMINI_API_KEY` secret (`npx supabase secrets unset GEMINI_API_KEY`)
   and retry: you must get a clean "AI analysis is not configured…" message,
   and everything else must keep working.

### Testing unauthorized image access **[MANUAL recipe]**

1. From citizen A, copy a signed image URL from DevTools.
2. Open it in a private window signed in as citizen B: it must still load —
   signed URLs are bearer tokens until they expire (10 minutes).
3. Wait for expiry (or use `tools/db-smoke.mjs` policies as proof) — citizen
   B cannot mint a new URL for A's object: `supabase.storage.from('report-images').list('A-USER-ID')`
   returns an error/empty result for B, and A's path fails RLS checks.
4. Citizen B requesting AI analysis on A's report gets `FORBIDDEN` (403).

The same isolation is asserted automatically by `npm run db:smoke` (124/124
passing) and covered by `npm run e2e` when credentials are configured.

### End-to-end tests **[AUTOMATIC once credentials exist]**

```bash
E2E_CITIZEN_EMAIL=e2e-citizen@example.com \
E2E_CITIZEN_PASSWORD=... \
E2E_ADMIN_EMAIL=e2e-admin@example.com \
E2E_ADMIN_PASSWORD=... \
npm run e2e            # add: npx playwright install chromium (first time)
```

Without the variables the suite skips with that exact explanation instead of
failing.

---

## L9. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| "Missing required environment variable VITE_SUPABASE_URL" | `.env.local` missing or empty | Copy `.env.example` → `.env.local`, fill both required values, restart `npm run dev` |
| Blank data / `401`/`403` in the console with a working login | URL/key mismatch (wrong project's URL or key pair) | Re-copy **both** values from the same project's Settings → API |
| `permission denied for table reports` (or similar) in browser network tab | Migrations not applied, or applied out of order | Re-apply migrations in filename order; check `pg_tables.rowsecurity` |
| Storage upload rejected | Object not JPEG (bucket policy is JPEG-only), >5 MB, or wrong folder layout | Upload only the compressed JPEG the app produces; paths must be `{user_id}/{report_id}/before.jpg` |
| After sign-up, redirected to sign-in with "confirm your email" | Email confirmation enabled | Confirm via the email (Supabase built-in sender; strict hourly limits on Free) or disable confirmation for local testing |
| Reset/password emails never arrive | Free-tier built-in mail rate limit | Wait an hour or configure custom SMTP (free) in Auth → SMTP |
| AI panel says "The AI service rejected the request" | Invalid/revoked `GEMINI_API_KEY` or wrong model | Re-set the secret; pick a current free-tier model shown in AI Studio (e.g. `GEMINI_MODEL=gemini-3.5-flash-lite`) |
| AI panel says quota exhausted | Free-tier RPM/RPD reached or app-level caps hit | Manual review continues; try later or raise caps if the provider quota allows |
| AI says "model is not available" | `GEMINI_MODEL` not enabled for your account | Pick a current free-tier model in AI Studio and set the secret |
| Map tiles grey / tile errors | OSM tile server throttling or blocked network | Respect the policy; wait; or point `VITE_MAP_TILE_URL` at another OSM-compatible provider |
| Deep links 404 on Cloudflare Pages | `_redirects` not deployed | Ensure `public/_redirects` exists and the deploy includes it (`/* /index.html 200`) |
| Build/type errors | Stale dependencies | `rm -rf node_modules && npm install`, then `npm run typecheck` |
| `npx supabase functions deploy` fails | Not linked | `npx supabase login` then `npx supabase link --project-ref ...` |

---

## L10. Maintenance and cost controls

- **Rotate a leaked key immediately:**
  - Supabase anon key: Dashboard → Settings → API → Rotate. The anon key is
    public anyway; rotation matters only for hygiene.
  - Supabase service-role key: **rotate at once** (Settings → API → Rotate
    service-role key) and update the Edge Function environment if you ever
    exported it. The app never stores it outside Supabase's secret store.
  - Gemini key: AI Studio → delete/recreate the key, then
    `npx supabase secrets set GEMINI_API_KEY=...`.
- **Monitor usage:** Supabase Dashboard → Reports (database size, egress,
  storage, function invocations, MAUs); AI Studio for Gemini quota; Cloudflare
  Pages dashboard for builds. Free tiers shown in the table at the top.
- **Backups:** the Free plan has no automatic backups. Export manually when
  it matters:
  ```bash
  npx supabase db dump --db-url "$SUPABASE_DB_URL" > nagarwatch-backup.sql
  ```
  (Get `$SUPABASE_DB_URL` from Settings → Database.) Storage objects can be
  downloaded with `supabase storage` commands or the dashboard.
- **Inactivity pausing:** a Free project pauses after roughly one week
  without activity and the site then shows backend errors. Restore from the
  dashboard (Restore project) in one click. To avoid surprise pauses during
  a demo, open the app periodically or upgrade — never silently.
- **Graceful degradation:** when any quota is reached — report rate limits,
  AI hourly/daily/global caps, Gemini provider quotas — the affected feature
  disables itself with a plain-language message and a retry hint. No feature
  silently switches to a paid service.
- **Cost reality:** this project runs on free tiers with finite quotas. It is
  deliberately sized for a student/hackathon or small municipal pilot — not
  as unlimited production infrastructure.
