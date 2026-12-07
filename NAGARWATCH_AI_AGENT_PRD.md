# NagarWatch — AI Agent Build PRD

**Document type:** Product Requirements Document + implementation contract for an autonomous coding agent  
**Product:** NagarWatch  
**Version:** 1.1  
**Build mode:** Create the complete application from the current workspace, including source code, database migrations, tests, documentation, and a project-specific setup guide  
**Budget constraint:** ₹0 / $0 recurring service cost. Use free tiers and open-source software only. Never silently select a paid service or enable paid overages.
**Revision 1.1:** Added a prominent, mandatory image-storage and processing architecture, explicit free-tier image budget, and clearer privacy/consent requirements.

---

# PART A — INSTRUCTIONS TO THE CODING AGENT

## A1. Your assignment

You are the lead product designer, researcher, full-stack engineer, database engineer, security engineer, QA engineer, and technical writer for **NagarWatch**.

Build a complete, functional, mobile-first civic waste-reporting and municipal issue-management web application. Work in the current project workspace. The workspace may be empty or may contain starter files. Inspect it first, preserve useful existing work, and then implement the full product described in this document.

**Do not stop after producing a plan, wireframe, prototype, mockup, architecture diagram, or partial scaffold.** Implement the full working codebase. Connect the UI to the database and authentication. Implement security policies, workflows, error states, tests, and documentation. Run the available checks and fix failures before finishing.

The final deliverable must include the full source code and a **new `SETUP_GUIDE.md` generated for the actual codebase you built**. The setup guide is part of the build, not a separate instruction for the user to clone an already-existing repository.

Do not ask the user to supply facts that can be safely represented as configuration. Use sensible defaults and document any values that the user must create in provider dashboards.

## A2. Required deliverables

Create all of the following in the workspace:

1. **Complete working application codebase** for citizen and administrator experiences.
2. **Database migrations** for all tables, indexes, constraints, triggers, RPC functions, and Row Level Security policies.
3. **Supabase Edge Functions** for sensitive operations, including Gemini image analysis and any operation that must not be trusted to the browser.
4. **`SETUP_GUIDE.md`** — exact, step-by-step instructions for installing prerequisites, creating/configuring free-tier accounts, setting environment variables and secrets, applying migrations, creating the first administrator, running locally, testing, and hosting the generated project.
5. **`README.md`** — product summary, feature list, architecture, local development quick start, and links to the setup guide.
6. **`.env.example`** — names and descriptions of required public environment variables only. Never put real keys in this file.
7. **`DESIGN_RESEARCH.md`** — a concise record of the UI research performed before design, sources inspected, observations, design decisions, and patterns deliberately rejected.
8. **`SECURITY.md`** — roles, trust boundaries, RLS approach, secret handling, abuse controls, image privacy, and known limitations.
9. **Automated tests** — unit/component tests, database/security tests where practical, and end-to-end tests for the main user journeys.
10. **Deployment configuration** appropriate for the selected free hosting architecture.

The setup guide must be written **after implementation**, based on the real files, actual environment variable names, actual npm scripts, actual migration names, actual function names, and actual deployment configuration. Do not invent commands or refer to files that do not exist.

## A3. Mandatory execution sequence

Follow this sequence. Do not begin by designing a generic dashboard.

1. Inspect the current workspace and identify existing files, package managers, and runtime versions.
2. Perform the UI/product research in Part B. Record findings in `DESIGN_RESEARCH.md` before finalizing the visual system.
3. Write a short internal implementation checklist based on this PRD.
4. Establish the data model, trust boundaries, RLS, and database operations first.
5. Implement authentication and role-aware route protection.
6. Implement the citizen reporting flow end-to-end.
7. Implement the administrator workflow end-to-end.
8. Implement location selection and the administrator incident map.
9. Implement Gemini as an optional, consent-based enhancement with safe manual fallback.
10. Implement rate limiting, idempotency, concurrency handling, and abuse protections.
11. Implement responsive UI polish and accessibility.
12. Write tests and execute the complete verification suite.
13. Generate `SETUP_GUIDE.md` and the remaining documentation from the actual implementation.
14. Run a final completeness audit against every acceptance criterion in this PRD.

If a requested external service, free quota, or account feature cannot be verified, do not pretend it is available. Implement a safe fallback, document the limitation, and keep the core app usable.

## A4. Hard constraints

- Build the actual product, not a design-only demo.
- Do not use mock data as the default application data source.
- Do not fabricate report counts, user activity, resolution rates, map markers, testimonials, or municipal endorsements.
- No public incident-browsing map in v1.
- No separate sanitation-worker accounts in v1. Administrators record and manage team assignments.
- No AI chatbot, autonomous agents, social feed, likes, comments, points, leaderboards, predictive analytics, route optimization, worker GPS tracking, payments, or paid notifications.
- No paid APIs, proprietary paid map SDKs, subscription UI libraries, or paid hosting. Keep Supabase, Gemini, and Cloudflare on their Free offerings only; do not enable billing, paid overages, or automatic paid fallback.
- No API secrets in browser code, browser storage, source control, or public environment variables.
- No fabricated UI captions, rotating slogans, random helper text, or AI-generated marketing copy.
- No placeholder buttons, dead navigation items, fake forms, or controls that only change local state when they are supposed to persist data.
- No tiny body text, icon-only primary navigation, unreadable contrast, permanently covered content, or horizontal overflow at mobile widths.
- Do not add a service because it is fashionable. Prefer the smallest stack that satisfies the requirements.

---

## A5. Critical clarification: image storage, processing, and free-tier boundary

This section is mandatory and must be implemented exactly. Do not leave image handling vague or replace it with a paid image service.

### Where report images live

- **Persistent image storage:** one private Supabase Storage bucket named `report-images`.
- **Database:** PostgreSQL stores only object paths and image metadata needed by the report. It does not store image bytes, Base64 strings, public URLs, or permanent signed URLs.
- **Browser:** the original file selected from the phone/gallery is processed locally in the browser. Do not upload the original file.
- **Gemini:** only when the user explicitly consents, the authenticated Edge Function reads the already-stored normalized image from the private Supabase bucket and sends the bytes inline to the Gemini Developer API for analysis. Do not create a second persistent Gemini Files API copy.
- **No other image provider:** do not use Cloudinary, Imgur, Firebase Storage, Google Drive, S3, paid image CDN/transformation services, or any other image host.

### Image lifecycle

1. User selects JPEG, PNG, or WebP in the browser. Nothing is uploaded at file-selection time.
2. Browser validates the source file, decodes it, respects orientation, resizes the longest edge to at most 1600 px, re-encodes it as JPEG using the browser Canvas API, and strips EXIF/metadata (including GPS metadata).
3. The normalized JPEG should target roughly 0.5–1.5 MB where image quality permits. Hard reject the processed image if it remains above 5 MB. Never reduce quality to the point that the evidence becomes unreadable.
4. Upload only the normalized JPEG to the private `report-images` bucket, using a generated path under the report owner's UUID and report UUID. Keep the bucket private.
5. Store only that object path in `reports.photo_path` or `reports.resolution_photo_path`. Use short-lived signed URLs or authenticated downloads only after the caller's authorization has been checked. Do not persist signed URLs.
6. To display the photo, request an authorized, short-lived URL/download. Do not make the bucket public to simplify rendering.
7. If the user opts into AI analysis, an Edge Function retrieves the normalized image from Supabase Storage and sends it inline to Gemini. Do not send the user's name, email, coordinates, landmark, auth token, or internal notes.
8. Store only Gemini's validated small JSON suggestion in PostgreSQL. Do not store the Base64 image or duplicate image in Gemini Files API. Discard the Edge Function's in-memory image bytes when processing ends.
9. If image upload fails, preserve the form and draft and allow retry or submission without a photograph. If storage quota is exhausted, photo upload becomes unavailable with a clear message; report submission without a photo must continue working.

### Strict free-tier image budget

