# NagarWatch — UI Design Research

Research performed **before** the visual system and screen designs were
finalized, per PRD Part B. Sources are listed with the date inspected and
what was taken from each. Extracted **interaction patterns**, not brand
styling.

## 1. Sources inspected

| Source | Status (2026-12-06) | What was taken |
| --- | --- | --- |
| GOV.UK Service Manual — Form structure (<https://www.gov.uk/service-manual/design/form-structure>) | **Inspected live** | Build a "question protocol": every field must be needed to deliver the service. Design for the most common scenario first; ask eligibility/branching questions early; one clear thing per section; one-thing-per-page aids error recovery and mobile use; keep page titles consistent so users get into a rhythm. |
| Nielsen Norman Group — 10 Usability Heuristics (<https://www.nngroup.com/articles/ten-usability-heuristics/>) | **Inspected live** | Visibility of system status (timely feedback builds trust); match the user's language (plain civic words, not jargon); user control (clear exits, cancel); consistency; error prevention over error messages; recognition over recall (visible choices, not remembered names); minimalist design — every extra element competes with real content; plain-language error recovery. |
| WCAG 2.2 (<https://www.w3.org/TR/WCAG22/>) | **Inspected live** | 2.4.11 Focus Not Obscured (AA) — the floating dock must never hide focus; 2.5.8 Target Size (AA) ≥24 px (we target 44–48 px primaries); 2.5.7 Dragging Movements (AA) — map pin placement works by a single tap/click, dragging is only an extra; 3.3.7 Redundant Entry; 3.3.8 Accessible Authentication (allow paste/password managers — no cognitive tests); statuses always with text, never colour alone. |
| Material 3 — Navigation bar (<https://m3.material.io/components/navigation-bar/overview>) | Partially inspected (JS-rendered page returned only the heading; guidance confirmed from the PRD's reference framing) | 3–5 destinations with **always-visible labels**, a clear active indicator, bar for compact widths and a rail/sidebar for medium+ widths. Treated as a reference for structure, not copied for styling. |
| OpenStreetMap tile usage policy (<https://operations.osmfoundation.org/policies/tiles/>) | **Inspected live** | Interactive viewing only; no prefetch/bulk download; visible © OpenStreetMap contributors attribution that is never hidden; no SLA on standard tiles; keep the tile URL configurable. |
| FixMyStreet platform overview + live site (<https://www.fixmystreet.org/overview/>, <https://www.fixmystreet.com/>) | **Could not be inspected live** — three fetch attempts timed out from the build environment | Recorded honestly rather than fabricated. The well-documented public reporting workflow (location first via map/postcode, then category, then details/photo, then a report page the reporter can follow) informed the general shape, and the PRD itself specifies the required flow; no specific FixMyStreet claims are relied upon for decisions beyond that. |

## 2. Key observations → design decisions

1. **Task-first reporting (GOV.UK question protocol).** The report form asks
   exactly six things: category, location, optional photo, optional
   landmark, optional description, and (only when a photo exists) optional AI
   consent. Nothing else — no phone number, no address field, no account
   details. The primary "Report a problem" action is the first element on
   Home, above any other content; there is no marketing hero.
2. **Recognition over recall (NN/g).** Categories are radio cards with a
   label **and** a plain-language hint ("A public bin that is full or
   spilling over") so citizens choose from visible options instead of
   recalling municipal vocabulary.
3. **Visible system status (NN/g + PRD D4).** Every async step has a state:
   upload progress/compression ("Preparing photo…"), submission
   ("Submitting…"), AI analysis ("Analyzing the photo…"), status badges with
   text labels, and a chronological public timeline. Conflicts and quota
   exhaustion get plain-language banners with the next step.
4. **Error recovery over prevention-by-disabling (GOV.UK + NN/g).** The
   submit button stays enabled while idle; submitting an empty form shows
   inline, field-associated authored errors ("Choose the problem
   category.") and scrolls to the first problem. Entered values are
   preserved on failure; a photo failure after a successful report creation
   offers "Retry photo upload / Continue without photo" instead of losing
   the report.
5. **Focus Not Obscured (WCAG 2.2 2.4.11).** The mobile dock slides away
   when the on-screen keyboard opens but stays in the DOM and accessibility
   tree (navigation access is never lost). Content reserves dock height plus
   `env(safe-area-inset-bottom)` so the last button is never covered.
6. **Dragging Movements (WCAG 2.2 2.5.7).** Map pins are placed by tapping
   the map; dragging the pin is an extra, never a requirement. Geolocation
   runs only on an explicit button press and its denial degrades to manual
   placement with an explanatory message.
7. **Target sizes (WCAG 2.2 2.5.8).** Primary buttons ≥48 px (main action
   56 px), nav items ≥44–56 px, radio cards are full-width rows.
8. **Minimalist, real data only (NN/g + PRD B2).** The admin overview shows
   four database-derived counts and working lists — no decorative charts, no
   invented percentages, no activity feeds. Empty states are honest and
   actionable.
9. **Navigation structure (Material 3 reference + PRD D1).** Mobile: 4-item
   dock with icon + visible label for every destination and
   `aria-current="page"` active state. Desktop: header navigation for
   citizens (Report action stays prominent) and a left sidebar for admins
   with the same four destinations. Labels, IA, and copy are identical
   across breakpoints.

## 3. Visual system

- Palette: deep leaf green `#166534` (primary, white-on-green ≈ 6.5:1), warm
  off-white page `#F7F6F2`, white surfaces, charcoal ink `#212B25` (≈13:1),
  muted supporting text `#4D5850` (≈7:1), amber for attention/in-progress,
  blue for assigned, accessible red for destructive/rejected. Statuses pair
  colour with a dot + text label.
- Typography: system font stack; page heading ~30–42 px (`clamp`),
  section headings 22–28 px, body ≥16 px, supporting 14–15 px minimum 13 px
  for meta only. No repeated tiny uppercase eyebrow labels.
- Spacing: one scale (4–48 px); cards used where they group real content
  (form card, report rows, timeline), not applied to everything; border
  radius is modest (10–14 px); one soft shadow for the dock only.
- Photographs appear only as report evidence (thumbnails, detail, resolution
  proof) — never as decoration.

## 4. Patterns deliberately rejected

- Purple/blue/pink gradients, glassmorphism, glowing borders, neon effects.
- Oversized hero sections pushing the report action below the fold.
- Bento-box dashboards of unrelated rounded cards.
- Fake charts, decorative statistics, invented metrics, fabricated activity.
- Pill badges for every ordinary piece of text.
- Rounded containers nested inside rounded containers.
- Large empty whitespace as a "premium" device.
- Random one-line captions, motivational slogans, "AI magic" copy, or
  AI-generated headings/statuses (AI output appears only inside the labeled
  "Unverified suggestion" panel).
- Chatbot avatars, sparkle-branded AI decoration (the AI panel uses a single
  neutral sparkle glyph next to its label).
- Icon-only navigation (every dock destination carries a visible label).
- Stock illustrations unrelated to the reporting task.
