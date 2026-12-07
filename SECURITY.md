# NagarWatch — Security

Audience: maintainers and reviewers. This document describes the security
model as actually implemented in this codebase (see `supabase/migrations/`
and `supabase/functions/` for the enforcement code).

## 1. Roles and trust boundaries

| Actor | Authentication | Can do |
| --- | --- | --- |
| Anonymous visitor | none | Sign up / sign in. Nothing else — all data RPCs require a JWT. |
| Citizen | Supabase Auth (email/password) | Create/attach images to **own** reports; read **own** reports, public timeline, own images; request re-review of own resolved reports; request AI analysis on own report. |
| Administrator | Supabase Auth + `profiles.role='admin'` (not suspended) | Everything above for **all** reports: queue, review, status transitions, teams, public updates, internal notes, resolution evidence, incident map, permanent report deletion (`admin_delete_report`), storage cleanup, AI analysis on any report. **Cannot** promote, demote, remove or modify any account's role, including their own. |
| Super Admin (owner) | Supabase Auth + `profiles.role='super_admin'` (not suspended) | Everything an administrator can do, plus role management: appoint ordinary administrators and demote them via `admin_set_user_role`. Super admin accounts themselves are **immutable** through the RPC — provisioning/revoking is a one-time SQL-owner procedure (§ Super Admin bootstrap). |
| Edge Function (`report-ai-analysis`, `cleanup-report-images`) | Caller's JWT + service-role key server-side | The only components with provider keys; validate auth, ownership, consent, quotas, then act. |
| Service role (key) | secret, server-side only | Used exclusively by the Edge Functions to bypass RLS **after** their own authorization checks. |

Every browser request is treated as untrusted even when authenticated. The
UI's route guards (`src/App.tsx`) decide where users *land*; the database
RLS + security-definer RPCs decide what they *can do*.

## 2. RLS and privilege model

- RLS is **enabled on every table** in `public` and on `storage.objects`
  policies for the bucket. `rate_limit_buckets` additionally has **no grants
  at all** to `anon`/`authenticated`/`service_role` — only definer functions
  touch it.
- **Role hierarchy enforcement** (migration `20261207000015_super_admin.sql`):
  - `profiles.role` domain: `citizen` / `admin` / `super_admin` (check constraint).
  - `admin_set_user_role(text, text)` is `SECURITY DEFINER` with a pinned
    `search_path` and re-derives the caller's authority from their own profile
    row (never from client-supplied values): only an active **super admin**
    may change roles; super admin accounts are immutable through the RPC;
    self-changes are rejected; every accepted change writes a row to
    `role_audit` (actor, target, old role, new role).
  - `admin_list_user_roles` returns the admin/super-admin roster with roles;
    callable by any active admin, so the UI can render the hierarchy.
  - Direct table writes to `profiles.role` are blocked twice: column grants
    limit `authenticated` to `display_name`, and the `profiles_protect_role`
    trigger (defense in depth) rejects role/suspension changes from any
    caller whose own profile is not an active super admin.
  - `role_audit` has RLS enabled, **no policies and no grants** — only
    SQL-owner contexts can read it.
  - `is_admin()` counts both admin tiers; `is_super_admin()` is the new gate.
  - Ordinary signup provisions `role='citizen'` via the `handle_new_user`
    trigger default; no code path can create a privileged account through
    signup.
- `reports`, `report_images`, `report_updates`, `report_review_requests`,
  `ai_analysis_jobs`: citizens get SELECT only, restricted to their own rows;
  internal notes (`visibility='internal'`) are filtered by the RLS policy
  itself, so a citizen cannot query them through any path.
- **No INSERT/UPDATE/DELETE privileges** on those tables for `authenticated`:
  every mutation flows through `security definer` RPCs that re-validate
  ownership, enums, lengths, status transitions, and concurrency. Verified by
  `tools/smoke-tests*.sql` ("citizens cannot INSERT/UPDATE directly…").