- Supabase Free currently advertises **1 GB file storage**. This is a finite quota, not unlimited storage. Confirm the provider's current terms during implementation and record the date and source in `SETUP_GUIDE.md`.
- Set the bucket upload maximum to 5 MB, but aim for normalized photographs around 0.5–1.5 MB. The application should warn the administrator when storage usage approaches 80% if reliable usage information is available; otherwise explain how to inspect usage in the Supabase dashboard.
- Rough capacity illustration only: at an average of 1 MB per stored photo, 1 GB is approximately 1,000 photos before overhead and other storage use. If each report has both a before and after image, that is approximately 500 fully illustrated reports. Actual capacity depends on image size.
- Do not silently upgrade Supabase, enable paid storage, add a payment method for overages, or fall back to another paid provider. Keep the project on the Free plan. When quotas are reached, degrade gracefully instead of incurring cost.
- Supabase Free also has finite bandwidth/egress and database quotas. Image viewing must be optimized: use the normalized image, lazy-load thumbnails, avoid repeated downloads, and do not repeatedly fetch every image in list views.
- Keep Cloudflare Pages, Leaflet/OpenStreetMap and Gemini on their free offerings only. Do not enable Google Cloud billing or Gemini paid usage.

### User privacy and AI consent

Gemini Free Tier is not equivalent to private/on-premises inference. Google's current pricing terms state that Free Tier content may be used to improve Google products. Before an image is sent to Gemini, show a clear, unchecked consent control and explain that the image is sent to Google under the applicable Free Tier terms. The user must be able to submit the report without using AI. Do not claim that image content is visible only to NagarWatch after the user chooses Gemini analysis.

This is not legal advice. Do not upload sensitive images, identifiable people, vehicle plates, or private-property images unnecessarily. Remove EXIF metadata before storing or analyzing report images.

### Required setup-guide explanation

`SETUP_GUIDE.md` must explicitly tell the user: images are stored in Supabase Storage (private `report-images` bucket); database rows hold paths only; preprocessing happens locally in the browser using free built-in browser APIs; Gemini receives an image only after explicit consent; Supabase Free has finite storage/bandwidth quotas; and the app never auto-upgrades or switches to a paid image service.

---

# PART B — RESEARCH BEFORE UI DESIGN

## B1. Research is a required build task

Before implementing the visual design, research real public-service and civic-reporting products and established interaction/accessibility guidance. Do not rely on generic AI-generated design advice or a prompt-generated list of visual trends.

Inspect at least:

1. **FixMyStreet / mySociety** as a real map-based civic issue reporting workflow: https://fixmystreet.org/overview/ and https://www.fixmystreet.com/
2. **GOV.UK form design guidance**, especially question structure, reducing unnecessary questions, error recovery, and mobile form usability: https://www.gov.uk/service-manual/design/form-structure
3. **Nielsen Norman Group usability heuristics**, especially visibility of system status, consistency, error prevention, recognition over recall, and minimalist design: https://www.nngroup.com/articles/ten-usability-heuristics/
4. **WCAG 2.2** for accessibility, reflow, contrast, keyboard operation, target sizes, focus visibility, and unobscured focus: https://www.w3.org/TR/WCAG22/
5. **Material navigation guidance** for the number of destinations, labels, active state, and responsive navigation behaviour. Treat this as a reference, not a mandate to copy Material styling: https://m3.material.io/components/navigation-bar/overview
6. Current browser/platform guidance for safe areas, mobile viewport behaviour, accessible forms, and responsive layout where needed.

If browser research is available, inspect the live products rather than relying only on search snippets. Record the date and links in `DESIGN_RESEARCH.md`. Extract useful interaction patterns, not brand styling. Do not copy another product's identity or screen designs.

If internet access is unavailable, clearly state that in `DESIGN_RESEARCH.md`; use the supplied authoritative references and do not claim to have inspected live websites.

## B2. Avoid the generic “AI-looking” interface

The UI must look like a carefully designed civic service made by a human product team, not a generic AI-generated SaaS dashboard.

Explicitly avoid these overused patterns unless a specific user task genuinely requires them:

- Purple/blue/pink gradient backgrounds or gradient text used as decoration.
- Glassmorphism, frosted-glass cards, excessive blur, glowing borders, neon effects, or floating translucent panels.
- Oversized marketing hero sections that push the report action below the fold.
- Generic bento-box dashboards made from many unrelated rounded cards.
- Fake charts, decorative statistics, invented percentages, fabricated activity feeds, or empty graph placeholders.
- Repeated pill badges for every ordinary piece of text.
- Excessively rounded containers nested inside other rounded containers.
- Giant empty whitespace used to make a sparse design look premium.
- Random one-line captions, motivational slogans, “AI magic” phrases, or redundant explanations on every screen.
- Chatbot avatars, sparkle icons, robot illustrations, and AI branding as decoration.
- Small uppercase labels everywhere, tiny gray helper text, low-contrast metadata, or excessive font-size variation.
- An icon-only navigation dock with no visible labels.
- Stock illustrations or generic hero artwork that do not help a reporting task.

These are not rules against all gradients, cards, or rounded shapes. Use an element only when it serves a clear visual or interaction purpose. The design should be distinctive through hierarchy, typography, restrained colour, spacing, real content, and careful interaction details—not decorative effects.

## B3. Design principles

1. **Task-first:** The most common citizen action is reporting a waste problem. Make that action immediately visible.
2. **Plain language:** Use direct labels such as “Report a problem”, “Add a photo”, “Choose the location”, and “My reports”.
3. **Low cognitive load:** Ask only for data needed to submit and resolve a report. Show useful choices instead of making users remember category names.
4. **Visible system status:** Make upload, AI analysis, submission, review, assignment, and resolution states understandable.
5. **Error recovery:** Explain what went wrong and how to continue. Preserve entered form data after recoverable failures.
6. **Real data only:** Every dashboard number and report card must be backed by actual database records. When there is no data, show a helpful empty state.
7. **Accessible by default:** Aim for WCAG 2.2 AA. Support keyboard, screen readers, zoom, visible focus, adequate contrast, and touch-friendly controls.
8. **Mobile first, desktop equally considered:** Design and implement the narrow layout first, then use available space intelligently at tablet and desktop sizes. Do not simply stretch the phone layout across a desktop.
9. **Consistent copy:** All non-AI interface text is authored, reviewed, and static. AI output is clearly labeled as a suggestion and never becomes unexplained UI copy.

## B4. Visual direction

Use a restrained civic/environmental palette. A suggested starting point (adjust after research and contrast checks):

- Deep leaf green for primary actions and selected states.
- Warm off-white or light neutral page background.
- White or near-white working surfaces.
- Dark charcoal for main text.
- Muted orange for attention/priority, not decoration.
- Accessible red for destructive/error states.
- Green/blue/amber status colours with text labels; never rely on colour alone.

Typography:

- Use a readable system font stack or a locally bundled open font with a permissive licence.
- Main page heading: approximately 30–38 px on mobile and 36–44 px on desktop.
- Section heading: approximately 22–28 px.
- Body text: 16–18 px; do not go below 16 px for essential instructions or form content.
- Supporting text: preferably 14–15 px, with sufficient contrast.
- Avoid tiny uppercase eyebrow text as a repeated visual device.

Spacing and controls:

- Use a consistent spacing scale, but avoid rigidly cardifying every element.
- Primary buttons should normally be at least 48 px high.
- Touch targets should comfortably exceed the WCAG 2.2 AA minimum where practical; aim for around 44–48 px for primary touch controls.
- Keep forms single-column on phones.
- Use clear field labels above fields; placeholders are not labels.
- Use persistent labels and inline validation messages.
- Use photographs as real report evidence, not decorative backgrounds.

---

# PART C — PRODUCT DEFINITION

## C1. Product vision

**NagarWatch** is a mobile-first civic waste-reporting and municipal issue-management platform. It helps residents submit structured reports about local waste problems and helps municipal administrators review, prioritize, assign, track, and document their resolution.

The product has two roles:

- **Citizen:** submits reports and tracks their own reports.
- **Administrator:** manages all reports, records team assignments, updates statuses, and documents resolutions.

There are no separate worker accounts in v1. “Assigned team” is an administrative text/selection field, not a worker login.

## C2. Problem being solved

Waste problems may be reported through fragmented channels, with limited visibility into whether a complaint was reviewed, assigned, or resolved. NagarWatch creates a consistent report record containing the issue type, location, optional image evidence, and a transparent status history for the submitting citizen and authorized administrators.

## C3. Goals

