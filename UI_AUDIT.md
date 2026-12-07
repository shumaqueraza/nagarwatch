# NagarWatch UI Audit

Date: 2026-12-07. Scope: the complete existing codebase (uploaded
`nagarwatch.zip`) - every route, `src/styles/global.css`, all components and
pages, migrations, Edge Functions, tests, build output and configuration.

Everything listed below was verified by reading the code or running the
project. Nothing is speculative; each item states the evidence.

## 1. Existing implementation

- React 19 + TypeScript + Vite 8 SPA with a Supabase backend (auth,
  PostgreSQL + RLS + RPCs, private Storage bucket) and two Edge Functions.
- Routes: `/` public landing, `/signin`, `/signup`, `/home` (citizen
  dashboard), `/report/new`, `/reports`, `/reports/:id`, `/profile`,
  `/admin`, `/admin/reports`, `/admin/reports/:id`, `/admin/map`,
  `/admin/account`. Role-guarded in `src/App.tsx`; RPCs/RLS are the real
  security boundary.
- Navigation: floating dock on every screen size (citizen: Home / My reports
  / Report / Profile; admin: Overview / Reports / Map / Account). A previous
  desktop sidebar was removed from the markup but not from the CSS.
- Backend features preserved and verified during this audit: idempotent
  report creation, rate limits, append-only timeline with internal notes,
  optimistic concurrency, private image pipeline, consent-gated server-side
  Gemini analysis with lease + quotas, admin role management (migration 14:
  `admin_set_user_role`, `admin_list_user_roles`).
- Baseline checks on the uploaded code: `typecheck` clean, `lint` clean,
  83/83 unit tests pass, production build succeeds producing a single
  735.93 kB JavaScript chunk (gzip 211.12 kB).

## 2. Confirmed design-system inconsistencies

1. **Font mismatch.** `global.css` sets `--font: 'Public Sans', ...` but
   `index.html` loads Inter (400/500/600) and Space Grotesk (500/600/700)
   from Google Fonts and no Public Sans. Public Sans never loads; text falls
   back to system-ui while the page still pays for two downloaded families.
2. **Theme color mismatch.** `index.html` has `<meta name="theme-color"
   content="#166534">` (the light-theme green) while the actual page
   background is `--page: #0b110d`.
3. **Bright accent.** `--green-800: #3ecf7a` is a vivid mint that reads as a
   generic neon-accented dark dashboard rather than a civic product.
4. **Duplicated, conflicting layout CSS.** `.admin-body` is defined twice
   (line 367: grid with a 16rem sidebar column; line 1905: `display: block`),
   `.admin-main` has two conflicting padding rules (lines 427-432 vs
   1914-1916), and all `.sidebar*` rules (lines 373-448) are dead code - the
   markup in `src/components/Layout.tsx` renders no sidebar.
5. **Light-theme leftovers inside the dark theme.** The `.skeleton` shimmer
   uses light colors `#ecebe6`/`#f4f3ee` (bright bars flashing on a dark
   UI), and the select chevron data-URI is stroked `#212b25` (near-black
   arrow, effectively invisible on the dark surface).
6. **Favicon** still uses the light-theme green `#166534` tile.

## 3. Confirmed functional problems

1. **No show/hide password control** on Sign in or Sign up, although both
   collect passwords (brief section 5B/5C requires it).
2. **Quick-start categories on `/home` all link to the same blank form** -
   tapping a category starts a report without pre-selecting it, discarding
   the tap's information.
3. **`/signup` is reachable while signed in** and renders the signup form
   (sign-in route redirects authenticated users, signup does not). Minor
   inconsistency, fixed for consistency.
4. **Baseline `build` warning (735.93 kB chunk)** - every route, including
   the public landing page, ships the entire application plus Leaflet in one
   file. Leaflet is statically imported in three components
   (`AdminMapPage`, `LocationPicker`, `MiniMap`), so the ~150 kB map library
   loads on the landing page for visitors who never see a map.
5. **Stale E2E expectations.** `e2e/admin.spec.ts` asserts the old design
   ("desktop widths use header navigation, not the floating phone dock")
   which contradicts the dock-on-all-sizes direction, and other specs
   reference pre-redesign copy. Updated as part of this work.

## 4. Confirmed responsive layout problems

1. The dock only widens at 900 px (`min(100% - 1.5rem, 34rem)`); between
   430 px and 900 px the four dock items sit in a narrow pill with cramped
   labels. No intermediate sizing exists.
2. Admin tables (`table.queue`, `min-width: 46rem`) are hidden behind
   `.only-desktop` (display:none under 900 px) - correct - but the mobile
   queue cards duplicate the same information with different markup and no
   photo column, so desktop and mobile show different data.
3. `.map-full .leaflet-container` uses `calc(100dvh - 220px)` on mobile; on
   landscape phones (e.g. 768 px wide, 360 px tall) the map collapses to
   roughly 140 px. Confirmed by the formula; needs a landscape rule.
4. Several inline styles in components (e.g. `order: 3`, page-header flex)
   hard-code layout that belongs in the stylesheet, making the breakpoints
   harder to reason about.

## 5. Confirmed performance problems

