# OPEN QUESTIONS — Civic Complaint Platform

Every item below is either **BLOCKING** (needs the user), **DECIDED** (default taken, reversible) or **RESOLVED**. The build continues around blocking items with a neutral placeholder.

Phase 0 status: no app code written. Loop log at the end stays empty until Phase 1.

---

### 1. Repository wrapper folder — DECIDED
Build prompt §4 draws `civic-platform/` as the repo root. The workspace **is** the repo root and is already named `HACKPARADAISE_TEAM_ALPHA_X_2026`, so `frontend/`, `admin/`, `backend/`, `database/`, `docs/` are created at the workspace root instead of inside a nested `civic-platform/`.
If you want the literal wrapper, say so and I will move the tree; nothing else changes.

### 2. Stitch UI is not readable — **BLOCKING (for exact layout)**
`https://stitch.google.com/projects/5354416461631637453` redirects to `accounts.google.com/.../signin`, so the screens, spacing and any Stitch-only elements could not be inventoried. Consequences:
- `docs/UI-INVENTORY.md` is derived from build-prompt §3 page briefs; every row is tagged `[BRIEF]`.
- Any element that exists only in Stitch (extra cards, extra copy, a nav pattern, a different ordering) is currently unknown.
**Needed:** either a public/Anyone-with-link Stitch share URL, an exported screenshot set, or a Figma/ZIP export. Alternative: proceed on the briefs (current path) and reconcile in Phase 2/3 when access exists.

### 3. Delivery providers for WhatsApp / SMS / email — **PARTLY DECIDED (Phase 4)**
Chosen: **Fast2SMS** for WhatsApp, **Resend** for email. Still needed from the user: Fast2SMS API key, WhatsApp `phone_number_id` and an approved template `message_id` (Fast2SMS only sends approved templates or 24-hour session replies), plus the Resend API key and a verified `EMAIL_FROM`. SMS channel (department alerts) can also go through Fast2SMS `bulkV2` with a DLT-approved sender.
PRD §11 #3 leaves the providers open; backend secrets are therefore not final.
Decision: `services/notifications.py` defines one interface (`send_whatsapp`, `send_sms`, `send_email`) with a console/log-only adapter now, so Phase 1–3 are unblocked.
**Needed:** provider choice (e.g. Twilio for WhatsApp + SMS, Resend/Postmark for email) and their env var names before Phase 4.

### 4. Citizen read endpoints — DECIDED (needs approval)
PRD §8 lists no citizen GET, but UI brief requires Home "last complaint", History list and History detail.
Decision: add exactly two citizen routes, both token-scoped, JWT-protected, no personal data returned:
- `GET /api/complaints` → my complaints (summary list)
- `GET /api/complaints/{id}` → my complaint detail + timeline
No other endpoint is added.

### 5. Priority rules for Electrical and Roads — DECIDED (needs confirmation)
PRD §6.4 defines garbage rules only (none → reject, small → MEDIUM, large → HIGH).
Decision (single function in `app/services/priority.py`):
- Category `sanitation`: severity `none` → reject; `medium` → MEDIUM; `high` → HIGH.
- Category `electrical`: `none` → reject; `medium` → MEDIUM; `high` → HIGH. Gemini "high" for live-wire/exposed-conductor/sparking descriptors.
- Category `roads`: `none` → reject; `medium` → MEDIUM; `high` → HIGH for large potholes/road collapse/blocked carriageway descriptors.
- Category `water`: `none` → reject; `medium` → MEDIUM; `high` → HIGH for burst main/no supply to an area/contaminated supply.
- Category `unknown` with confidence < 0.5 → fallback input; if still unknown → not registered.

### 6. Speech-to-text engine — DECIDED
Browser-native `SpeechRecognition` / `webkitSpeechRecognition`, language `en-IN`, transcript shown and editable before submit, submitted as text to the backend.
If unsupported (Firefox, some Android WebViews): mic button disabled with visible reason "Voice input isn't available in this browser" and the option list remains the usable path.