- Let a citizen submit a useful report in a short mobile flow.
- Capture a location accurately using GPS or manual map placement.
- Allow an optional photograph and optional Gemini-assisted classification.
- Give administrators a single queue to review and manage reports.
- Preserve an auditable status/update history.
- Let a citizen track only their own reports.
- Give administrators a map of all report locations.
- Keep the core product usable when Gemini is unavailable or its free quota is exhausted.
- Keep recurring service cost at zero using free plans and open-source tools.

## C4. Non-goals for v1

- Public browsing of other citizens’ reports or a public incident map.
- Sanitation-worker accounts or worker mobile application.
- Real municipal dispatch integration or automatic forwarding to a real government office.
- Public comments, chat, likes, followers, or social networking.
- Payments, subscriptions, SMS, WhatsApp, or paid email delivery.
- Live worker location tracking.
- Route optimization or collection scheduling.
- Predictive waste analytics or AI agents.
- Training a custom vision model.
- Automatic acceptance/rejection or automatic severity decisions by AI.
- Production-grade protection against large distributed denial-of-service attacks.

## C5. Success criteria

The MVP is successful when:

1. A citizen can register, sign in, submit a report with a category and location, and see it in their report history.
2. A citizen can submit without a photograph and without AI.
3. An administrator can find the report, review it, assign a team, update status, and add resolution evidence.
4. The citizen sees the latest public status and timeline for their own report.
5. Two administrators cannot silently overwrite one another’s stale changes.
6. Repeated submissions/retries do not create duplicate report rows.
7. Repeated AI requests for the same report do not produce repeated Gemini calls while a result/job already exists.
8. Citizens cannot access other citizens’ private reports, images, or internal notes.
9. The application works at narrow mobile sizes and desktop sizes with no broken navigation or hidden controls.
10. Images are processed in the browser, stored only in the private Supabase Storage bucket, and rendered only through authorized access. Gemini receives no image unless the user explicitly consents.
11. The repository contains a working `SETUP_GUIDE.md` that enables a new developer to configure and run the generated project from its own root directory.

---

# PART D — USER EXPERIENCE AND SCREENS

## D1. Global navigation and floating dock

A floating dock is a deliberate part of the product identity and must be implemented as functional navigation, not a decorative floating pill.

### Citizen mobile dock

Use a fixed floating dock near the bottom edge with four destinations/actions:

1. **Home**
2. **My reports**
3. **Report** — visually emphasized as the primary action, but still clearly labeled
4. **Profile**

Requirements:

- Icon plus visible text label for every destination. Do not use unlabeled icons as the only cue.
- Clear active state for the current destination.
- Respect `env(safe-area-inset-bottom)` on iOS-style devices.
- Keep enough room below page content so the dock never covers the last card, form button, dialog action, or footer content.
- The dock must not cover the on-screen keyboard. When a text field is focused and the keyboard opens, adapt or hide the dock without losing navigation access.
- It must not obstruct screen-reader focus or keyboard focus. Follow WCAG 2.2 Focus Not Obscured guidance.
- Keep it visually restrained: solid/mostly opaque surface, subtle border/shadow only if needed for separation. No glass blur or neon glow.
- Use real button/link semantics and `aria-current="page"` for the selected destination.
- On report submission and other focused workflows, the dock may be hidden if it obstructs completion, with a clear back/close route.

### Citizen tablet/desktop navigation

Do not stretch the mobile floating dock across a wide desktop screen. Use a compact horizontal header/navigation or a restrained left navigation rail, with the primary **Report a problem** action prominent. Maintain the same information architecture and labels as mobile.

### Administrator navigation

Desktop: a simple persistent left sidebar or navigation rail with:

- Overview
- Reports
- Map
- Account / Sign out

Mobile: use a compact bottom dock or responsive menu with visible labels for the same core destinations. The administrator does not get the citizen “Report” central action. Keep the admin workflow practical, not decorative.

## D2. Citizen pages

### 1. Home

Purpose: make reporting the obvious first action and show a citizen’s own recent activity.

Required content:

- NagarWatch brand/header and account access.
- One concise heading explaining the service.
- Large **Report a problem** primary action.
- Recent reports belonging to the signed-in citizen.
- Helpful empty state when the citizen has no reports.
- A clear route to My reports.

Do not include a public incident map, fake metrics, testimonials, slogans, decorative charts, or a giant marketing hero.

Suggested copy (use consistently, not randomly):

- Heading: “Report a waste problem in your area.”
- Supporting text: “Add the location and a few details. You can follow the report here.”
- Primary action: “Report a problem”.

### 2. New report

Use one calm, focused, mobile-first form. Prefer a short multi-step flow only if testing shows it improves clarity; do not make a short form unnecessarily long.

Fields:

- **Problem category** — required.
- **Location** — required. Allow browser geolocation and a manual draggable/clickable map pin. Do not require geolocation permission.
- **Photograph** — optional but encouraged. Accept JPEG, PNG, and WebP. Show preview, remove, and replace controls.
- **Description** — optional, with a reasonable maximum length and visible character count if useful.
- **AI analysis consent** — explicit, separate, optional consent before sending the image to Gemini. Do not pre-check it.

Categories (stable machine identifiers and user-facing labels):

- `overflowing_bin` — Overflowing bin
- `illegal_dumping` — Illegal dumping
- `uncollected_waste` — Uncollected waste
- `open_burning` — Open burning
- `blocked_drain` — Waste blocking a drain
- `other` — Other

Validation:

- A category is required.
- A valid location is required.
- Description is optional and bounded (e.g. 500 characters).
- A photograph is optional.
- Enforce file type and size before upload and validate again on the server/storage boundary as far as the platform supports.
- Process the selected image in the browser BEFORE any upload. Decode it, apply orientation, resize its longest edge to at most 1600 px, re-encode it as JPEG at a sensible quality (start around 0.82), and strip EXIF/metadata through re-encoding. The normalized output should usually be around 1–1.5 MB; enforce a hard maximum of 5 MB after processing. If processing fails, explain the issue and allow the user to retry or submit without a photograph.
- Only the normalized JPEG derivative is uploaded. Do not upload or retain a second full-resolution original in NagarWatch. The original selected file stays local in the browser and is discarded from the app workflow after successful processing/upload. Revoke temporary object URLs and release image/canvas resources.
- Use browser-native APIs where practical (`createImageBitmap` or `HTMLImageElement` + canvas and `canvas.toBlob`). Do not use a paid image-processing API or Supabase paid image transformations. Include a fallback for browsers without `createImageBitmap`.
- Never silently change the selected location.
- Preserve entered form values if upload/submission fails.

Submission behaviour:

- Show an explicit upload/submission state.
- Disable the submit action while the same request is in flight.
- Create and retain one idempotency key for the logical submission; reuse it for network retries.
- If the request is retried, return the already-created report rather than creating another.
- Display the report ID and confirmation after success.
- Do not send a Gemini request automatically as a side effect of report submission.

### 3. My reports

Show only reports owned by the signed-in citizen.

Each report row/card includes:

- Report reference/ID.
- Category.
- Submitted date.
- Status with readable text.
- Thumbnail when a photograph exists.
- Last public update date.

Include useful filters only if they are needed; a simple status filter is sufficient for v1. Provide loading, empty, error, and populated states.

### 4. Report detail

Show:

- Report ID and current status.
- Category and citizen description.
- Original photograph if present.
- Location preview/map pin for that report.
- Submitted date and last update.
- Chronological public status timeline.
- Public resolution note and optional resolution photograph when resolved.
- A **Still not resolved** action when the status is resolved. This creates a review request for an administrator; it does not let the citizen alter status directly.

Do not expose:

- Reporter email or private account details.
- Internal administrator notes.
- Other citizens’ pending reports.
- Private storage paths or service credentials.

### 5. Profile/account

Keep it minimal:

- Display name.
- Signed-in email (private to the user).
- Sign out.
- Basic account information.

No unnecessary profile completion score, avatars, social fields, or preferences in v1.

## D3. Administrator pages

### 1. Overview

Use a compact operational overview with actual database-derived counts only:

- Total reports.
- Pending review.
- Assigned / in progress.
- Resolved.

Below the counts:

- Reports awaiting review.
- Recently updated reports.
- High-severity or administrator-prioritized reports.
- A compact map preview or link to the full incident map.

If no data exists, show zero and an empty state. Never create example counts in production mode.

### 2. Reports queue