1. Single 735.93 kB JS chunk (gzip 211 kB) verified in `dist/assets/`; no
   `React.lazy`/`Suspense` anywhere; no route-level code splitting.
2. Leaflet CSS + JS statically bundled (see 3.4 above).
3. Report thumbnails and detail photos have no `loading="lazy"` /
   `decoding="async"` attributes and no reserved intrinsic size, so signed
   images can cause layout shift when they arrive.
4. `dist/` (built artifacts, 777 kB) and `tools/.pgdata/` (disposable
   PostgreSQL cluster) and `supabase/.temp/` (Supabase CLI linked-project
   metadata containing the project ref) were present in the shared package.
   `.gitignore` covers `dist/`, `tools/.pgdata/`, `tools/pglog.txt` but not
   `supabase/.temp/`.
5. Two font families are downloaded but the body font name is wrong (see
   2.1), so the loaded Inter is never applied by CSS.

## 6. Confirmed accessibility problems

1. Invisible select chevron (2.5) - sighted users get no affordance; the
   control relies on the browser default appearance only.
2. Landing-page copy contains decorative caption subtitles ("Boring on
   purpose. Safe by default.") that add reading load without information;
   brief section 4 explicitly bans this.
3. Focus behavior is otherwise solid (`:focus-visible` ring, skip links,
   labelled nav, `aria-current`, dock `aria-hidden` while keyboard-open) and
   was not found broken in inspection.

## 7. Confirmed security observations

No security regressions were found in the backend during inspection: RLS is
enabled on every table, writes go through security-definer RPCs, the
service-role key appears only in Edge Functions, and migration 14 keeps role
changes server-side with last-admin and self-demotion guards. Two notes:

1. `supabase/.temp/linked-project.json` + `project-ref` identify the linked
   Supabase project. Not a secret, but deployment metadata that belongs in
   local state only - now git-ignored and removed from the tree.
2. The landing page renders two static SVG glyph helpers via
   `dangerouslySetInnerHTML`. The strings are compile-time constants from
   `src/lib/categoryIcons.ts` / `mapIcons.ts` (no user input), so this is
   safe; noted for reviewer awareness.

## 8. What was fixed

- Design system rebuilt as **dark claymorphism** (single source of truth in
  `global.css`): deep green-charcoal surfaces, sage/moss accents, tactile
  raised buttons and panels with dual shadows, Space Grotesk display /
  Inter UI fonts actually matching what `index.html` loads, corrected
  theme-color and favicon, dark shimmer, visible select chevron, dead
  sidebar CSS removed.
- Landing page recomposed (hero with original product-interface preview,
  flat how-it-works, compact category overview, flat trust row, real
  footer); captions and card clutter removed.
- Authentication redesigned as a split composition on desktop with
  show/hide password controls on both forms.
- Every citizen and admin screen restyled on the new system; admin report
  actions regrouped into sections instead of nested cards.
- Performance: route-level `React.lazy` code splitting, Leaflet lazy-loaded
  per map surface, `loading="lazy"`/`decoding="async"` + intrinsic sizes on
  report images, dead CSS removed. Measured before/after chunk sizes are
  recorded in the final report and README.
- `/home` quick-start categories now pre-select the category on the report
  form; password visibility toggles added; signed-in users are redirected
  away from `/signup`; landscape map height fixed; dock gets an intermediate
  size step; `.gitignore` extended (`supabase/.temp/`), generated artifacts
  removed from the tree; `.nvmrc`/README/SETUP_GUIDE aligned on Node 24 LTS
  (compatible with Node 26.7.0 on Windows 11); E2E expectations updated to
  the new design.
- Documentation updated to match the implementation (see section 12 of the
  build brief).

All backend logic, migrations, RLS, RPC contracts, image pipeline, Gemini
flow and tests were preserved; the database received **no** destructive
changes (migration 14 was already additive and is kept).

## Round 3 addendum (2026-12-07): complete visual recomposition

The round-2 pass restyled the existing layouts; it was rejected as "same
skeleton, new paint". Round 3 replaced the design system and the composition
of every screen (see DESIGN_RESEARCH.md round 3 for sources):

- `global.css` rewritten from scratch: new "Moss" palette (green-black
  surfaces #0a0f0b/#151c15, sage #c2e0b0, moss #55905c, amber/terracotta
  status hues), oversized type scale, clay token system, staggered
  entrance-motion system, spring dock states.
- New layouts: landing nav pill + split hero with tilted preview stack,
  oversized auth brand panel, dashboard hero slab, numbered report-form
  sections, flat report history, status-word hero on detail pages, admin
  stat-strip console + single actions panel, clay chip navigation.
- Copy purge: decorative subtitles and captions removed across all screens.
- Viewport matrix expanded to 320/360/390/430/768/1024/1366/1920 + 844x390
  landscape; 212 screenshots captured per round via the mocked-backend
  harness (tools/qa-shots.mjs); defects found and fixed in this round:
  landing nav buttons wrapping at phone widths (nowrap + compact variant
  under 375px), landing hero not splitting into two columns on desktop,
  citizen column too narrow at desktop widths, screenshot-harness stitching
  artifact (fixed by tall-viewport captures + reduced-motion emulation).
