# GAP ANALYSIS — PRD ↔ UI

Three lists: **(a)** UI elements absent from the PRD and how they will be implemented; **(b)** PRD items absent from the UI and where they will appear; **(c)** conflicts between the two sources and the decision taken.
IDs here are referenced from `PRD-MATRIX.md` and `UI-INVENTORY.md`.

---

## (a) UI elements that the PRD does not describe — kept, implemented as specified

Rule applied: build-prompt §0 says keep them exactly; PRD wins only for behaviour/security.

| # | Element (screen) | Why it exists in the UI | Implementation |
|---|---|---|---|
| A1 | Phone + OTP login with resend timer (U1) | PRD §11 #2 left the citizen login method open; the brief fixes phone OTP. | Supabase phone auth; `signInWithOtp` / `verifyOtp`; 30s client countdown, server rate limit surfaced as an error message. |
| A2 | Greeting on Home (U2) | Brief. Name is not available to any front-end (PRD §9), so greeting cannot be personalised. | Static "Hello" + token chip; OPEN-QUESTIONS #12. |
| A3 | Token chip `USR-XXXXXX` (U2) | Brief exposes the token as UI. | `POST /api/auth/init` returns `token_id`; rendered as a non-editable pill. |
| A4 | "Last complaint status card" (U2) | Brief; PRD has no home-summary concept. | Reuses the citizen complaint-list read; returns the most recent complaint only. |
| A5 | Gallery pick (U3) | Brief; PRD only mentions camera. | File input with `accept="image/*"`; same geo-tag + analyse path; `input_method = photo`. |
| A6 | Geo-tag pill with lat/long/time (U3) | Brief. PRD §6.2 collects geo silently. | Pill is display-only during normal capture; shows "Locating…"/"Location unavailable" states. Altitude is captured but not displayed (see b5). |
| A7 | Camera-permission-denied state with two recovery actions (U3) | Brief lists the state; PRD is silent. | Denied → explanatory copy + "Allow camera" + "Use gallery instead". |
| A8 | Analysing screen with thumbnail + indeterminate progress (U4) | Brief; PRD only has the `analysing` status. | Real screen driven by the in-flight `/analyze` call; progress is indeterminate (Gemini gives no %). |
| A9 | Fallback option list with fixed options (U5) | Brief; PRD §11 #8 leaves the list open. | One fixed list per category defined in `docs/OPEN-QUESTIONS.md` #8; submitted as `input_method = option` with the option text in `description`. |
| A10 | Mic-free-of-photo placement "beside the photo" (U5) | Brief specifies position. | Mic button in the thumbnail row; transcript rendered directly below. |
| A11 | Result screen "what happens next" copy (U6a) | Brief; PRD describes the flow but no screen copy. | Static three-step explainer, no new behaviour. |
| A12 | Status chips `Analysing / Pending / Overdue / Completed` on citizen History (U7) | Brief; PRD §6.9 has five statuses including `not_registered`. | Chips map 1:1: `analysing`, `pending`, `overdue` (derived), `completed`. `not_registered` complaints never persist, so they cannot appear in history. |
| A13 | Citizen History **detail view** with timeline (U7b) | Brief; PRD §11 #10 explicitly left citizen history undecided, so the brief decides it. | Needs one citizen read endpoint — see OPEN-QUESTIONS #4 (PRD §8 lists no citizen GET). |
| A14 | Overview **total strip** above department cards (A2) | Brief. | Aggregate of the four department cards, computed server-side in the same response. |
| A15 | "Completed today" metric (A2, A3) | Brief; PRD never defines "today" for metrics. | `completed_at::date = current_date` in the API's timezone constant (UTC; OPEN-QUESTIONS #15). |
| A16 | Alert banner with overdue count + link (A2) | Brief; PRD §6.7(a) says "alert/notification on the Admin Dashboard" without a form. | Banner rendered only when overdue > 0; links to A6. |
| A17 | Department table columns: photo thumbnail, days pending, default sort days-pending desc (A3) | Brief; PRD requires the same fields but no layout/sort. | Computed `days_pending` in the API; default sort server-side; header toggle for direction. |
| A18 | Status + priority **filters** (A3) | Brief; PRD §8 already allows `department`, `status`, `priority` query params. | Client selects bound to those exact params. No other filter is added. |
| A19 | "Last alert time" and "alert count" per complaint (A6) | Brief; PRD stores `last_alert_at` / `alert_count` but never displays them. | Read straight from `complaints`; no new columns. |
| A20 | Admin sidebar with the six nav items + sign out (shell) | Brief implies left sidebar; exact items implied by the page list. | Sidebar is shell chrome, not a new page. |
| A21 | Show/hide password toggle (A1) | Minimum usability for a password field. | Logged in OPEN-QUESTIONS #13 as a minimum-state addition. |
| A22 | Skeleton/loading and inline retry states on every data screen | Build-prompt §0 allows minimum error/loading states. | One shared `<LoadingState>` / `<ErrorState>` component per app. |
| A23 | Empty states: "No complaints yet", "No complaints match these filters", "No overdue complaints" | Same rule; brief demands states per screen. | Static copy per screen, no new routes. |