A practical searchable/filterable table on larger screens and readable stacked rows/cards on phones.

Columns/content:

- Report ID.
- Category.
- Submitted date.
- Area/landmark if provided.
- Administrator-confirmed severity.
- Status.
- Action to open.

Filters:

- Status.
- Category.
- Severity.
- Date range or a simple recent/older filter if straightforward.

Search by report ID and category/description. Use server/database pagination. Do not fetch the entire table for every request.

### 3. Report review/detail

Show the submitted report and controls to:

- Review the photograph and description.
- Inspect the selected location.
- View Gemini’s suggestions when available, clearly marked as unverified suggestions.
- Confirm or change the category.
- Set severity (`low`, `medium`, `high`).
- Assign a sanitation team/crew as plain text or from administrator-maintained options.
- Change status through allowed transitions.
- Add a public update message.
- Add an internal note that citizens can never see.
- Reject with a required reason.
- Record resolution details and an optional after-cleaning photograph.

Administrator actions must require confirmation only when destructive or irreversible. Do not add confirmation dialogs to every normal status change.

### 4. Incident map (administrator only)

This is the only all-reports map in v1.

- Display all reports the administrator is authorized to access.
- Markers can be filtered by status/category/severity.
- Selecting a marker opens a concise report detail panel.
- Do not create artificial hotspot clusters or density statistics. If clustering is used, it must be derived from actual coordinates and explained.
- Use Leaflet and OpenStreetMap tiles subject to the OSM tile usage policy.
- Always show `© OpenStreetMap contributors` attribution visibly.

### 5. Account

Show admin account details and sign out. Do not provide a UI that allows admins to promote arbitrary users unless an explicitly secured owner-level role-management feature is added (not required for v1).

## D4. Copy and content rules

- All normal interface copy must be authored, stable, plain, and purposeful.
- Never generate random captions, motivational text, fake urgency, fake notifications, or rotating phrases.
- Never use an AI-generated sentence as a heading, placeholder, status, or error message.
- AI descriptions appear only in an explicitly labeled “AI suggestion” area and must be editable/overridable.
- Error messages must state what happened and how to recover. Example: “The photo is larger than 5 MB. Choose a smaller image.”
- Avoid technical error details in the citizen UI.

---

# PART E — REPORT LIFECYCLE AND BUSINESS RULES

## E1. Status values

Use these exact machine values:

- `pending`
- `assigned`
- `in_progress`
- `resolved`
- `rejected`

Display labels:

- Pending review
- Assigned
- In progress
- Resolved
- Rejected

## E2. Allowed transitions

- New report starts as `pending`.
- `pending` → `assigned`, `in_progress`, or `rejected`.
- `assigned` → `in_progress` or `pending` (if assignment is withdrawn).
- `in_progress` → `resolved` or `assigned`.
- `resolved` → `in_progress` only after an administrator reviews a citizen’s “still not resolved” request or otherwise records a justified reopen action.
- `rejected` is terminal in v1. If an appeal/re-submit feature is later needed, create a new report or a separately specified appeal workflow.

Every transition must be validated on the server/database, not only in React.

## E3. Required transition data

- Rejection requires `rejection_reason`.
- Resolution requires `resolution_note`.
- Assignment requires `assigned_team` (or an explicit “not assigned” decision when entering `in_progress` directly).
- Status updates create an append-only timeline record in the same database transaction as the report change.
- Internal notes are stored separately or have strict visibility rules and must never be returned by citizen-facing queries.

## E4. Citizen unresolved flag

A citizen can request a review after a report is marked resolved. Store a separate record with report ID, requester ID, reason, and timestamp. Prevent repeated identical open requests from creating spam. Admin can acknowledge it and optionally reopen the report to `in_progress`.

---

# PART F — TECHNICAL ARCHITECTURE AND ZERO-COST RULES

## F1. Preferred stack

Use the following unless a current, verified compatibility issue requires a documented substitution:

| Layer | Preferred choice | Role |
|---|---|---|
| Frontend | React + TypeScript + Vite | Web app |
| Styling | Tailwind CSS or a small, consistent CSS system | Responsive design |
| Icons | Lucide React | Consistent interface icons |
| Routing | React Router | Citizen/admin routes |
| Data/auth/storage | Supabase | PostgreSQL, Auth, object storage |
| Server-side sensitive operations | Supabase Edge Functions + PostgreSQL RPC | Gemini proxy, secure mutations, rate limits |
| Map display | Leaflet + OpenStreetMap | Manual location selection and admin map |
| AI | Gemini Developer API free tier | Optional image classification |
| Static hosting | Cloudflare Pages Free | Frontend hosting |
| Tests | Vitest + React Testing Library + Playwright (or equivalent) | Automated verification |

Do not add a separate FastAPI server, Firebase, Redis, paid geocoder, commercial map SDK, or vector database in v1.

## F2. Strict zero-cost policy

The target is no recurring service bill. Use free tiers and open-source dependencies only.

- Do not enable paid overages or automatic paid fallback.
- Do not choose a paid model or paid Gemini feature.
- Do not use a custom paid domain; a free provider subdomain is acceptable.
- Do not use paid email, SMS, push notification, analytics, map, storage, or CAPTCHA services.
- Do not make an external paid service mandatory for the core workflows.
- Do not add a payment method unless the user explicitly requests it.
- If a selected provider requires a payment method to access a needed capability, stop and document the issue; choose an alternative or retain a manual fallback.
- Before finalizing architecture, verify current free-tier quotas and terms from official provider documentation. Record date checked, quota, limitations, and official URL in `SETUP_GUIDE.md`.
- Treat quotas as finite and account-specific. Do not promise unlimited use.
- The application must continue to support manual report categorization and submission when Gemini is unavailable or exhausted.

The implementation should be deliberately small enough for a student/hackathon demo, not marketed as unlimited production infrastructure.

## F3. Supabase

Use Supabase for:

- Email/password authentication.
- PostgreSQL database.
- Private image storage.
- Row Level Security.
- Database RPC functions.
- Edge Functions for server-side Gemini calls and security-sensitive workflows.

Verify current free-tier limits at build time using: https://supabase.com/pricing and https://supabase.com/docs/guides/functions/limits

Do not rely on undocumented limits. Mention free project inactivity pausing and the absence of paid-plan backups in the setup guide if those remain true at the time of verification.

## F4. Gemini

Use a Gemini model that is actually available on the account’s free tier at implementation time. Keep the model identifier configurable as an Edge Function secret or server-side setting. Do not hardcode an outdated model as a permanent assumption.

Official pricing/terms: https://ai.google.dev/gemini-api/docs/pricing

Important privacy requirement: the Gemini free tier may use submitted content to improve Google products. Before sending an image, disclose this and ask for explicit consent. Do not send user email, display name, exact coordinates, report ID if avoidable, or other personal information with the image. Strip EXIF metadata before analysis/upload where feasible. The app must have a manual path that does not transmit the image to Gemini.

### Exact image-to-Gemini processing path

1. The persistent source for report evidence is the private `report-images` Supabase Storage bucket.
2. The citizen explicitly chooses **Analyze photo with AI** after reading the consent notice. This is not automatically triggered by upload or report submission.
3. The frontend calls the authenticated `request_ai_analysis` Edge Function with only the `report_id`; it does not send a public image URL or the Gemini key.
4. The Edge Function verifies the user's JWT, confirms the caller owns the report (or is an authorized admin), confirms consent, checks rate/global quota, and atomically claims the report's AI job.
5. The Edge Function downloads the normalized JPEG from the private Supabase bucket after authorization. It verifies the object exists, is within the size cap, and has a valid JPEG signature.
6. It sends the image bytes inline as `inline_data`/`inlineData` (base64) to the Gemini Developer API `generateContent` request, together with a short constrained prompt. Do not use the Gemini Files API for v1 and do not upload a second persistent copy to Google's File API.
7. Send only the image and the minimum task prompt. Never send the citizen's name/email, exact coordinates, landmark, auth token, internal notes, or unnecessary report metadata to Gemini.
8. Validate the model's JSON response against a strict schema. Store only the small structured suggestion fields and processing metadata in PostgreSQL (`ai_category`, `ai_severity`, `ai_description`, `ai_processed_at`); do not store the Gemini request body or base64 image in the database.
9. Discard the Edge Function's in-memory image bytes after the request completes. NagarWatch does not create another persistent AI image copy. Google receives the image content for inference and handles submitted content under the account's applicable Gemini API terms.