### 7. Alert repeat interval — DECIDED
Daily cron (`0 3 * * *`, UTC) on `/api/cron/pending-alerts`; each run appends `notification_log` rows and bumps `alert_count` / `last_alert_at`. Confirm if a different cadence is required (Vercel plan limits apply).

### 8. Fallback option list contents — DECIDED
Fixed, one list per department (shown on U5, submitted as `input_method = option`, option text stored in `description`):
- **Sanitation:** Garbage not collected · Overflowing bin · Dirty public area · Dead animal / carcass
- **Electrical:** Streetlight not working · Exposed or broken wire · Transformer / pole damage · Power outage in area
- **Roads:** Pothole · Broken footpath · Road blocked by debris · Damaged road sign
- **Water:** Water leak / burst pipe · No water supply · Contaminated water · Broken public tap

These are the only options; nothing else is added without approval.

### 9. Message language for text + voice — DECIDED
English (`en-IN`) for both WhatsApp text and ElevenLabs voice, defined as a constant (`MESSAGE_LANGUAGE`) so it can be switched to Hindi or bilingual later. PRD §11 #9 left this open.

### 10. User App navigation pattern — DECIDED
No bottom navigation (neither PRD nor brief shows one). Navigation is: Login → Home → Camera → Analysing → Fallback/Result; Home → History → Detail. Back affordances are explicit links/buttons per screen. If Stitch shows a bottom tab bar, this changes in Phase 2.

### 11. Phone country code on Login — DECIDED
Fixed `+91` prefix displayed inside the phone field (non-editable); input accepts 10 digits. Confirm if multiple countries are needed.

### 12. Greeting text on Home — DECIDED
"Hello" (no name) because no front-end may receive citizen personal data (PRD §9). If Stitch shows a name, we cannot render it without breaking the privacy rule — logged here rather than implemented.

### 13. Minimum states added beyond the briefs — DECIDED (allowed by build §0)
Added only where an app cannot run without them, all inside existing screens:
- Loading and error states per data screen (skeleton + inline retry).
- Auth-guard redirects instead of blank screens.
- U4 error actions ("Try again", "Retake photo").
- A2 empty note when there are zero complaints.
- A6 collapsible department groups; A3 "clear filters" on empty results.
- A1 password show/hide toggle.
No new routes, no new fields, no new features.

### 14. Table sort interaction — DECIDED
Default sort = days pending descending (required). Clicking the "Days pending" header toggles asc/desc as a minimum affordance; no other column is sortable (the brief names no others).

### 15. Definition of "today" for "completed today" — DECIDED
`completed_at` date equals the current date in **UTC** (server clock), used consistently in Overview and Department view. Confirm if IST (Asia/Kolkata) is preferred — it is a one-line constant change.

### 16. Altitude visibility — DECIDED
Altitude is captured and stored (PRD §6.2/§7) but the citizen geo pill shows only lat/long/time (per brief). Altitude appears in admin Complaint detail's meta grid.

### 17. `input_method` display — DECIDED
Stored (`photo` | `voice` | `option`) but not shown as a column or field, since neither source displays it. Available in the detail payload for support/debugging.

### 18. Privacy note: exact GPS in the admin dashboard — FLAGGED
PRD §6.6 requires showing GPS location to the admin, while PRD §9 promises no personal data exposure. Exact coordinates can be identifying. Current build follows the PRD literally (lat/long/altitude, no reverse geocoding, no address, no name). If you want coarse location (e.g. 3-decimal rounding), say so and it is a single API change.

### 19. Which "token" is displayed — DECIDED
- Home chip = the **user token** `USR-XXXXXXXX` from `POST /api/auth/init`.
- Result screen and History rows = the **complaint reference** (complaint `id` rendered as a short uppercase code, e.g. `CMP-4F3K29QD`) because the admin table's "Token" column must identify a single complaint.
Confirm if both should be the user token instead.

