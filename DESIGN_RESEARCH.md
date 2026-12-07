# NagarWatch — Design Research & Visual Direction

This document records the visual research behind the current design system and the
decisions derived from it. Research was performed by fetching and reading the actual
reference pages; where a source could not be inspected, that is stated plainly.

## 1. Sources actually inspected (round 4, warm-light redesign)

### Claymorphism technique sources — fully read

**UI Cat — Claymorphism collection** — https://www.uicat.dev/claymorphism
Fetched and read in full. What it specifies:

- Clay is built from a **three-shadow formula**, not "a box-shadow plus rounded corners":
  1. an **outer shadow tinted with the page/surface hue — never plain black** ("gray shadows kill the warmth"),
  2. an **inner highlight on the top-left** creating the convex shine,
  3. an **inner shadow on the bottom-right** for the recessed edge.
- The fill is a **subtle gradient matching the light direction** (lighter where the virtual light hits, slightly darker toward the bottom edge).
- Border radius must be **extreme (30px+)** on cards; the same formula scales down to badges.
- Shown examples: Inflated Card, Soft Plastic, Clay Badge — one formula applied at three scales, differing only by hue.

**Setproduct — Claymorphism design guide (Roman Kamushken)** — https://www.setproduct.com/blog/claymorphism-design-guide
Fetched and read in full. Concrete values taken from it:

- Outer drop tinted with the surface's own color darkened ~15%; inset shade bottom-right; **inset highlight top-left ("top-left sheen")** — skipping the sheen "looks stuck flat".
- **Light direction is fixed screen-wide**: light from top-left, depth pools bottom-right.
- **Elevation discipline**: L0 flat tint, L1 resting card (full recipe), L2 floating sheet (larger offset/blur); clay-on-clay beyond two levels is forbidden ("turns to mush").
- **Press interaction**: hover lifts `translateY(-2px)`; active `scale(0.97)` with halved shadow offsets — the element "sinks into the page"; ~140 ms transitions.
- Radii: card ≈ 28 px (24–32), button 18 (16–20), chip fully round, input 16; below 16 px on interactive elements the shadow "reads as a flat drop-shadow instead of molded clay".
- Page background is a **tinted near-white, never pure `#FFF`**; 8-pt spacing scale; 48×48+ tap targets; body ≥16 px.
- Rounded sans-serifs (Quicksand, Nunito, Outfit, Fredoka family); sharp grotesks (Inter, Helvetica named) "fight the round mood"; body letter-spacing ≈ 0.01em, headings tightened to 0.
- **vs. neumorphism**: neumorphism extrudes from one background color and kills contrast (accessibility risk); clay floats an opaque colored surface with a real outer drop and keeps contrast.
- **vs. glassmorphism**: clay is opaque and inflated; glass is translucent blur.
- Honest fit warning: the style is weak for **dense data tables / analytics** — so text-dense surfaces must stay flat and let clay carry containers and controls only.
- Text never pure black; one saturated CTA per screen; status pills tinted.

### Gallery / product-interface sources — attempts recorded honestly

- https://www.awwwards.com/ , https://recent.design/ and the Framer showcase were inspected during the previous design round (typography-led heroes, editorial layouts, restrained motion). Their conclusions are carried into the current direction (typography-led hero, hairline editorial lists, one accent).
- https://www.siteinspire.com/ — **returned HTTP 403 to the fetcher; not visually inspected this round.**
- https://minimal.gallery/ — **connection timed out; not inspected this round.**
- https://dribbble.com/search/claymorphism-ui — **page rendered empty to the fetcher (JS-only content); no observations taken.**
- Mobbin / Refero / SaaSFrame / Behance — not fetched this round (auth/JS walls and time budget); interaction patterns come instead from the working app's own flows and the guides above.

No invented references. Everything above is either a fetched page or a recorded failure.

## 2. Design decisions derived from the research