Google's current pricing page explicitly says that Free Tier content may be used to improve Google products, while Paid Tier content is not used for that purpose. Therefore the consent notice must not claim that a free-tier image remains exclusively inside NagarWatch or that Google never retains/reviews it. Users must have a working manual path that never sends their image to Gemini. If this privacy trade-off is unacceptable for the project, disable Gemini image analysis rather than hide the disclosure. Official references: https://ai.google.dev/gemini-api/docs/pricing and https://ai.google.dev/gemini-api/docs/get-started

Gemini is an assistant, not an authority:

- It may suggest whether an image appears waste-related.
- It may suggest one of the supported categories.
- It may suggest a low/medium/high severity.
- It may return a short factual visual description.
- It must not approve/reject a report.
- It must not set the authoritative report status.
- It must not assign a sanitation team.
- It must not claim certainty or diagnose public health risk.
- All AI results are stored separately from administrator-confirmed values.

## F5. Maps and geolocation

Use Leaflet with OpenStreetMap. No Google Maps SDK or paid map platform.

The OSM standard tile endpoint is:

`https://tile.openstreetmap.org/{z}/{x}/{y}.png`

Requirements:

- Display visible `© OpenStreetMap contributors` attribution.
- Follow the current tile policy: https://operations.osmfoundation.org/policies/tiles/
- Respect browser caching and tile cache headers.
- Do not bulk download, scrape, prefetch, or provide offline tile downloads.
- Keep the tile URL configurable so the tile source can be changed without rewriting map components.
- Do not proxy tiles through Supabase Edge Functions.
- Use browser Geolocation API only after a user action and permission.
- Provide manual map-pin placement if location permission is denied.
- Do not use a paid geocoder or paid address-autocomplete API.
- A nearby landmark field may be entered manually.

OSM data is free to use, but standard tile servers are capacity-limited, best-effort, and do not provide an availability SLA. Explain that distinction in the setup guide.

---

# PART G — DATA MODEL

Implement migrations, constraints, indexes, triggers, RLS policies, and secure functions. The model below is the required baseline; you may normalize it further if the result is simpler and safer.

## G1. `profiles`

- `id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
- `display_name TEXT NOT NULL`
- `role TEXT NOT NULL DEFAULT 'citizen' CHECK (role IN ('citizen','admin'))`
- `suspended_at TIMESTAMPTZ NULL`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`

Create a safe profile on user registration. A client must never be able to change their own role. Role assignment for the first administrator must be performed through the Supabase SQL editor or a secure one-time server-side process documented in `SETUP_GUIDE.md`.

## G2. `reports`

Required fields:

- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `reporter_id UUID NOT NULL REFERENCES profiles(id)`
- `client_request_id UUID NOT NULL`
- `category TEXT NOT NULL CHECK (...)` using the six category identifiers in Part D
- `description TEXT NULL` with a server-enforced maximum length
- `latitude DOUBLE PRECISION NOT NULL`
- `longitude DOUBLE PRECISION NOT NULL`
- `landmark TEXT NULL`
- `status TEXT NOT NULL DEFAULT 'pending' CHECK (...)`
- `submission_state TEXT NOT NULL DEFAULT 'draft' CHECK (submission_state IN ('draft','submitted'))` — drafts are private to the owner and never appear in admin queues until finalized
- `severity TEXT NULL CHECK (severity IN ('low','medium','high'))`
- `assigned_team TEXT NULL`
- `photo_path TEXT NULL`
- `resolution_photo_path TEXT NULL`
- `resolution_note TEXT NULL`
- `rejection_reason TEXT NULL`
- `ai_category TEXT NULL`
- `ai_severity TEXT NULL`
- `ai_description TEXT NULL`
- `ai_processed_at TIMESTAMPTZ NULL`
- `version INTEGER NOT NULL DEFAULT 1`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`

Constraints/indexes:

- Unique `(reporter_id, client_request_id)` for submission idempotency.
- Index for `(reporter_id, created_at DESC)`.
- Index for `(status, created_at DESC)`.
- Index for category and severity filters as justified by query plan.
- Validate latitude and longitude ranges.
- Do not make status, severity, assignment, AI fields, or resolution fields client-writable.

## G3. `report_updates`

Append-only timeline records:

- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE`
- `actor_id UUID NULL REFERENCES profiles(id)`
- `from_status TEXT NULL`
- `to_status TEXT NULL`
- `message TEXT NOT NULL`
- `visibility TEXT NOT NULL CHECK (visibility IN ('public','internal'))`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`

Citizen-facing queries may only return `visibility='public'` and only for reports owned by the current citizen. Admins can view both. No client may rewrite/delete an update.

## G4. `report_review_requests`

For citizen “Still not resolved” requests:

- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE`
- `requester_id UUID NOT NULL REFERENCES profiles(id)`
- `reason TEXT NULL`
- `status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewed','dismissed'))`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- `reviewed_at TIMESTAMPTZ NULL`
- Prevent multiple open review requests for the same report/user where practical (partial unique index).

## G5. `ai_analysis_jobs`

For one controlled AI analysis per report:

- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `report_id UUID NOT NULL UNIQUE REFERENCES reports(id) ON DELETE CASCADE`
- `requested_by UUID NOT NULL REFERENCES profiles(id)`
- `status TEXT NOT NULL CHECK (status IN ('pending','processing','completed','failed'))`
- `attempts INTEGER NOT NULL DEFAULT 0`
- `lease_expires_at TIMESTAMPTZ NULL`
- `result JSONB NULL`
- `error_code TEXT NULL` (never store secrets or raw sensitive provider payloads)
- `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`

Use an atomic claim/lease process. A duplicate request for an in-progress job must return the existing job state; it must not call Gemini again. A completed result is reused. Permit a controlled retry only for eligible failure states and within user/global quotas.

## G6. `rate_limit_buckets` (or equivalent)

Use a private database table or atomic RPC implementation to store shared rate-limit state. It must not be exposed to authenticated browser users through direct table access. Use atomic updates/row locking. Do not implement rate limits using React state or Edge Function in-memory variables.

## G7. Storage and the complete image lifecycle

### G7.1 Where images are stored

Use **Supabase Storage**, not PostgreSQL bytea columns, not the frontend host, and not a public image host.

Create exactly one bucket for report evidence:

- Bucket ID: `report-images`
- Visibility: **private** (`public = false`)
- Allowed content type: `image/jpeg` only (the browser normalizes supported input formats to JPEG)
- Maximum object size: 5 MB
- Store only the normalized image derivative, not the camera/gallery original.

Current Supabase Free storage allowance is finite (the official pricing page currently lists 1 GB). Record the quota and date checked in `SETUP_GUIDE.md`; do not promise unlimited storage. The app should display a clear upload error if the bucket quota is exhausted. Do not silently fall back to a paid provider. Official references: https://supabase.com/pricing and https://supabase.com/docs/guides/storage/buckets/fundamentals

### G7.2 Object paths

Use deterministic, non-user-controlled paths:

- `{reporter_id}/{report_id}/before.jpg`
- `{reporter_id}/{report_id}/after.jpg`

The database stores only these storage paths in `reports.photo_path` and `reports.resolution_photo_path`. Never store a public URL or expiring signed URL in the database. Do not use the original filename as an object path.

### G7.3 Browser-side preprocessing before upload

The citizen/admin selects a JPEG, PNG, or WebP image. Before uploading:

1. Validate the input MIME type and reject unsupported formats such as SVG, GIF, PDF, HEIC unless explicit tested support is added.
2. Enforce a reasonable source-file limit (for example 12 MB) to avoid decoding huge files in a mobile browser.
3. Decode the image and respect its orientation.
4. Resize proportionally so the longest edge is no more than 1600 px.
5. Re-encode to JPEG, initially around 0.82 quality; reduce quality/dimensions if necessary to meet the 5 MB hard output limit.
6. Re-encoding must remove EXIF metadata, including GPS metadata. Do not copy metadata from the source file.
7. Preview the normalized file that will actually be uploaded.
8. Upload only the normalized output. The source file is not retained in Supabase or another cloud service.