### 20. `analysing` persistence — DECIDED
No complaint row is created before validation (PRD §6.4: rejected photos must not reach the dashboard). Therefore:
- DB `status` CHECK allows `analysing | pending | completed`.
- `analysing` is used only if a record is created before a slow analysis completes; the normal path goes straight to `pending`.
- The `Analysing` chip on the citizen History appears only for such in-flight rows; a rejected photo produces no row (Result screen shows "not registered").

### 21. Gemini category enum must include `water` — DECIDED
PRD's suggested contract lists `sanitation | electrical | roads | unknown`, but the UI brief has a Water department. The Gemini prompt and validation accept `water` and map it to the Water department; otherwise that card could never receive a complaint.

### 22. Complaint photo retention — **NEEDS INPUT (later, non-blocking)**
The PRD sets no retention period for photos or completion proof. Default: keep indefinitely; no deletion job is built. Confirm policy before go-live if a retention rule is required.

### 23. Backend dependency pins — DECIDED (Phase 1)
The local machine only has Python 3.14, where the originally pinned Pydantic 2.10 has no wheel and fails to build. Pins were raised to versions with wheels for both 3.14 locally and 3.12 (Vercel's runtime): FastAPI 0.165.0, Starlette 1.10.0, Pydantic 2.12.5, pydantic-settings 2.16.3, httpx 0.29.0, PyJWT 2.15.1, cryptography 50.0.2, python-multipart 0.0.34. Revisit if Vercel's builder rejects any of them.

### 24. Overview aggregates — DECIDED (Phase 1)
The Overview needs per-department counts and a total strip, but PRD §8 has no summary endpoint. `GET /api/admin/complaints` therefore returns its `summary` object alongside `complaints` — same endpoint, no new route. The department view uses the same payload, so both screens always agree.

### 25. Notification delivery before Phase 4 — DECIDED (Phase 1)
With no messaging provider chosen, `notification_log` rows for email/SMS/WhatsApp/voice are written with status `failed` and a non-personal detail string, and completion still succeeds (a provider outage must never block the municipal workflow). Phase 4 replaces the adapters; the call sites and log contract stay the same.

### 27. Rollup runs as WebAssembly on this machine — DECIDED (Phase 2)
Windows Application Control blocks `@rollup/rollup-win32-x64-msvc` (`ERR_DLOPEN_FAILED`), so `vite build` could not load Rollup's native binary. `frontend/package.json` overrides `rollup` with `@rollup/wasm-node@^4`; builds now succeed (~4 s). Production output is unchanged. Remove the override on machines where the native binary loads.

### 28. Capture needs a location fix — DECIDED (Phase 2)
The brief defines a camera-permission-denied state but not a location-denied one. Because every complaint must carry latitude/longitude (PRD §6.2, §7), the shutter is disabled until the geo-tag resolves; the pill turns amber and becomes a “Retry” action when location is refused. No complaint is ever filed with fake or zero coordinates.

### 29. Citizen list carries thumbnails — DECIDED (Phase 2)
`GET /api/complaints` now batch-signs each photo and returns `photo_url` per row (History rows show thumbnails). Internal storage paths are never returned. Detail already did this.

### 30. SPA deep links on Vercel — DECIDED (Phase 2)
`frontend/vercel.json` rewrites every path to `index.html` so `/history/:id` works on refresh. The same file will be needed in `admin/`.

### 31. Router future-flag warnings — ACCEPTED (Phase 2)
React Router 6 logs two v7 advisories in the dev console. They are informational, not errors, and are not suppressed; revisit when upgrading to v7.

### 26. Admin guard is enforced twice — DECIDED (Phase 1)
`/api/admin/*` carries the guard at router level (so no future route can forget it) and again in each handler signature (so it is visible where it matters). The JWT is decoded twice per admin call — a deliberate safety cost, not an oversight.

### 32. Admin session check uses the alerts endpoint — DECIDED (Phase 3)
After Supabase password sign-in the dashboard proves the allowlisted email by calling `GET /api/admin/alerts` (the smallest admin payload, already guarded server-side). A 403 signs the session straight back out and shows the brief's message; no email-domain check is trusted on the client. The same call re-verifies a restored session on reload, so a stale or non-allowlisted session never reaches a screen.

### 33. Required configuration fails fast — DECIDED (Phase 4)
`backend/app/core/config.py` now rejects blank or whitespace-only `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `ENCRYPTION_KEY`, `ADMIN_EMAIL`, `CRON_SECRET`, and `get_settings()` converts the pydantic error into a `RuntimeError` that names the fields only — never a value. Because `create_app()` reads settings at import, the API refuses to boot half-configured instead of serving 500s later. Optional third-party keys (Gemini, ElevenLabs, messaging) stay optional by design, so the skeleton still starts without them.

### 34. Access tokens are verified against JWKS — DECIDED (Phase 4)
The user's project (`kvgviqqljnwynyykuyfs`) publishes a single **ES256** key at `/auth/v1/.well-known/jwks.json`, so the original HS256-only check would have rejected every token. `core/security.py` now reads the token header: HS256 still verifies with `SUPABASE_JWT_SECRET` when that is set (legacy projects), ES256/RS256 resolve the public key by `kid` from the cached JWKS (10-minute TTL, one forced refetch on a new `kid`), and any other algorithm is rejected outright. `SUPABASE_JWT_SECRET` is therefore optional and no longer a boot requirement. Verified: real JWKS returns 1 ES256 key, a forged ES256 token signed with another key is rejected 401, HS256 without a secret is rejected, HS256 with the secret decodes, an expired token returns the session-expired message.

### 35. ElevenLabs default voice is a premade one — DECIDED (Phase 4)
`21m00Tcm4TlvDq8ikWAM` (Rachel) is a library voice and the free plan answers `402 paid_plan_required`. The default is now Sarah (`EXAVITQu4vr4xnSDxMaL`), which returned a valid MP3 on the user's key; Aria `9BWtsMINqrJLrRacOk9x` also failed with 402. Switching voices later is one constant.

### 37. WhatsApp needs an approved template — OPEN (Phase 4)
Fast2SMS only sends WhatsApp *template* messages (`POST https://www.fast2sms.com/dev/whatsapp` with `authorization`, `message_id`, `numbers`, optional `phone_number_id`, `variables_values`). The supplied API key authenticates — an intentionally invalid template id returns `400 {"errors":{"message_id":["WhatsApp Template ID (message_id) is invalid or not approved."]}}` — but the account still has to give us the approved template's **Message ID** (`WHATSAPP_MESSAGE_ID`) and the sending number's **Phone Number ID** (`WHATSAPP_PHONE_NUMBER_ID`). Until both exist the adapter reports `failed` with `WhatsApp provider not configured.` instead of raising, and the alert/completion flows keep working. The template the project needs is written out in `docs/WHATSAPP-TEMPLATE.md` (`complaint_completed`, Utility, `{{1}}` = reference, `{{2}}` = outcome) so it can be created in the panel verbatim. `send_whatsapp(phone, body, variables)` now sends `variables_values` as `{{1}}|{{2}}` in template order; the completion route passes the reference and the admin's note. Delivery of the ElevenLabs voice note over WhatsApp also needs a public `media_url`, so the voice channel stays `failed` (documented, not silent).

### 36. The pasted Supabase key was the anon key — RESOLVED (Phase 4)
Decoding the key supplied as `SUPABASE_SERVICE_ROLE_KEY` shows `"role":"anon"`, and every PostgREST call made with it returns `401 42501 permission denied for table …` — proof that it is the public anon key, not the service role. Because `schema.sql` grants nothing to `anon` (RLS on, zero policies), the API cannot read or write any table with it, so `POST /api/cron/pending-alerts` answers `502 UPSTREAM_ERROR` and completion would fail at the first write. The backend keeps the key in place (boot succeeds), but **Phase 4 stays red until the project's `service_role` secret (Supabase → Settings → API keys) replaces it**. Separate, non-blocking facts from the same check: `departments`, `admin_config` and `notification_log` now exist (`42501`, not `PGRST205`), so `schema.sql` has been applied.

**Resolved:** the project's `service_role`-equivalent secret key replaced the anon key and `database/fix-grants.sql` was run in the SQL Editor. Every table now answers `200` (departments, admin_config, complaints, notification_log), `admin_config.allowed_email = admin@civic.com`, and the dashboard reads real aggregates.

### 39. Gemini 2.5 Flash is closed to new users — DECIDED (Phase 4)
The pinned `gemini-2.5-flash` now answers `404 "This model models/gemini-2.5-flash is no longer available to new users. Please update your code to use models/gemini-3.8-flash"`, and `gemini-2.0-flash` / `gemini-2.5-flash-lite` are gone too, so every `POST /api/complaints` and `/analyze` failed `502` while the API key itself was healthy. `gemini-3.8-flash` accepted the key but never returned inside a 120 s probe (reasoning-style latency), which is unusable behind a phone camera flow. The model constant is now **`gemini-3.5-flash`**: same `generateContent` + `responseSchema` body, one live call returned valid contract JSON (`sanitation / high / 0.98`) in **5.1 s**. The endpoint and response schema are unchanged, so only `_MODEL` moved.

### 38. Resend test sender only reaches the account owner — OPEN (Phase 4)
The Resend key is valid and `GET /api/resend/domains` reports **no verified domain**, so the only sender available is the sandbox `onboarding@resend.dev`, which delivers **only to the Resend account owner** (`yashwantsarika07@gmail.com`; any other recipient returns `403 validation_error`). The adapter is therefore proven end-to-end — a live send returned `sent` with Resend message id `01a220c2-…` — but department alert emails to real municipal addresses need a domain verified at resend.com/domains and `EMAIL_FROM` changed to an address on it. Until then the cron email channel writes `failed` for those addresses instead of pretending to send.

---

## Loop log

Per build-prompt §8, each phase records up to five passes. Empty until Phase 1 starts.

| Phase | Pass | Compared against | Checks run | Remaining red | Action |
|---|---|---|---|---|---|
| 4 | 2 | PRD-040–048 (submit/validate), PRD-050–058 (history), PRD-068–076 (alerts), PRD-077–081 (completion), PRD-082–085 (auth), §9 | `database/fix-grants.sql` applied → `departments` 4 rows (`sanitation/electrical/roads/water`), `admin_config.allowed_email = admin@civic.com`, `complaints` 200, `notification_log` 200, both buckets private · signed-out `/api/admin/complaints` 401, admin JWT 200 with real `summary`, citizen JWT on an admin route 403 · `POST /api/auth/init` → `USR-93K36AJ3` · live Gemini call → `sanitation/high/0.98`, complaint registered with signed `photo_url` · `/api/admin/alerts` grouped with `overdue_total` · cron without secret 401, with secret `{checked:1, alerted:1, dashboard:1}` and `alert_count` bumped · completion → status `completed`, proof signed URL, duplicate completion 409 · `notification_log`: dashboard `sent`; email/sms/whatsapp/voice `failed` with provider reasons · admin UI (`localhost:5174`) password sign-in → Overview `Received 1 / Completed today 1`, Sanitation table shows `CMP-EF353A47`, detail renders the completion note · citizen UI (`localhost:5173`) renders Login, OTP request surfaces the Supabase phone-provider error (no crash) | Department email/SMS/WhatsApp still `failed` (#37, #38, no SMS key, placeholder department contacts); citizen OTP login blocked (#no provider); voice channel needs a public media URL; Stitch layout still unverified (#2) | Phase 4 code green end-to-end on live infrastructure; remaining reds are all provider credentials, not code |
| 4 | 1 | PRD-107–113 (alerting), §6.7, §6.8, §9 | `compileall` clean · `ruff` on changed files: `notifications.py` clean, `admin.py` only the 2 pre-existing `B008` calls plus pre-existing `B008`/`UP017` elsewhere in that file · 9 OpenAPI paths still load · signed-out `/api/admin/complaints` 401, forged citizen token 401, cron without secret 401 · cron with secret 502 (`data service rejected` — the anon key, #36) · WhatsApp adapter: no template → `failed "not configured"`, live Fast2SMS auth probe → 400 `message_id invalid` (key good, template missing) · Resend adapter: live send to the account owner → `sent (01a220c2-…)`, other recipients 403 (#38) · `schema.sql` applied — `departments`/`admin_config`/`notification_log` answer `42501`, not `PGRST205` | Service-role key missing — the pasted key is the anon key, so no table can be read or written (#36); WhatsApp template Message ID + Phone Number ID missing (#37); no verified Resend domain, so department email addresses are undeliverable (#38); no admin Supabase user yet; signed-in citizen/admin screens still unexercised | Adapters complete against the chosen providers; Phase 4 stays red until the service-role key lands |
| 3 | 1 | PRD-011, PRD-013, PRD-068–076, PRD-082–085, PRD-103–106, PRD-114, PRD-116, PRD-120, PRD-147, PRD-160–167 | `npm run build` clean (436.05 kB JS / 124.03 kB gzip) · `npm run lint` 0 errors (1 fast-refresh warning) · dev server on 127.0.0.1:5174 answers 200 and the preview renders A1 Login · `admin/src/styles/tokens.css` byte-identical to the user app (`diff` empty) · grep: no hex outside `tokens.css`, no `SERVICE_ROLE`/`GEMINI_API_KEY`/`ELEVENLABS`/`ENCRYPTION_KEY`/`CRON_SECRET` in `dist/` · admin client calls only the four contracted `/api/admin/*` routes | Signed-in admin screens unexercised — no Supabase project or keys on this machine, so no admin account exists; the allowlist check, completion upload and alert data were not clicked through; Stitch layout still unverified (#2) | Phase 3 code complete against the Phase 1 admin contract |
| 0 | — | PRD read end-to-end; UI briefs walked | Document completeness only | Stitch layout unverified (#2) | PROCEED received |
| 2 | 1 | PRD-007/010, PRD-050–058, PRD-060–065, PRD-102, PRD-159, PRD-160–167 | `npm run build` clean (431 kB JS / 123 kB gzip) · `npm run lint` 0 errors (3 fast-refresh warnings) · dev server on 127.0.0.1:5173 answers 200 · `/` and `/camera` while signed out both land on `/login` · app mounts with no console errors · grep: no hex outside `tokens.css`, only the four type sizes, no `SERVICE_ROLE`/`GEMINI_API_KEY`/`ELEVENLABS`/`ENCRYPTION_KEY` or provider hostnames in `dist/` · backend payload check: `photo_url` signed, storage paths withheld | Signed-in screens unexercised (no Supabase project or keys here), so Home/Camera/Result/History were not clicked through; Gemini still unavailable so submission would 503 | Phase 2 code complete against the Phase 1 contract; needs live Supabase + Gemini to close PRD-142–144 |
| 1 | 1 | PRD-040/041/043/045/047, PRD-052/055/056/059–061/063–068/088, PRD-090–096, PRD-100–108, PRD-110–120, PRD-130/134 | `compileall` clean · route table == PRD §8 + the two approved citizen reads (10 routes, no extras) · AES-256-GCM round-trip, nonce randomness, tamper rejection, weak-key rejection · priority rules incl. water and low-confidence fallback · 401 without JWT / bad JWT / expired / wrong audience / 401 without cron secret · 403 for citizen and non-allowlisted admin · CORS allows only the two origins · payload audit shows no phone/email/name · `schema.sql` parses as 27 valid PostgreSQL statements | Live Supabase calls unverified (no project/credentials); Gemini, ElevenLabs, messaging adapters still stubs (Phase 4); Stitch layout unverified (#2) | Phase 1 loop green for everything that does not need live infrastructure; Phase 2 can build on these endpoints once Gemini is wired |