- `profiles`: clients can SELECT their own row and UPDATE **only the
  `display_name` column** (column-level grant). Role/suspension changes are
  blocked by the missing column grant, by the `profiles_protect_role`
  trigger, and by RLS. The first admin is promoted via the Supabase SQL
  editor only (documented in SETUP_GUIDE §3.6).
- `is_admin()` is a security-definer function so policies can call it without
  recursion; a suspended admin is not an admin.

## 3. Server-enforced business rules (cannot be bypassed from the browser)

- **Status transitions**: `pending→assigned|in_progress|rejected`,
  `assigned→in_progress|pending`, `in_progress→resolved|assigned`,
  `resolved→in_progress` (justified reopen only), `rejected` terminal —
  validated inside `admin_update_report` with the row locked `FOR UPDATE`.
- **Required data**: rejection reason, resolution note, assigned team, reopen
  justification — enforced server-side, re-validated by the UI only for
  guidance.
- **Optimistic concurrency**: every report mutation requires
  `expected_version`; a stale value raises structured `VERSION_CONFLICT`
  with the current version; the UI offers reload, never overwrite.
- **Idempotency**: `reports (reporter_id, client_request_id)` UNIQUE is the
  authoritative duplicate guard; `create_report` replays return the original
  row. The client reuses one key per logical submission (retry-safe) and
  clears it only after success.
- **Rate limits** (server-side, atomic `consume_rate_limit` with row locks):
  3 reports/10 min and 10/day per user; 5 review requests/day; AI: one job
  per report, 5/hour and 20/day per user, a global daily budget, a bounded
  attempt count, and a processing lease so a crashed function cannot wedge a
  report. Admin status updates are deliberately NOT per-minute throttled
  (ordinary low-volume database operations, per PRD H4).
- **Soft duplicate warning**: nearby recent same-category reports produce a
  warning, never an automatic rejection.

## 4. Secrets handling

- Browser bundle contains **only** the Supabase URL + anon/publishable key
  (public by design) and public configuration (tile URL, map defaults,
  compression settings). `.env.example` documents no-secret-required config.
- The Supabase **service-role key** and the **Gemini API key** exist only as
  Edge Function secrets (`npx supabase secrets set`). They are never placed
  in `VITE_*` variables, browser storage, source control, or logs.
- Edge Functions read `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` from the
  platform-injected environment (operators never set these manually).
- The AI job's `error_code` column stores stable short codes only — never
  raw provider payloads; images are never logged.

## 5. Images and privacy

- One **private** bucket (`report-images`): `public=false`,
  `file_size_limit=5242880`, `allowed_mime_types={'image/jpeg'}` — enforced
  at the storage boundary in migration `20261206000013_storage.sql`.
- Object paths are deterministic (`{user_id}/{report_id}/before.jpg|after.jpg`)
  and stored in PostgreSQL (`reports.photo_path`, `report_images`); no public
  URLs are ever stored or exposed. Viewing uses **short-lived signed URLs**
  (10-minute TTL, in-memory cache) minted only for rows the caller's RLS
  policies allow: storage SELECT is gated by folder-ownership
  (`storage.foldername(name)[1] = auth.uid()`) or `is_admin()`.
- **Client-side pipeline before upload** (browser Canvas only): type/size
  validation → true content decode (a renamed text file fails) → resize to
  ≤1600 px longest edge → re-encode JPEG (configurable quality) → preview,
  replace, remove. Canvas re-encoding **strips EXIF metadata including GPS**
  from the uploaded copy; the original full-resolution file never leaves the
  device.
- Gemini receives **only** image bytes plus a static instruction — no email,
  name, coordinates, or report id. Consent is explicit, separate, never
  pre-checked, and stamped as `reports.ai_consent_at`; the UI discloses
  Google's free-tier data-use terms. A manual path (no AI) always exists.
- Failure handling: storage and database are separate transactions. The
  upload is idempotent (`upsert: true` on the deterministic path),
  `attach_report_image` is idempotent and safe to retry, a post-creation
  upload failure offers retry/continue-without-photo, and the admin-only
  `cleanup-report-images` function reconciles orphaned objects against the
  database (with caps) — the DB-referenced state is never deleted
  automatically.