Use native browser image APIs and canvas where practical; no paid image-processing service. Include a tested fallback when `createImageBitmap` is unavailable. Avoid blocking the UI during large-image processing and show a processing/upload progress state.

The browser check is for usability, not a security boundary. Enforce bucket size and content-type restrictions and perform server-side size/signature checks in the upload/finalization workflow. Do not trust a filename extension or the client MIME string alone.

### G7.4 Safe report submission and upload order

Implement a resumable two-phase submission so Storage policies can verify the report owner and failed uploads do not create duplicate reports:

1. Client creates and retains one `client_request_id` UUID for the logical submission.
2. `create_report_draft` creates (or returns, idempotently) a draft row owned by `auth.uid()`. It returns the stable `report_id`. A draft is visible only to its owner.
3. If a photo was selected, the browser preprocesses it and uploads the normalized JPEG to `{reporter_id}/{report_id}/before.jpg` using the authenticated user's session and `upsert: false`.
4. `finalize_report_submission` verifies the caller owns the draft, verifies the expected Storage object exists when a photo was selected, attaches `photo_path`, changes `submission_state` to `submitted`, changes report status to `pending`, and writes the initial public timeline event in one database transaction.
5. If no photo was selected, finalize immediately with `photo_path = NULL`.
6. If upload fails, preserve the draft and form values. Offer retry upload or “Submit without photo”. Retrying must reuse the same `client_request_id` and `report_id`; it must not create another report.
7. Admin list/detail/map queries must exclude drafts (`submission_state = 'submitted'` is required).
8. If the user abandons an incomplete draft, retain it only for a documented short period and implement a cleanup path for old drafts and their orphaned Storage objects. Do not silently delete a submitted report's evidence.

The administrator's resolution photo follows the same browser-side preprocessing and upload constraints. Only an authorized admin may upload the `after.jpg` object for a report they can manage. Attach the path and resolution note through the same atomic admin-resolution operation that records the status transition.

### G7.5 Private access and signed image delivery

The bucket must remain private. Define explicit RLS policies on `storage.objects`:

- A citizen can upload the `before.jpg` object only for their own existing draft and cannot overwrite arbitrary objects.
- A citizen can download their own submitted report's before/after evidence only.
- An administrator can view evidence for reports they are authorized to manage.
- Only an administrator can upload `after.jpg` evidence.
- A citizen cannot list or download another citizen's objects.
- Do not grant broad `bucket_id = 'report-images'` public access.

For `<img>` display, create short-lived signed URLs on demand after authorization (suggested expiry: 5 minutes). Signed URLs are bearer links until expiration, so never log them, persist them in the database, put them in public map payloads, or expose them in analytics. Refresh them when expired. Alternatively, use authenticated downloads where the UI can attach the user's JWT.

Supabase private buckets enforce access through Storage RLS; signed URLs give temporary access until expiry. Reference: https://supabase.com/docs/guides/storage/buckets/fundamentals and https://supabase.com/docs/guides/storage/security/access-control

### G7.6 Retention, deletion and quota behaviour

- Keep submitted before/after evidence while its report is retained, unless an admin performs an explicitly authorized evidence deletion under a documented retention policy.
- Delete incomplete draft objects when the draft cleanup runs.
- When an authorized report deletion is performed, delete its Storage objects as well; deleting the SQL row alone does not delete the file objects.
- Provide an administrator-visible storage usage/near-quota warning if feasible. At minimum document how to inspect Supabase Storage usage.
- On quota exhaustion, block new photo uploads with a clear error. Citizens may still submit without a photo; do not block the core reporting workflow.
- Do not create duplicate thumbnail files or store the original and compressed copy. For v1, use the normalized evidence image for both thumbnail and detail display; let CSS control display size.

### G7.7 No public image hosting

Do not upload report photos to public buckets, Cloudinary, Imgur, Firebase Storage, Google Drive, or another third-party image host. Do not embed Base64 image data in PostgreSQL rows. Supabase Storage is the single persistent image store for v1.

---

# PART H — SECURITY, ABUSE PREVENTION, RATE LIMITS, AND CONCURRENCY

## H1. Trust boundaries

Treat every browser request as untrusted, including requests from an apparently authenticated user.

Security enforcement must exist in the database or Edge Function, not only in the UI. RLS is mandatory for every exposed table. Service-role keys must never enter the browser bundle.

## H2. Authentication and authorization

- Citizen and administrator both authenticate through Supabase Auth.
- Default new account role is `citizen`.
- No self-service admin registration or role elevation.
- Protect admin routes in the UI and enforce admin role in database policies/RPC/Edge Functions.
- A hidden admin URL is not security.
- Suspended accounts cannot submit reports or request AI analysis.
- Keep sign-out available.

## H3. Citizen report limits

Use configurable, server-enforced initial limits. Suggested conservative defaults:

- Up to 3 new reports per 10 minutes per user.
- Up to 10 new reports per day per user.
- Maximum 5 MB per uploaded image before/at the storage boundary; compress on client first.
- One original image plus one optional resolution image per report.
- Duplicate detection should warn, not automatically reject, when another report of a similar category exists nearby and recently. Different citizens may legitimately report the same issue.

Make limits adjustable through configuration or a private settings table. Return HTTP 429 with a `Retry-After` value and a plain-language message. Do not silently discard user submissions.

If account verification or Turnstile is enabled, implement the verification on the server. Turnstile is optional/configurable because the project must remain usable in local development and must not depend on a paid CAPTCHA service. Official docs: https://developers.cloudflare.com/turnstile/

## H4. Administrator operations

Do **not** apply restrictive per-minute limits to normal administrator actions such as updating a status, changing severity, assigning a team, rejecting a report, or adding an internal/public note. These are ordinary database operations and the expected volume is low.

Protect them with:

- Server/database admin authorization.
- Allowed status-transition validation.
- Input length and type validation.
- Idempotency for requests where retries could duplicate side effects.
- Optimistic concurrency/version checks.
- Append-only audit/timeline records.
- A broad configurable emergency abuse safeguard only if truly necessary; it must not interrupt normal admin work.

Do not invent an arbitrary low admin rate limit such as 30 updates/minute.

## H5. Gemini limits

Suggested starting configuration (make it configurable and document that actual quotas depend on the selected model/account):

- One analysis job per report by default.
- Up to 5 new AI jobs per hour per user.
- Up to 20 per user per day.
- A conservative global request budget set below the verified current Google model quota.
- A small configurable concurrent request cap.

Implement per-user and global counters with atomic database operations. Do not rely on Edge Function memory. Do not hardcode quotas from an old model or a different user’s account. Verify current limits in Google AI Studio and official documentation before deployment.

Use limited retries with exponential backoff and jitter for transient errors. Respect provider retry hints. Do not repeatedly retry daily-quota exhaustion. When AI quota is unavailable, manual reporting and admin review continue to work.

## H6. Idempotent report creation

The client generates one UUID `client_request_id` for a logical submission and persists it while that submission is pending/retrying. The database unique constraint `(reporter_id, client_request_id)` is the authoritative duplicate prevention.

If the same request is received again, return the original report. Do not create a second report. The client must reuse the same key on a network retry; generating a new key on each retry defeats idempotency.

## H7. Admin concurrency

Use optimistic concurrency on `reports.version`:

- Read the current version when opening a report.
- Admin updates include `expected_version`.
- Database update succeeds only where `id` and `version=expected_version` match.
- Increment version on every successful mutation.
- Insert report timeline/audit row in the same transaction.
- If another admin changed the report first, return a conflict result (HTTP 409 or a structured RPC error).
- UI tells the admin the report changed, reloads latest data, and allows review. Never silently overwrite.

## H8. AI job concurrency

Use `UNIQUE(report_id)` and atomic job claiming. Exactly one request should claim a pending/eligible job. Concurrent requests should return the existing processing state or cached result. Use a finite processing lease so a crashed function does not lock the report forever. A retry must not exceed configured limits.

## H9. Image and text safety

