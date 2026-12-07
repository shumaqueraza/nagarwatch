# NagarWatch — immediate fix TODO

- [x] Citizen `/reports` uses **5 reports per page** with real pagination.
- [x] Admin `/admin/reports` uses **5 reports per page** with real pagination.
- [x] Mobile report queue cards visually match citizen report rows (larger spacing, no crowding).
- [x] Mobile sign-in/sign-up: brand mark visible, logo + “NagarWatch” centered.
- [x] Add admin report deletion: database RPC + migration 16 + UI + cascade behavior.
- [x] Apply migration 16 remotely (`admin_delete_report`).
- [x] Re-run typecheck/lint/unit tests/build.
- [x] Re-run database smoke suite with delete-report assertions (**124/124 passing**).
- [x] Verify admin delete in the real browser UI (two-step confirm, success banner).
- [x] Update README/SETUP/SECURITY counts and migration list for migration 16.
- [x] Remove QA seed reports from production database so final database is empty.
- [x] Commit and push `main` (`4ec9fac`).
- [x] **Gemini AI setup**: key verified, `GEMINI_API_KEY` + `GEMINI_MODEL` secrets set, both Edge
      Functions deployed.
- [x] **Switch to the highest free-tier-quota model**: `gemini-3.5-flash-lite` (~500 requests/day
      free tier vs ~20 for the Flash family — Google no longer publishes per-model tables).
- [x] Improve Edge Function 400 handling so an unreadable photograph is reported as a transient
      provider problem instead of “check your API key”.
- [x] Live end-to-end verification: real Gemini suggestion returned in ~1.5 s, consent gate enforced
      (403 `CONSENT_REQUIRED`), repeat call reuses the completed job.
- [x] Docs updated: SETUP_GUIDE §4.2 model rationale, secret list, troubleshooting table.
- [ ] Confirm live Cloudflare Pages serves the latest bundle — currently still serving the older
      bundle; retry/connect the Pages deployment if this persists.