| Decision | Source | Implementation |
| --- | --- | --- |
| Outer shadows tinted with the surface hue, never gray/black | UI Cat + Setproduct | `--clay-shadow` / `--clay-shadow-sm` / `--clay-shadow-lg` are warm brown (`rgb(93 71 40 / …)`) at three elevations |
| Top-left sheen + bottom-right recess insets | UI Cat + Setproduct | `--clay-hi` / `--clay-hi-soft` (inner top highlight) paired with `--clay-lo` / `--clay-lo-deep` (inner bottom-right recess) |
| Light direction fixed top-left, gradient fills follow it | Both | `--clay-grad: linear-gradient(155deg, #fffdf7 0%, #faf3e6 45%, #f1e7d5 100%)` |
| Radii ≥16 on interactive elements, ~26–36 on cards | Setproduct | buttons/inputs 14–20, cards 20–28, slabs 28–36, chips 999 |
| Press = sink, not shrink | Setproduct | hover `translateY(-2px)`; active presses to `--clay-press` inset, ~140–260 ms |
| Tinted near-white page background | Setproduct | `--bg: #efe7d7` warm ivory with a soft light falloff; pure white only as surface highlight |
| Editorial serif display + rounded sans interface | Setproduct (round mood) adapted to a civic register | **Fraunces** for display, **Manrope** for interface and data; body letter-spacing normal, headings tightened |
| Clay depth on containers/controls only; dense areas stay flat | Setproduct fit guidance | slabs, dock, buttons, chips, wells, markers = clay; queues, tables, timelines, meta lists = hairlines on flat surfaces |
| One saturated CTA per screen | Setproduct | sage/forest primary (`--clay-grad-forest`), terracotta accent (`--clay-grad-terra`), everything else secondary/danger |
| Warm charcoal text, never pure black; muted hierarchy | Setproduct | `--ink: #322d24`, `--ink-2: #665d4e`, `--ink-3: #8a7f6c` |
| Elevation cap (no clay-on-clay stacks) | Setproduct | dock (L2) over page (L0/L1); status pills carry no outer shadow |
| Status colors as tinted pills with mineral metaphor, no glow | Setproduct status-pill pattern | `tone-*` / `sev-*` on sage/amber/steel/terracotta tints; map markers are opaque circles with white border |

## 3. Techniques deliberately rejected

- **Dark mode / dark backgrounds** — explicitly out of scope for this direction; the palette is warm-light by requirement and by research (tinted near-white page).
- **Glassmorphism / backdrop blur** — rejected by both sources; clay is opaque. Also expensive to composite.
- **Neumorphism** — contrast/accessibility failure; rejected.
- **Gray or pure-black shadows** — "kill the warmth"; every shadow is hue-tinted.
- **Purple gradients, neon, glow** — absent from every source; foreign to the civic-warm palette.
- **Clay-on-clay stacking beyond two levels** — "turns to mush".
- **Excessive border-radius on data-dense rows** — rows/tables stay squared-off hairlines for scannability.
- **Motion for React (framer-motion / motion)** — evaluated and **not** adopted: the CSS system already covers entrances, dock spring, press feedback and map flyTo; the library would add ~30–50 kB gzip to the eager bundle for no behavioral gain. CSS `prefers-reduced-motion` handling already exists.
- **React Hook Form + Zod** — evaluated and **not** adopted: forms are already typed end-to-end, validated, idempotency-guarded and unit-tested; migrating them would churn working submission/image workflows for no user-visible benefit.
- **Sonner toasts** — evaluated and **not** adopted: the app communicates state inline (banners, readouts, status lines) which survives screen readers and slow devices better than transient toasts.
- **shadcn/ui / Radix** — evaluated and **not** adopted: no complex popover/dialog/combobox primitives remain in the app after the redesign; native elements + the clay system cover every control with less bundle weight.
- **Lucide React** — already in use; retained (tree-shaken icons, consistent stroke style).

## 4. The NagarWatch visual direction: "Sunbaked Clay"

- **Palette**: warm parchment canvas `#efe7d7 → #e7dbc6`; cream clay surfaces `#fffdf7 → #f1e7d5`; recessed wells `#e3d6bf → #f0e6d5`; sage accent `#78906a`; olive/forest actions `#5b7349 → #3b4c30`; amber in-progress `#a97c35`; steel assigned `#5e7488`; terracotta danger/accent `#b86245 → #9d4f34`; warm charcoal ink `#322d24`.
- **Material**: three-layer tinted-shadow clay on slabs, dock, buttons, chips, markers and wells; flat hairline editorial surfaces for lists, tables and timelines; light always from the top-left.
- **Type**: **Fraunces** for editorial display, **Manrope** for interface, data and controls; clamp()-fluid scale from 320 px phones to 1920 px+ desktops.
- **Composition**: typography-led landing with a tilted clay product preview; editorial auth split with a status track; numbered clay form sections; hairline report rows with a category glyph when no photo is present; clay stat strip with hairline-divided cells; progress rail on report detail; floating clay dock as the only navigation.
- **Motion**: 140–260 ms control transitions, 0.7–0.9 s map flyTo, quiet hover lifts; everything reduced to instant state changes under `prefers-reduced-motion`; no continuous decoration.

## 5. Prior rounds (historical)

Rounds 1–3 established the structure that survives: the dark "Moss" experiments (rounds 2–3) were replaced wholesale by this warm-light direction per the product brief; their reference research (Awwwards sites, recent.design, Framer showcase) is summarized in section 1 and remains valid for layout/motion discipline. The current system supersedes all previous palettes and shadows.