---

## (b) PRD items missing from the UI brief — where they will appear

| # | PRD requirement | Missing from brief? | Where it is implemented / surfaced |
|---|---|---|---|
| B1 | PRD-091/PRD-056 **altitude** in the geo-tag | Brief's geo pill shows "lat / long / time". | Captured and stored, displayed in admin A4 meta grid only (no new citizen UI). Logged #16. |
| B2 | PRD-093 `admin_config` (single allowed email) | No admin UI for it. | Data + server guard only (`ADMIN_EMAIL` env, seeded row). No screen added. |
| B3 | PRD-094/PRD-080 `notification_log` | No screen shows the log. | Data only. Admin A4 timeline surfaces the events that matter (alerts, completion); no log viewer page is added. |
| B4 | PRD-078 (b) email + (c) SMS alert channels | Alerts screen shows dashboard alerts only. | Backend cron does all three; A6 is the dashboard channel. No UI control for email/SMS. |
| B5 | PRD-118/PRD-081 protected cron endpoint | No UI. | `backend/vercel.json` cron entry + `CRON_SECRET` check. |
| B6 | PRD-047 `.gitignore` every `.env` | No UI. | Repo file. |
| B7 | PRD-157 fallback **option list contents** | Brief says "option list" without items. | Fixed list per category, documented in OPEN-QUESTIONS #8, rendered in U5. |
| B8 | PRD-066 priority rules for Electrical/Roads | Brief shows MEDIUM/HIGH chips but no rules. | Documented rule in `services/priority` (OPEN-QUESTIONS #5); no UI change. |
| B9 | PRD-140 "logged out: nothing reachable" | Not a screen, a guard. | Route guard in both apps; Login is the only signed-out route. |
| B10 | PRD-148 voice + text notification result | No citizen UI shows delivery status. | `notification_log` only; citizen History shows `Completed` + outcome note once delivered. |
| B11 | PRD-061 `input_method = photo / voice / option` | Not displayed anywhere. | Stored and available in A4 meta for debugging; not rendered as a column to avoid inventing UI. Logged #17. |
| B12 | PRD-073 "alerts panel grouped department-wise" | Present as A6. | No gap; listed for traceability. |

---

## (c) Conflicts between PRD and UI — decision + reason

| # | Conflict | Decision | Why |
|---|---|---|---|
| **C1** | **Stitch UI is unreadable.** The supplied link resolves to a Google sign-in wall, so "Stitch = source of truth for layout" cannot be honoured in Phase 0. | All UI is specified from build-prompt §3 page briefs; every inventory row is tagged `[BRIEF]`. Re-walk Stitch before Phase 2/3 when access is granted. | Cannot authenticate as the user. Proceeding on the briefs is the only way to make progress; nothing is silently invented. |
| C2 | PRD §11 #1: fourth department **unnamed**; brief names **Water**. | Adopt **Water** (four departments: Sanitation, Electrical, Roads, Water). | The brief is the newer, UI-level source and resolves the PRD's own open item. |
| C3 | PRD §11 #2 login method open; brief mandates **phone + OTP**, one button "Send OTP". | Adopt phone OTP via Supabase. | Needed anyway for voice/WhatsApp delivery; brief is explicit. |
| C4 | PRD §6.9 lists `not_registered` as a status; brief's history chips omit it. | `not_registered` never persists — no row, therefore no chip. Result screen (U6b) carries it. | Consistent with PRD §6.4 "does not reach the dashboard" and avoids a phantom status. |
| C5 | PRD §8 has **no citizen read endpoint** for history/last-complaint, but the brief requires History + detail + Home last-complaint. | Add exactly two citizen routes: `GET /api/complaints` (my complaints, token-scoped) and `GET /api/complaints/{id}` (my complaint detail). | Required to make brief screens work. "No extra public endpoints" vs. unusable UI — logged in OPEN-QUESTIONS #4 for approval. |
| C6 | PRD §6.3 fallback offers **two** fallbacks (mic OR options); brief shows both on one screen with Retry/Submit. | Both on U5, mutually exclusive inputs, single Submit. | Satisfies both; Retry re-runs analysis without fallback input. |
| C7 | PRD §6.6 says admin sees "GPS location"; §2/§9 forbid citizen identity. Precise GPS can be identifying. | Show **exact** lat/long/altitude as required (no reverse-geocoded address, no name). | PRD is explicit about GPS; adding geocoding would be an invented feature. Flagged in OPEN-QUESTIONS #18 as a privacy note. |
| C8 | PRD §6.9 status model has `pending`/`completed` stored; brief shows `Overdue` and `Analysing` as chips. | Store `analysing`/`pending`/`completed`; derive `overdue` (pending && age > 7d). | Matches PRD's derived overdue rule and both UIs' chips. |
| C9 | Brief's complaint "token" on Result/History is described like a citizen token (`USR-XXXXXX`); PRD's token is per-user, complaints also have an id. | Show the **complaint reference** on Result/History rows using the complaint's `id` shortened, and the user token `USR-…` on Home. | PRD ties everything to the user token; complaints need their own reference for the admin table's "Token" column. Logged #19. |
| C10 | PRD §6.7 alert repeat interval TBC ("daily suggested"); brief shows "last alert time" only. | Daily cron. | PRD's own suggested default. |
| C11 | Brief: "Analysing" is a screen **and** a status; PRD treats analysing as a transient step. | Persist a complaint row only after registration; `analysing` exists only as an in-memory UI state plus an optional pre-registration record **not** created. | Avoids rows for photos that are rejected; the chip `Analysing` therefore appears only while the analyse request is in flight / for recently submitted complaints awaiting analysis in admin. Logged #20. |
| C12 | PRD §7 `complaints.status` enum says `pending / completed`; C8 needs `analysing` too. | DB CHECK allows `analysing, pending, completed`; overdue derived. | PRD §7 allows the dev team to extend field lists; §6.9 explicitly includes Analysing. |
| C13 | Build-prompt §4 shows a `civic-platform/` wrapper folder; the workspace **is** the repo root and is already named for the project. | Create `frontend/`, `admin/`, `backend/`, `database/`, `docs/` at the workspace root; no extra nesting. | Avoids a redundant nested folder in a repo that is already the project root. Trivial to move if the user prefers the wrapper. |
| C14 | PRD §3 says "FastAPI suggested", build §6 says FastAPI. | FastAPI. | Build prompt is the more specific instruction. |
| C15 | Brief lists Water in department cards but PRD's Gemini `category` enum has only `sanitation / electrical / roads / unknown`. | Extend category enum with `water` and map it to the Water department; Gemini prompt asks for the fourth value. | Otherwise the Water card could never receive a complaint. Logged #21. |

---

## Coverage check

- Every PRD requirement ID appears in `PRD-MATRIX.md` and is either assigned to a screen/endpoint or explicitly marked data-only (B2, B3, B4, B5, B6, B8, B10).
- Every inventory screen row references at least one PRD ID.
- Every gap in (a) has an implementation note; every gap in (b) has a destination; every conflict in (c) has a decision and a reason.