## 6. Abuse prevention summary

| Vector | Control |
| --- | --- |
| Report spam | 3/10 min + 10/day per user (DB, atomic), HTTP 429 + `Retry-After`, plain-language message |
| Duplicate rows on retry | Idempotency key + DB unique constraint |
| Timeline tampering | Append-only; no UPDATE/DELETE grants; internal rows RLS-hidden |
| Cross-tenant reads | RLS on every table + RPC ownership checks (`NOT_FOUND` for foreign ids, not `FORBIDDEN`, to avoid existence leaks where applicable) |
| Admin impersonation | No self-service role changes (column grant + trigger + RLS); admin RPCs re-check `is_admin()` in the DB |
| Concurrent admin overwrites | Version-checked updates + conflict UI |
| AI quota abuse | Unique job per report + claim/lease + per-user/global counters + attempt cap; no provider retry on 429 |
| Image abuse | Private bucket, JPEG-only sniffed MIME, 5 MB cap, ownership-folder policies, deterministic paths |
| XSS | React escapes output by default; no `dangerouslySetInnerHTML` anywhere; AI text is length-bounded and control-character-sanitized before storage |

## 7. Known limitations (honest list)

- **No Turnstile/CAPTCHA** (deliberate, PRD-optional): automated abuse is
  mitigated by rate limits and (optional) email confirmation, not by
  bot-verification.
- **No distributed DDoS protection**: Supabase/Cloudflare platform limits
  apply; application-level rate limiting is not an anti-DDoS system.
- **Signed URLs are bearer tokens**: anyone holding a non-expired URL can
  view that object until it expires (10 min). This is the standard
  signed-URL trade-off; URLs are minted only for authorized viewers.
- **EXIF stripping is best-effort by re-encode**: the compressed JPEG the
  app uploads carries no EXIF/GPS; if canvas re-encoding were unavailable in
  some future browser, the fallback refuses instead of uploading the
  original.
- **Free-tier dependencies**: no backups, project pausing after inactivity,
  provider quota ceilings (documented in SETUP_GUIDE L1/L10).
- **Non-bypassable `auth.uid()` spoofing**: not possible — `auth.uid()` reads
  the server-set JWT claim; clients cannot set `request.jwt.claim.sub` on
  PostgREST/edge paths (the GUC override exists only in the local test
  stub).


## Super Admin bootstrap (one-time, documented procedure)

The first super admin is provisioned by the project owner with a single
statement in the Supabase SQL editor (Dashboard → SQL). The editor runs with
table-owner privileges and no JWT identity, which is exactly the context the
policy design expects. **Never** provision super admins through the app, and
never more than the owner requires — ordinary administrators are appointed
in-app by the super admin.

```sql
-- 1. Find the account id by email (verify before updating).
select id, email from auth.users where email = 'owner@example.com';

-- 2. Promote it to super admin.
update public.profiles
set role = 'super_admin'
where id = (select id from auth.users where email = 'owner@example.com');

-- 3. Verify.
select email, role from public.profiles where role = 'super_admin';
```

Revoking or transferring super admin: the same SQL-editor path
(`update ... set role = 'admin'` or `'citizen'`). Every in-app role change by
a super admin is recorded in `public.role_audit`; audit review is an
SQL-owner operation:

```sql
select created_at, actor_id, target_id, old_role, new_role
from public.role_audit
order by created_at desc;
```

Verified by the database smoke suite (`npm run db:smoke`, 124 assertions):
an ordinary administrator cannot demote/remove/modify the super admin, cannot
promote users, cannot change their own role; anon callers are blocked at the
execute-grant layer; direct table writes are blocked by grants and the
trigger layer; signup metadata cannot grant a privileged role; a suspended
super admin cannot invoke role management or even list the roster; the audit
log is append-only for clients (no read, rewrite or delete); accepted changes
are audited with actor, target and old/new role.
