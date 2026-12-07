# NagarWatch 🗑️

A waste-reporting app for people who would rather tap a photo than sit through a council meeting.

Citizens report the mess. Municipal staff work the queue. Nobody calls it a platform.

---

## The short version 👀

Think of it as a group chat for garbage. Except the messages are proper database rows, nobody can edit history, and the bouncer at the door checks IDs.

**Citizens** sign up, pick a category, drop a pin, add an optional photo, and submit. Then they watch the report move through a public timeline: `pending`, `assigned`, `in progress`, `resolved`. If the mess is still there, they say "still not resolved" and an admin has to deal with it.

**Administrators** get the queue, an incident map, status controls, internal notes, review requests, and a record of what actually happened.

There is no public incident map in v1. The map is admin only. The internet does not need to see every pile of rubbish in town.

---

## What we deliberately didn't build 🚫

This part matters as much as the feature list. No:

- fake dashboards with made-up percentages
- AI magic that quietly decides things
- chatbot avatars, sparkles, or confetti after you report a bin
- worker GPS tracking, leaderboards, likes, comments, or points
- public browsing of everyone's reports
- mysterious buttons that only change local state
- gradients, glassmorphism, and other dribbble-daydream styling

If a number appears on screen, it came from the database. If AI says something, it wears a big **Unverified suggestion** label like a rumour that still needs a grown-up to check it.

---

## The stack (boring on purpose) 🧱

| Piece | What it is |
|---|---|
| Frontend | React 19, TypeScript, Vite 8 |
| Backend | Supabase Free: Auth, Postgres plus RLS, private Storage, Deno Edge Functions |
| Map | Leaflet and OpenStreetMap tiles, visible attribution, no bulk downloading |
| Hosting | Cloudflare Pages Free, with `public/_redirects` for deep links |
| Budget | ₹0 / $0. No paid APIs, no paid maps, no "just add a card" |

Vite 8 needs Node 20.19 or newer. `.nvmrc` pins Node 24 LTS for build hosts; Node 26.x (e.g. 26.7.0 with npm 11.19.0 on Windows 11) also satisfies the requirement.

---

## Architecture, minus the PowerPoint arrows 🧭

```
Browser (React, running on the user's phone)
  |  URL, publishable key, user JWT
  v
Cloudflare Pages  serves index.html, JS, CSS
  |
  v
Supabase
  +-- Auth              email/password sessions
  +-- Postgres + RLS    reports, timeline, rate limits
  +-- Storage           private report-images bucket
  +-- Edge Functions    Gemini analysis, cleanup sweep
```

You run no server of your own. The browser talks to Supabase directly, and Row Level Security decides what it may touch.

That is the whole trick. The publishable key in the bundle is meant to be readable. The service-role key and Gemini key stay on Supabase's side, where they belong.

---

## Keys: public versus secret 🔑

| Value | Browser? | Notes |
|---|---|---|
| `VITE_SUPABASE_URL` | Yes | Public project URL |
| `VITE_SUPABASE_ANON_KEY` | Yes | Put your `sb_publishable_...` key here. Old env name, new key works fine. |
| `SUPABASE_SECRET_KEY` | Never | Bypasses RLS. Edge Function secrets only. Rotate it immediately if leaked. |
| `GEMINI_API_KEY` | Never | Edge Function secret only. Optional feature. |
| `SUPABASE_JWKS_URL` | No | Not used here. |

Anything prefixed `VITE_` gets baked into the JavaScript bundle. Treat it like a poster on a public wall, not a diary.

Supabase is deprecating the old JWT style anon and service-role keys in early 2027. The publishable and secret keys are the current path.

---

## Get going 🏃

### Locally, if you care

```powershell
npm install
Copy-Item .env.example .env.local
# add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev
```

Open <http://localhost:5173>. Backend pages will complain until Supabase is set up. That is the app being honest, not broken.

### Actually shipping it 🚀

The full walkthrough lives in **[SETUP_GUIDE.md](./SETUP_GUIDE.md)**. The gist:

1. Create a free Supabase project. Copy the URL and publishable key.
2. Apply the 16 migrations with `npx supabase db push --remote`, or paste them into the SQL editor in order.
3. Set Auth redirect URLs for localhost and, later, your production domain.
4. Sign up your admin account normally. Promote it in the SQL Editor, never from the browser.
5. Optionally set Gemini secrets and deploy the two Edge Functions.
6. Connect the GitHub repo to Cloudflare Pages. Build command: `npm run build`. Output: `dist`. Add the two `VITE_` variables in Pages settings.
7. Add `https://<your-project>.pages.dev/**` to Supabase Auth redirect URLs.
8. Test the flows. Yes, actually test them.

Direct upload works too. Run `npm run build` locally and drag `dist/` into Cloudflare. Since the repo is already on GitHub, letting Cloudflare build is less fiddly.

---

## Scripts you'll actually use 🛠️

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server with hot reload |
| `npm run build` | Type-check, then production bundle into `dist/` |
| `npm run preview` | Serve `dist/` locally |
| `npm run typecheck` | `tsc -b` |
| `npm run lint` | ESLint |
| `npm run test` | 83 unit and component tests |
| `npm run db:smoke` | 117 database and security assertions on a disposable Postgres 17. Works on Windows, Linux, and macOS. |
| `npm run e2e` | Playwright journeys. Skips with a clear message unless you supply test accounts. |

Route-level code splitting is implemented (`React.lazy` per page). The
eager bundle (landing + auth + shell) is ~518 kB min / 151 kB gzip; Leaflet
(~148 kB min / 43 kB gzip) loads only on routes that show a map; every other
route is its own 3-18 kB chunk. Generated screenshots live in
`tools/qa-shots/` (rebuild with `npm run build && node tools/qa-shots.mjs`).

