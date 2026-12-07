# NagarWatch — UI Design Research

This document records the research performed before each design pass. All
inspections are real and dated; sources that could not be reached are
recorded as such rather than fabricated.

## Round 1 — initial build (2026-12-06)

Inspected live during the original build:

| Source | Date | What was taken |
| --- | --- | --- |
| GOV.UK Service Manual — Form structure (<https://www.gov.uk/service-manual/design/form-structure>) | 2026-12-06 | Question protocol: every field must earn its place. Design for the common case first; one thing per section; consistent page titles; error recovery benefits from clear sectioning. |
| Nielsen Norman Group — 10 Usability Heuristics (<https://www.nngroup.com/articles/ten-usability-heuristics/>) | 2026-12-06 | Visible system status, plain language, user control, error prevention, recognition over recall, minimalist design, constructive error recovery. |
| WCAG 2.2 (<https://www.w3.org/TR/WCAG22/>) | 2026-12-06 | 2.4.11 Focus Not Obscured (AA), 2.5.8 Target Size ≥ 24 px (we target 44–48 px), 2.5.7 Dragging Movements (map pins work by tap, dragging optional), 3.3.7 Redundant Entry, 3.3.8 Accessible Authentication (password managers/paste allowed). Statuses always carry text, never colour alone. |
| Material 3 — Navigation bar (<https://m3.material.io/components/navigation-bar/overview>) | 2026-12-06 (partial: page is JS-rendered) | 3–5 destinations, always-visible labels, clear active indicator, bar for compact widths / rail for medium+. |
| OpenStreetMap tile usage policy (<https://operations.osmfoundation.org/policies/tiles/>) | 2026-12-06 | Interactive use only, no prefetching, visible attribution, no SLA on standard tiles. |
| Supabase / Gemini / Cloudflare free-tier docs | 2026-12-06 | Quota ceilings recorded in SETUP_GUIDE (L1 table). |

Not reachable at research time (recorded honestly): FixMyStreet live site
(fixmystreet.org and fixmystreet.com, three fetch attempts, timeouts from the
build environment). The well-documented public workflow (location → category
→ details → tracked report) informed only the general shape; no specific
claims were relied upon.

## Round 2 — dark claymorphism redesign (2026-12-07)

Inspected live:

| Source | Date | Observations taken into the redesign |
| --- | --- | --- |
| web.dev — Core Web Vitals (<https://web.dev/articles/vitals>) | 2026-12-07 | Targets confirmed: LCP < 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 at the 75th percentile, mobile segmented. TBT is the lab proxy for INP; render-blocking resources and TTFB drive LCP. This directly motivated route-level code splitting and lazy Leaflet. |
| Linear (linear.app, homepage) | 2026-12-07 | Separation by whitespace, hairline dividers and typography instead of boxed cards; flat rows for list content; tight single-line metadata; exactly two CTAs; low-chrome hover states. Adopted: flat timeline/queue rows, hairline-separated sections in the admin review console, small button vocabulary. |
| GOV.UK Design System — Error message component (<https://design-system.service.gov.uk/components/error-message/>) | 2026-12-07 | Errors inline next to the field, red border connects message to field, `aria-describedby` linkage, visually hidden "Error:" prefix, never clear submitted values, wording = what happened + how to fix, no blaming words, no generic "This field is required". Adopted: inline-error pattern kept and wording audited; values preserved on failure (already implemented). |

Attempted, not reachable (2026-12-07, recorded honestly): Awwwards gallery
pages (JS-heavy, no usable extract), FixMyStreet live site (timeout again),
webflow.com claymorphism article (fetch failed). The claymorphism treatment
below is therefore stated as a design decision, not a citation.

### Claymorphism recipe used

Claymorphism is a **soft, tactile surface treatment**: a low-contrast base,
generous but not inflated radius, and a specific dual-shadow construction.
Applied deliberately to primary surfaces only:

- **Surfaces**: gradient from a slightly lighter top edge to the base
  (`linear-gradient(180deg, lighter, base)`), a 1 px hairline border slightly
  lighter than the base, plus an **inset top highlight**
  (`inset 0 1px 0 rgb(255 255 255 / 0.05)`) and an **inset bottom shade**
  (`inset 0 -1px 0 rgb(0 0 0 / 0.25)`). Light catching the top lip of the
  surface is what creates the "clay" read.
- **Raise**: one soft drop shadow with a tight y-offset and wide blur
  (`0 12px 28px -14px rgb(0 0 0 / 0.55)`). No giant diffuse glows.
- **Press**: interactive clay elements deepen the inset on `:active`
  (`translateY(1px)` + inverted shadow) so buttons feel physical.
- **Radius scale**: 10 px controls, 16 px cards/panels, 22 px dock and hero
  surfaces. Nothing approaches full-round except pills that carry text.
- **Selectivity**: clay depth on the dock, primary buttons, form panels,
  stat tiles and the hero preview only. Lists, tables and timeline rows stay
  flat with hairline dividers so hierarchy comes from composition, not from
  boxes everywhere.
- **Palette**: deep green-charcoal background `#0c120e`, raised surfaces
  `#161d17`/`#1d2620`, sage accents (`#a9cf9e` text accents, `#4d7d55` moss
  for primary surfaces), ink `#e7ece3`, muted `#9caa96`. No neon, no glow,
  no gradients beyond the subtle surface lip.

### Patterns selected vs rejected (round 2)

Selected: dock navigation on every size with adaptive width; flat
hairline-separated content sections in admin; a single product-interface
preview on the landing hero (composed from the app's real statuses and
categories, no fake numbers); two-CTA landing action row; password
visibility toggles; route-level code splitting.

Rejected: sidebar on desktop (dock already satisfies the brief and avoids
duplicate navigation); frosted glass/backdrop blur (cost on low-end Android,
explicitly banned); Framer Motion/GSAP (CSS handles the few needed
transitions; no new dependency); decorative floating shapes and gradient
blobs; icon-only navigation; light theme (dark-only product per requirement).

### Mobile performance considerations

- One bundle for everything was the main cost driver (735.93 kB measured);
  route-level splitting + lazy Leaflet is the fix; measured results are
  recorded in the README performance section.
- Fonts: two families, four combined weights, `display=swap`, preconnect —
  kept because the design system actually uses them now.
- Animation: transform/opacity only (page-enter, card-in, dock slide),
  `prefers-reduced-motion` respected; no continuous background effects.
- Images: only user evidence photos exist; they load lazily with async
  decoding and reserved space (no layout shift).