- Accept only explicitly allowed raster input formats (JPEG, PNG, WebP for v1); normalize to JPEG before Storage upload.
- Validate source/output file size and image dimensions; enforce the 5 MB normalized upload cap in the bucket.
- Do not trust filename extension or client MIME type alone; validate the actual JPEG signature on the server-side path.
- Re-encode in the browser to strip EXIF, especially GPS metadata.
- Store only one normalized evidence image per before/after slot; do not store both original and derivative.
- Keep report evidence in the private Supabase Storage bucket with narrowly scoped Storage RLS.
- Generate short-lived signed URLs only after authorization; do not persist or log them.
- Never send personal identifiers or report coordinates to Gemini.
- Gemini receives image bytes inline from the Edge Function; do not put images in public URLs or use the Gemini Files API in v1.
- Explain that Gemini Free Tier content may be used to improve Google products; AI analysis must be optional and consent-based.
- Escape user text on output; do not render arbitrary user HTML.
- Bound all text fields.
- Avoid logging access tokens, keys, full images, or private report content.

## H10. Public data exposure

There is no public incident map in v1. The citizen application only shows the signed-in citizen’s own reports. The administrator sees all reports.

If an admin map is loaded, its data comes from an admin-authorized query. Do not expose a public `reports` endpoint or unrestricted Supabase view. Keep the location coordinates private to report owner and administrators.

---

# PART I — API AND DATABASE OPERATIONS

Use a small number of clear operations. Sensitive transitions should go through RPC or Edge Functions with explicit validation. Avoid duplicating business rules across React and SQL.

Required logical operations (names may vary, but behaviour must exist):

- `create_report_draft` — authenticated citizen; idempotent using `(reporter_id, client_request_id)`; creates a private draft and returns a stable `report_id`.
- `finalize_report_submission` — authenticated citizen; verifies draft ownership and any uploaded private Storage object (including server-side file signature/size checks through the Edge Function), attaches `photo_path`, sets `submission_state='submitted'` and `status='pending'`, and inserts the initial timeline row atomically. It must be safe to retry.
- `discard_report_draft` — owner-only; discards an abandoned draft and removes its unsubmitted Storage object through a secure server-side operation.
- `get_authorized_image_url` — owner/admin only; checks report access and generates a short-lived signed URL for the correct private image path. Do not return permanent/public image URLs.
- `admin_finalize_resolution` — admin-only; validates/attaches optional `after.jpg`, records resolution note, transitions status to resolved, increments report version, and inserts the timeline update atomically.
- `get_my_reports` — returns only caller-owned reports with pagination.
- `get_my_report_detail` — returns caller-owned report and public timeline only.
- `request_ai_analysis` — verifies user ownership, consent, quotas, job deduplication, then invokes Gemini securely.
- `admin_list_reports` — admin-only paginated/filterable queue.
- `admin_get_report` — admin-only detail including internal notes and AI suggestions.
- `admin_update_report` — admin-only status/category/severity/assignment/update; checks allowed transition and expected version; writes update atomically.
- `citizen_request_review` — owner-only unresolved request for a resolved report.
- `admin_review_request` — admin-only review and optional reopen action.
- `admin_get_map_reports` — admin-only minimal coordinate/report data for visible map bounds and filters.

Response shape should be consistent. Use proper HTTP status codes where an Edge Function is used. Use structured errors with a stable `code`, user-safe `message`, and optional `retry_after`/`current_version`.

Use pagination (e.g. 25 records per request, max 50). Never return unbounded reports or full image blobs from the database.

---

# PART J — RESPONSIVE AND ACCESSIBILITY REQUIREMENTS

## J1. Viewports to test

At minimum, test:

- 320 px wide narrow mobile.
- 360–390 px common mobile widths.
- 430 px large phone.
- 768 px tablet portrait.
- 1024 px laptop/tablet landscape.
- 1366 px desktop.
- 1920 px wide desktop.

Do not assume a single device. Use fluid widths and sane max-widths.

## J2. Reflow and typography

- No horizontal page overflow at 320 CSS px except where a genuinely two-dimensional control (such as a map) requires it.
- Desktop tables transform into readable mobile cards/rows; do not squeeze six columns into a phone.
- Use at least 16 px for primary body and form text.
- Maintain readable line lengths on desktop.
- Use responsive image sizing and stable aspect ratios.

## J3. Accessibility

Target WCAG 2.2 AA:

- Text contrast and non-text control contrast meet required ratios.
- Keyboard access to all interactive controls.
- Visible focus state; do not remove outlines without an equivalent.
- Focus must not be obscured by the floating dock, sticky header, bottom sheet, or modal.
- Touch target size meets WCAG 2.2 AA minimum, with larger targets preferred for primary controls.
- Inputs have persistent labels and programmatic associations.
- Errors are associated with their fields and announced appropriately.
- Statuses are conveyed by text and not colour alone.
- Images have useful alt text when meaningful; decorative images have empty alt.
- Modals and bottom sheets manage focus correctly and close accessibly.
- Respect reduced-motion preference.

## J4. Floating dock acceptance

- Each dock item works and routes to its correct page.
- Correct item shows active state.
- Labels are visible.
- It remains reachable and does not overlap content.
- It respects safe-area insets.
- It adapts when keyboard is visible.
- It is keyboard and screen-reader accessible.
- Desktop uses appropriate non-floating navigation rather than an oversized phone dock.

---

# PART K — TESTING AND ACCEPTANCE

## K1. Required automated tests

Use tools suitable for the chosen stack. At minimum:

- Unit tests for input validation, category mapping, status transition rules, error mapping, and rate-limit logic.
- Component tests for report form, dock navigation, status badge, and loading/empty/error states.
- Integration tests for idempotent report creation and optimistic concurrency where a local/test Supabase environment is available.
- RLS tests for citizen/admin separation.
- Playwright (or equivalent) end-to-end tests for the principal flows.

## K2. End-to-end scenarios

1. Citizen registers and signs in.
2. Citizen submits a report without a photo or AI.
3. Citizen submits a report with a photograph and location.
4. Citizen sees only their own reports.
5. Citizen opens a report and sees the public timeline.
6. Admin signs in and sees the report in the queue.
7. Admin changes category/severity, assigns a team, and moves status.
8. Admin resolves a report with a resolution note and optional after-photo.
9. Citizen sees the resolution update.
10. Citizen submits a “Still not resolved” request.
11. Admin reviews and reopens/dismisses the request.
12. Gemini succeeds and produces a validated suggestion.
13. Gemini quota/error path leaves manual report submission functional.
14. Duplicate report request returns the same report.
15. Two concurrent admin edits result in one success and one conflict, not silent overwrite.
16. Concurrent AI requests for one report produce one provider call/job.
17. Citizen cannot open admin routes or mutate admin-only fields.
18. Citizen cannot access another citizen’s pending report or private image.
19. Admin map shows authorized report markers only.
20. Mobile dock does not cover a form action or keyboard-focused control.

## K3. Manual QA

Check real browser behaviour at narrow and wide viewports. Verify no dead controls, no console errors, no broken routes, no inaccessible forms, and no fake data in production mode.

## K4. Build completion commands

Create suitable package scripts and document their actual names. Expected equivalents:

- development server
- type check
- lint
- unit/component tests
- end-to-end tests
- production build

Do not put unimplemented scripts into the README. Run every available check and fix failures. If an end-to-end test requires external Supabase credentials that are not available, provide a clearly documented local/manual verification path and state exactly what could not be executed.

---

# PART L — REQUIRED `SETUP_GUIDE.md` CONTENT

**This file must be generated by you after you have created the codebase.** It must describe this actual project, not a hypothetical application and not a repository that the user must clone from somewhere else.

Write it for a user who has just received the generated source folder/ZIP and has not configured any hosting or backend services yet.

It must include these sections, in this order:

## L1. What the user needs before starting

- Required software (Node.js LTS version actually tested, npm version if relevant, Git optional, Supabase CLI if used).
- Which provider accounts are needed.
- Which steps are free and any signup/payment-method caveats discovered during verification.
- Explain that the user starts from the generated project folder; do not tell them to clone a repository that does not yet exist.

## L2. Run the generated project locally

Give exact commands from the generated project root, for example:

```bash
npm install
cp .env.example .env.local
npm run dev
```

Only include commands that actually work in this codebase. For Windows PowerShell, include the correct copy command or a cross-platform alternative. Explain where to open the local URL.

## L3. Create and configure Supabase