---

## Things the app is stubborn about 😤

- **One report per retry.** A `client_request_id` plus a UNIQUE constraint stops network hiccups from creating duplicates. It solves the Groundhog Day problem, with receipts.
- **Photos shrink before upload.** Source image, Canvas, 1600 px longest edge, JPEG, preview, upload. EXIF and GPS get stripped on the way. The bucket is private and rejects anything that is not JPEG or is over 5 MB.
- **Admin updates carry a version number.** Two admins editing the same report won't silently overwrite each other. One gets a `VERSION_CONFLICT` and a reload button. Nobody likes a surprise overwrite.
- **The timeline only grows.** Citizens get public updates. Internal notes stay internal. Even Hermione can't quietly edit it afterwards.
- **Rate limits live on the server.** Three reports per 10 minutes, ten per day, plus AI quotas. Atomic database functions enforce them, not a helpful little checkbox.
- **AI is optional and labelled.** Consent starts unchecked. The suggestion is stored separately and never sets status, assigns teams, or rejects anything. Manual review works exactly the same without it.

---

## Free-tier reality check 🧾

- Supabase Free pauses a project after about a week of inactivity. Restore it from the dashboard. Set a reminder if this is a demo.
- Free Supabase has no automatic backups. Export manually when it matters.
- Gemini Free Tier may use submitted content to improve Google products. The consent checkbox says so out loud.
- OpenStreetMap standard tiles are best effort with no SLA. Visible attribution is non-negotiable and bulk downloading is not allowed.

Features degrade gracefully. Hit a quota and that feature stops with a plain-language message. No silent upgrade, no surprise credit card.

---

## Design system — "Sunbaked Clay" 🎨

The frontend uses a warm, light claymorphism system built on the researched
three-shadow formula (hue-tinted outer shadow, top-left sheen, bottom-right
recess, light-direction gradient fills, clay radii 10–36 px, press-to-sink
interactions). Clay depth is reserved for slabs, the dock, buttons, chips and
wells; queues, tables and timelines stay flat hairline editorial surfaces.
Fraunces carries display type, Manrope carries interface type. Fluid layout
uses clamp() type and auto-fit/minmax grids with breakpoints only where a
composition changes. Full rationale, fetched references and rejected
alternatives: see `DESIGN_RESEARCH.md`.

Sign-in also offers one-click demo accounts for evaluation. They are ordinary
product accounts (the demo administrator cannot change roles), and the panel
is removed with `VITE_DEMO_LOGIN=false`.

## Role hierarchy & security 🔒

`profiles.role` is `citizen` / `admin` / `super_admin` (migration
`20261207000015_super_admin.sql`). Only an active **super admin** can change
roles, and only through `admin_set_user_role` (SECURITY DEFINER, pinned
search_path, audit row per change in `role_audit`). Super admin accounts are
immutable through the RPC; ordinary admins cannot promote, demote or modify
any account (including their own); signup is citizen-only; direct table writes
are blocked by column grants plus the trigger layer. Bootstrap procedure:
`SECURITY.md` and `SETUP_GUIDE.md` §3.6. Verified by the database smoke suite
(124 assertions, `npm run db:smoke`).

## Measured bundle performance 📊

From the last production build (`npm run build`, rolldown-vite):

- Eager bundle `index-*.js`: **~523 KB raw / ~153 KB gzip**
- Styles `index-*.css`: **~54 KB raw / ~12 KB gzip**
- **Leaflet is a separate lazy chunk**: 148 KB raw / 43 KB gzip — downloaded only
  when a map surface mounts; every admin page, report page, map surface and
  the AI panel is its own route/feature lazy chunk.
- Fonts: Fraunces (display) + Manrope (interface) from Google Fonts with
  `display=swap` + preconnect.
- Route-level code splitting is on (`React.lazy` per page); images are
  processed client-side (max edge 1600 px, JPEG) before upload.

These are build-time measurements on the development machine; field LCP/INP on
real devices was **not** measured (no instrumentation/traffic), so treat them
as structural facts, not field scores.

## Docs 📚

- **[SETUP_GUIDE.md](./SETUP_GUIDE.md)**, step by step from empty folder to hosted, L1 through L10
- **[SECURITY.md](./SECURITY.md)**, roles, trust boundaries, RLS, secrets, image privacy
- **[DESIGN_RESEARCH.md](./DESIGN_RESEARCH.md)**, what was researched before a single button was styled
- **[NAGARWATCH_AI_AGENT_PRD.md](./NAGARWATCH_AI_AGENT_PRD.md)**, the build contract this thing was held to

---

## Sources I actually checked 🔎

- [Supabase API keys](https://supabase.com/docs/guides/api/api-keys): publishable versus secret keys, and the 2027 deprecation
- [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/): 500 builds a month, 20k files, 25 MiB per asset
- [OpenStreetMap tile policy](https://operations.osmfoundation.org/policies/tiles/): attribution, no scraping, no SLA
- [GOV.UK form structure](https://www.gov.uk/service-manual/design/form-structure): question protocol and one thing per page
- [How to write without sounding like AI](https://georgekao.substack.com/p/how-to-write-without-sounding-like): contractions, rhythm, specificity
- [How to avoid sounding like AI](https://www.howtogeek.com/how-to-avoid-sounding-like-ai-in-your-writing): contractions, varied sentences, real examples
- [How to spot AI writing by its em dashes](https://www.popularai.org/p/how-to-spot-ai-writing-by-its-em-dashes-and-punch-up-punctuation): why dash density reads as generated

It is not glamorous work. Somebody still has to take the bins out. This just makes it easier to ask. 🧹