- Create a free Supabase project.
- Record the project URL and anon/publishable key.
- Explain the distinction between browser-safe anon/publishable key and secret service-role key.
- Apply the exact migrations generated in this repo (using the chosen CLI/dashboard workflow).
- Create/configure the private `report-images` Storage bucket with `public=false`, `image/jpeg` as the allowed content type, and a 5 MB per-object limit.
- Apply the generated Storage RLS policies for citizen before-photo uploads to their own draft, owner/admin downloads, and admin-only after-photo uploads.
- Confirm the generated two-phase image flow: create draft → upload normalized JPEG → server-side validation/finalize; verify failed uploads can be retried without creating duplicate reports.
- Verify private images cannot be downloaded anonymously and signed URLs expire as documented.
- Verify RLS is enabled.
- Configure Auth settings and redirect URLs.
- Create the first admin account and promote it using the exact secure procedure implemented by this repo. Never ask the user to expose service-role keys in the browser.

## L4. Configure Gemini

- Create/get a Gemini API key through the official developer console.
- Explain which free-tier model the code currently supports and how to change it if needed.
- Add the key only as a Supabase Edge Function secret.
- Deploy the actual Edge Function name(s).
- Explain exactly how the Edge Function reads the normalized image from the private Supabase bucket and sends its bytes inline to Gemini.
- Explain that no Gemini Files API copy is created, that the app stores only the normalized image in Supabase, and that Google's Free Tier may use submitted content to improve products.
- Explain explicit image-analysis consent and Google's applicable free-tier data handling.
- Explain quota exhaustion and manual fallback.

## L5. Configure optional bot protection

If Turnstile was implemented, explain how to create free site/widget keys, configure allowed hostnames, set secrets, and verify the server-side Siteverify flow. Explain the local development behaviour. If it was not implemented, do not invent configuration steps.

## L6. Configure map behaviour

- Explain Leaflet and OpenStreetMap tile use.
- Show where the tile URL/configuration lives.
- Explain visible attribution and current tile usage policy.
- Explain that OSM data is free but standard tile service capacity is limited and has no SLA.
- Explain that location permission is optional and manual pin placement is available.

## L7. Deploy the frontend

- Create the free Cloudflare Pages project using the actual build command/output directory.
- Connect Git only if the user chooses to; provide a dashboard/direct upload or CLI alternative where supported.
- Configure actual environment variables.
- Configure SPA route fallback/redirects if required by the router.
- Configure production Supabase auth redirect URLs and allowed origins.
- Explain how to test the deployed site.
- Use the provider's free subdomain; no custom domain purchase.

## L8. Pre-hosting checklist

Include a checklist for:

- Supabase project created.
- Migrations applied.
- RLS verified.
- Storage policies verified.
- Admin account securely created.
- Gemini key configured server-side.
- Turnstile configured if present.
- Environment variables set.
- Auth redirect URLs configured.
- Build, lint, typecheck, and tests pass.
- Citizen/admin workflows tested.
- No secrets committed.
- Free-tier usage and inactivity limitations understood.

## L9. Troubleshooting

Include actual likely errors and remedies for:

- Missing environment variables.
- Supabase URL/key mismatch.
- RLS permission denied.
- Storage upload rejected.
- Auth redirect mismatch.
- Gemini invalid key/quota/unsupported model.
- OpenStreetMap tile unavailable.
- Cloudflare SPA route 404.
- Build/type errors.

## L10. Maintenance and cost controls

- How to rotate a leaked key.
- How to monitor free-tier usage.
- How to export the database manually if automated backups are not included in the verified free tier.
- What happens when the project is paused due to inactivity.
- Which optional feature gracefully degrades when a quota is reached.
- State clearly that free tiers have finite quotas and are not an unlimited production guarantee.

The guide must not include placeholders such as `<YOUR_GITHUB_REPOSITORY_URL>` as a required step. It may explain optional Git initialization/publishing, but the application must run from the generated folder without a remote repository.

---

# PART M — FINAL AGENT RESPONSE

When implementation is complete, report:

1. What was built.
2. Main application routes and role flows.
3. Database migrations and security controls created.
4. Tests and build commands executed, with pass/fail results.
5. Any tests that could not be run and why.
6. Exact local startup command.
7. The location of `SETUP_GUIDE.md` and other docs.
8. Any remaining manual provider setup needed before hosting.
9. Any free-tier caveats verified during implementation.

Do not claim the app is deployed unless you actually deployed it. Do not claim every test passed unless you ran it. Do not claim zero-cost unlimited operation; state the verified free-tier boundaries.

---

# REFERENCE LINKS FOR THE AGENT

These are starting references, not substitutes for checking current documentation during implementation.

## Product and civic design

- FixMyStreet platform overview: https://fixmystreet.org/overview/
- FixMyStreet public service: https://www.fixmystreet.com/
- GOV.UK form structure: https://www.gov.uk/service-manual/design/form-structure
- Nielsen Norman Group usability heuristics: https://www.nngroup.com/articles/ten-usability-heuristics/
- Nielsen Norman Group recognition vs recall: https://www.nngroup.com/articles/recognition-and-recall/
- Material 3 navigation bar: https://m3.material.io/components/navigation-bar/overview

## Accessibility

- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- WCAG 2.2 understanding documents: https://www.w3.org/WAI/WCAG22/Understanding/
- Target Size (Minimum): https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html

## Technical providers

- Supabase pricing: https://supabase.com/pricing
- Supabase Edge Function limits: https://supabase.com/docs/guides/functions/limits
- Supabase Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Gemini API pricing and free tier: https://ai.google.dev/gemini-api/docs/pricing
- Gemini API documentation: https://ai.google.dev/gemini-api/docs
- Cloudflare Pages limits: https://developers.cloudflare.com/pages/platform/limits/
- Cloudflare Pages pricing: https://developers.cloudflare.com/pages/functions/pricing/
- Cloudflare Turnstile: https://developers.cloudflare.com/turnstile/
- OpenStreetMap tile usage policy: https://operations.osmfoundation.org/policies/tiles/
- OpenStreetMap copyright/attribution: https://www.openstreetmap.org/copyright

---

# END OF BUILD PRD

**Agent instruction, final reminder:** Build the complete working NagarWatch application in the current workspace. Do not produce only a plan. Do not require the user to clone a repository that you have not created. Generate the full codebase and a real, project-specific `SETUP_GUIDE.md` together as deliverables.

---

# ADDENDUM (2026-12-07) — implemented visual direction and architecture updates

This addendum records the final design system and supersedes any conflicting
statement earlier in this document (notably any light-theme references in the
original Part B/J notes).

## Visual direction: dark claymorphism (dark-only)

- Dark-only interface; there is no light-mode toggle or light-theme variant.
- Deep green-charcoal surfaces (`#0c120e` page, `#161d17`/`#1d2620` raised),
  sage text accents (`#a9cf9e`), moss primary surfaces (`#4d7d55` with light
  text). Statuses are muted and always paired with text labels.
- Clay depth is reserved for the dock, primary buttons, form panels, stat
  tiles and the landing preview: subtle surface gradient, 1 px hairline,
  inset top highlight + bottom shade, one soft drop shadow, press state that
  deepens the inset. Lists, tables and timelines stay flat with hairlines.
- Typography: Space Grotesk for display (headings, stat numbers), Inter for
  UI and body - the same families loaded in `index.html`. No neon, no glow,
  no glassmorphism, no gradient blobs, no sparkles.

## Navigation

- One floating dock on every screen size (citizen: Home / My reports /
  Report / Profile; admin: Overview / Reports / Map / Account), always
  visible labels, `aria-current` active state, safe-area support, keyboard
  awareness (slides away while typing, stays in the accessibility tree).
  No sidebar, no duplicate navigation systems.

## Performance architecture

- Route-level code splitting: every authenticated page is its own chunk;
  landing + auth ship in the eager bundle (~518 kB min / 151 kB gzip).
- Leaflet (~148 kB min / 43 kB gzip) loads only on routes that render a map.
- Report images load lazily with async decoding and reserved space.
- Targets: LCP < 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 (see DESIGN_RESEARCH.md).

## Additive backend change (kept)

- Migration `20261206000014_admin_roles.sql` adds `admin_set_user_role` and
  `admin_list_user_roles` (admin-only RPCs with last-admin and
  self-demotion guards) powering the Access-control panel on
  `/admin/account`. All original migrations, RLS, RPCs and rate limits are
  unchanged.
