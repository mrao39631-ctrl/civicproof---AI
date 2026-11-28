# PRD MATRIX — Civic Complaint Platform

Single numbered row per requirement, extracted from `docs/Civic_Complaint_Platform_Master_PRD_v1.txt` (Master PRD v1.0, 27 Nov 2026) plus the master build prompt (§2 Design System, §3 Page Briefs, §6 Backend Contract, §7 Parity, §9 Definition of Done).

**Columns:** ID · Source · Screen / Endpoint · Exact behaviour · Acceptance check.

Nothing is implemented yet — Phase 0 produces documents only. Completion state per phase is tracked in the loop log at the end of `docs/OPEN-QUESTIONS.md`; IDs here are the checklist the loop is measured against.

---

## A. Product behaviour (PRD §1)

| ID | Source | Screen / Endpoint | Exact behaviour | Acceptance check |
|---|---|---|---|---|
| PRD-001 | §1.1 | User App — Camera | A complaint is filed by taking a photo only. Location, date and time are attached automatically; there is no free-text form and no manual location entry. | A complaint can be created with only a photo; row contains latitude, longitude, altitude, captured_at without any typed input. |
| PRD-002 | §1.1 | `POST /api/complaints/analyze` | Gemini analyses the photo, reports what the issue is and how severe it is, and complaints showing no real problem are rejected. | A photo with no issue returns a "not registered" outcome and writes no `complaints` row. |
| PRD-003 | §1.1 | `POST /api/complaints` → Admin Overview | A registered complaint is saved to the shared DB and appears automatically under the correct department. No manual forwarding step exists anywhere. | New complaint appears in its department view on next admin load with zero admin action. |
| PRD-004 | §1.1 | `POST /api/cron/pending-alerts` | A complaint still pending after one week keeps alerting the department until completed. | A complaint with `created_at` older than 7 days is returned by `/api/admin/alerts` and its `alert_count` increases on each cron run. |
| PRD-005 | §1.1 | `POST /api/admin/complaints/{id}/complete` | On completion the citizen receives a written message and an ElevenLabs voice message carrying the municipal outcome. | Completing a complaint produces two `notification_log` rows (whatsapp + voice) for `recipient = citizen`. |
| PRD-006 | §1.1 | DB / all endpoints | Privacy by design: personal data is encrypted at rest and the citizen is represented to both apps only by a token. | `complaints` rows and every API response contain `token_id` and never phone/email/name. |
| PRD-007 | §1.1 | User App routing | No User App feature is reachable before login. | Visiting any user route (home, camera, history, result) while signed out redirects to Login. |

---

## B. Users, roles, departments (PRD §2)

| ID | Source | Screen / Endpoint | Exact behaviour | Acceptance check |
|---|---|---|---|---|
| PRD-010 | §2 | User App | Citizen can: log in, open camera, capture photo, use mic / option fallback, submit, receive text + voice updates. Nothing else. | Menu/screen list matches this list exactly; no additional citizen capability exists. |
| PRD-011 | §2, §9 | Admin Login | Exactly one admin email may log in / sign up. Public admin sign-up is disabled; every other email is rejected — server-side, not only hidden in UI. | Second email calling any `/api/admin/*` route receives 403 even with a valid JWT. |
| PRD-012 | §2, §4.1 | Admin Dashboard (all screens) | Admin never receives citizen personal data — not in payloads, not rendered, not in exports. | Response body of every admin endpoint contains no phone/email/name key. |
| PRD-013 | §2.1 | Admin Overview, Department view | Complaints are routed to exactly four departments: **Electrical, Roads, Sanitation, Water**. (PRD left the fourth unnamed; the UI brief names it Water — see GAP-ANALYSIS C1.) | Four department cards exist, each with a view; no fifth department anywhere. |
| PRD-014 | §2.1, §6.7 | `departments` table | Each department has a registered contact email and phone that receive overdue alerts. | `departments` rows have non-null `contact_email`, `contact_phone`, and cron sends to both. |
| PRD-015 | §2 | Backend | System responsibilities: Gemini analysis, priority decision, department routing, 7-day pending alerts, ElevenLabs voice, text delivery. All server-side. | No browser bundle contains a Gemini/ElevenLabs/messaging call or key. |

---

## C. Technology stack (PRD §3)

| ID | Source | Screen / Endpoint | Exact behaviour | Acceptance check |
|---|---|---|---|---|
| PRD-020 | §3 | `frontend/` | Citizen UI is React (Vite, per `VITE_` prefix in §5.2). | `npm run build` produces `frontend/dist`. |
| PRD-021 | §3 | `admin/` | Municipal UI is React (Vite). | `npm run build` produces `admin/dist`. |
| PRD-022 | §3, §6 | `backend/` | Single Python API for both apps, FastAPI, deployed on Vercel, entry `backend/api/index.py`. | `api/index.py` exports the ASGI `app`; `vercel.json` routes all paths to it. |
| PRD-023 | §3 | DB | Supabase (Postgres) — one shared project for both apps. | Both apps read `VITE_SUPABASE_URL` pointing at the same project. |
| PRD-024 | §3 | Auth | Supabase Auth for citizen login and admin login. | Login screens call Supabase Auth; API verifies the resulting JWT. |
| PRD-025 | §3 | Storage | Supabase Storage, two **private** buckets: `complaint-photos`, `completion-proof`. | Public URL access fails; signed URL access works and expires. |

---

## D. System architecture (PRD §4)

| ID | Source | Screen / Endpoint | Exact behaviour | Acceptance check |
|---|---|---|---|---|
| PRD-030 | §4.1 | frontend + admin | Front-ends use Supabase **for login only**. All complaint data reads/writes go through the Backend API. | No `supabase.from(...)` call to app tables in either front-end. |
| PRD-031 | §4.1 | Backend | Backend is the only component holding secrets and the only caller of Gemini, ElevenLabs and messaging providers. | `grep -r "generativelanguage\|elevenlabs" frontend/src admin/src` returns nothing. |
| PRD-032 | §4.2 | frontend + admin | Front-ends carry public config only: Supabase URL, anon key, API base URL. | Both `.env.example` files contain exactly the three `VITE_` names. |
| PRD-033 | §4.2 | Backend | `SUPABASE_SERVICE_ROLE_KEY` exists only in `backend/.env` / backend Vercel vars. | `grep -r SERVICE_ROLE` over both built bundles returns nothing. |
| PRD-034 | §4.2 | DB | Identity is separated from complaints: `users_private` holds the encrypted mapping, `complaints` holds `token_id`. | No FK or column in `complaints` references an auth user id. |
| PRD-035 | §4.2 | Infra | One shared database; access via API only. | RLS on, no public policies (see PRD-112). |

---

## E. Repository, hosting, environment (PRD §5)

| ID | Source | Screen / Endpoint | Exact behaviour | Acceptance check |
|---|---|---|---|---|
| PRD-040 | §5 | repo root | Monorepo with `frontend/`, `admin/`, `backend/`, `database/`, `docs/`, `.gitignore`, `README.md`. | Tree matches §4 of the build prompt (see OPEN-QUESTIONS #1 on the `civic-platform/` wrapper folder). |
| PRD-041 | §5 | `frontend/src/` | `pages/`, `components/`, `services/`, `hooks/`, `styles/` + `public/` + `.env.example` + `package.json`. | Directories exist with the named modules. |
| PRD-042 | §5 | `admin/src/` | `pages/`, `components/`, `services/`, `styles/` + `.env.example` + `package.json`. | Directories exist with the named modules. |
| PRD-043 | §5 | `backend/` | `api/index.py`, `app/{routes,services,core,models}/`, `.env` (uncommitted), `.env.example`, `requirements.txt`, `vercel.json`. | Running the API locally serves `/api/*`; `.env` is git-ignored. |
| PRD-044 | §5.1 | Vercel | Three separate Vercel projects: `user-app` (frontend), `backend-api` (backend), `admin-dashboard` (admin), each with its own URL. | Each folder builds independently as a Vercel root directory. |
| PRD-045 | §5.2 | backend env | Backend-only secrets: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `ENCRYPTION_KEY`, `ADMIN_EMAIL`, `CRON_SECRET`, `ALLOWED_ORIGINS` (+ messaging provider keys once chosen). | `backend/.env.example` lists these names with empty values. |
| PRD-046 | §5.2 | frontend + admin env | Public vars only: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_BASE_URL`. | No other `VITE_` variable is introduced without an OPEN-QUESTIONS entry. |
| PRD-047 | §5, §9 | `.gitignore` | Every `.env` file is ignored. | `git check-ignore backend/.env` succeeds. |

---

## F. End-to-end flow (PRD §6)

### F1 — Login and user token (§6.1)

| ID | Source | Screen / Endpoint | Exact behaviour | Acceptance check |
|---|---|---|---|---|
| PRD-050 | §6.1 | User Login | Login is the first mandatory step; no feature is reachable before it. | Signed-out deep link redirects to Login. |
| PRD-051 | §6.1 | User Login | Citizen authenticates via Supabase Auth — **phone + OTP** (as specified in the UI brief §3). | Correct OTP reaches Home; wrong OTP shows the error state. |
| PRD-052 | §6.1 | `POST /api/auth/init` | On login the backend creates (first time) or returns the unique user token, format `USR-XXXXXXXX`. | First call inserts one `users_private` row; second call returns the same token. |
| PRD-053 | §6.1 | `users_private` | The token ↔ identity link (phone, email, name) is stored encrypted, readable only by the backend. | Columns are `*_enc` ciphertext; no plaintext phone in the table. |
| PRD-054 | §6.1 | all flows | Complaints, notifications and status link only through the token. | `complaints.token_id` matches `users_private.token_id`; no identity columns. |

### F2 — Camera capture (§6.2)

| ID | Source | Screen / Endpoint | Exact behaviour | Acceptance check |
|---|---|---|---|---|
| PRD-055 | §6.2 | User Camera | In-app camera preview after login; shutter captures a photo for the complaint. | Shutter produces an image blob and advances to Analysing. |
| PRD-056 | §6.2 | User Camera | At capture, geo-tag is attached automatically: latitude, longitude, altitude, time and date. | Payload includes all five values; no user typing required. |
| PRD-057 | §6.2 | `POST /api/complaints/analyze` | Photo + geo-tag go to the backend, which forwards them to Gemini and records its own server timestamp. | Server `created_at` differs from device `captured_at` and both are stored. |
| PRD-058 | §6.2 | User Camera | Gallery pick is available as an alternative capture path (UI brief). | Choosing an existing image runs the same geo-tag + analyse flow. |

### F3 — AI analysis and fallback (§6.3)

| ID | Source | Screen / Endpoint | Exact behaviour | Acceptance check |
|---|---|---|---|---|
| PRD-059 | §6.3 | `services/gemini` | Backend asks Gemini for structured JSON: `issue_detected`, `category` (sanitation/electrical/roads/unknown), `severity` (medium/high/none), `summary`, `confidence`. | Response is validated against the schema before use. |
| PRD-060 | §6.3 | User Fallback | If Gemini cannot identify the issue, the User App shows exactly two fallbacks: (a) mic speech-to-text beside the photo, (b) a list of options at the bottom. | Low confidence / `unknown` routes to Fallback; high confidence never shows it. |
| PRD-061 | §6.3 | `POST /api/complaints` | Fallback input is sent with photo + geo-tag for the final analysis, then validation runs. | A fallback submission produces one complaint whose `input_method` is `voice` or `option`. |
| PRD-062 | §6.3 | User Fallback | Mic uses speech-to-text to describe the problem (engine: OPEN-QUESTIONS #6). | Speaking a problem fills the description and enables Submit. |

### F4 — Validation and priority (§6.4)

| ID | Source | Screen / Endpoint | Exact behaviour | Acceptance check |
|---|---|---|---|---|
| PRD-063 | §6.4 | `POST /api/complaints` | No real issue visible → complaint **NOT registered**, never reaches the dashboard, user is told no issue was found. | No `complaints` row; Result screen shows the not-registered state. |
| PRD-064 | §6.4 | `POST /api/complaints` | Small amount of garbage → registered, priority **MEDIUM**. | Fixture small-garbage photo yields `priority = medium`. |
| PRD-065 | §6.4 | `POST /api/complaints` | Large amount of garbage → registered, priority **HIGH**. | Fixture large-garbage photo yields `priority = high`. |
| PRD-066 | §6.4 | `services/priority` | Electrical and road priority rules are undefined in the PRD — must be an explicit, documented rule, not a silent guess (OPEN-QUESTIONS #5). | Rule documented in `docs/OPEN-QUESTIONS.md` and implemented in one function. |

### F5 — Routing to dashboard (§6.5)

| ID | Source | Screen / Endpoint | Exact behaviour | Acceptance check |
|---|---|---|---|---|
| PRD-067 | §6.5 | `POST /api/complaints` | Registered complaint saved with token, category, priority, photo, geo-tag, status `pending`. | Row has all fields; `status = 'pending'`. |
| PRD-068 | §6.5 | `services/routing` | Complaint assigned to Electrical / Roads / Sanitation / Water from the Gemini category, automatically. | Category maps deterministically to one `department_id`. |
| PRD-069 | §6.5 | Admin Department view | It appears directly under that department; no manual forwarding step exists. | Complaint visible in department table immediately after creation. |

### F6 — Admin dashboard (§6.6)

| ID | Source | Screen / Endpoint | Exact behaviour | Acceptance check |
|---|---|---|---|---|
| PRD-070 | §6.6 | Admin Login | Email + password login; only the single allowed email can sign up / log in. | Non-allowlisted email rejected at login and at every admin route. |
| PRD-071 | §6.6 | Admin Overview + Department view | A separate view per department. | Four department views reachable from the sidebar. |
| PRD-072 | §6.6 | Admin table + detail | Each complaint shows token ID, photo, GPS location, time and date, category, priority, status, days pending. | All eight fields visible without opening raw data. |
| PRD-073 | §6.6 | Admin Alerts | Alerts panel lists complaints pending more than one week, grouped by department. | Overdue complaint appears under its department with count. |
| PRD-074 | §6.6 | Admin detail / Complete form | Actions: open a complaint, upload completion proof, submit as completed. | All three actions work end to end. |
| PRD-075 | §6.6 | Admin all screens | The dashboard never receives the citizen's name, phone or email. | No admin payload or rendered string contains them. |

### F7 — Pending alerts, one-week rule (§6.7)

| ID | Source | Screen / Endpoint | Exact behaviour | Acceptance check |
|---|---|---|---|---|
| PRD-076 | §6.7 | Vercel Cron → `POST /api/cron/pending-alerts` | Scheduled job checks all complaints still pending. | `backend/vercel.json` defines the cron; job runs with `CRON_SECRET`. |
| PRD-077 | §6.7 | cron service | Any complaint pending more than one week becomes overdue. | `days_pending > 7` ⇒ overdue. |
| PRD-078 | §6.7 | cron service | For each overdue complaint an alert goes out on three channels: (a) dashboard notification, (b) email to the department's registered email, (c) SMS to the department's registered phone. | Three `notification_log` rows per overdue complaint per run (or explicit skip reason). |
| PRD-079 | §6.7 | cron service | Alerts repeat until the complaint is marked completed (interval: daily — OPEN-QUESTIONS #7). | A completed complaint stops producing alerts. |
| PRD-080 | §6.7 | `notification_log` | Every alert sent is written to the notification log. | Log row per channel with status. |
| PRD-081 | §6.7 | cron security | The cron endpoint requires `CRON_SECRET` and is the **only** endpoint not requiring a Supabase JWT. | Missing/wrong secret ⇒ 401; a valid JWT alone does not authorise it. |

### F8 — Completion and citizen notification (§6.8)

| ID | Source | Screen / Endpoint | Exact behaviour | Acceptance check |
|---|---|---|---|---|
| PRD-082 | §6.8 | `POST /api/admin/complaints/{id}/complete` | Admin uploads completion proof + note and submits. | Both stored; `completion_proof_path`, `completion_note` set. |
| PRD-083 | §6.8 | backend | Backend marks the complaint `completed` and sets `completed_at`. | Status flips; completed complaints leave the overdue set. |
| PRD-084 | §6.8 | backend | Backend — not the front-end, not the admin — resolves the token, decrypts contact details server-side. | Decryption happens only inside the completion handler. |
| PRD-085 | §6.8 | `services/elevenlabs` + `services/notifications` | ElevenLabs generates the voice message; a written WhatsApp message is also sent; both carry the outcome submitted by the corporation. | Two deliveries logged with the completion note's outcome. |
| PRD-086 | §6.8 | all | No manual step and no human handling of contact data; the number never leaves the backend. | No response contains the number; no UI field displays it. |
| PRD-087 | §6.8 | `notification_log` | Delivery result stored in the notification log. | `status` reflects provider result (sent / failed). |

### F9 — Status model (§6.9)

| ID | Source | Screen / Endpoint | Exact behaviour | Acceptance check |
|---|---|---|---|---|
| PRD-088 | §6.9 | User History / Admin table | Statuses: `analysing` (photo sent to Gemini, fallback may be requested), `not_registered` (no real issue; nothing reaches the dashboard), `pending` (registered, visible to department), `overdue` (pending > 1 week, alerts active), `completed` (proof submitted, citizen notified). Overdue is derived from pending + age, not a stored free choice. | Every complaint is in exactly one state; overdue computed consistently in API and both UIs. |

---

## G. Data model (PRD §7)

| ID | Source | Screen / Endpoint | Exact behaviour | Acceptance check |
|---|---|---|---|---|
| PRD-090 | §7 | `users_private` | `id` (auth user id), `token_id` unique, `phone_enc`, `email_enc`, `name_enc`, `created_at`. Encrypted fields; backend-only. | Table has these columns; unique index on `token_id`; RLS on, no policies. |
| PRD-091 | §7 | `complaints` | `id`, `token_id`, `category`, `department_id`, `priority` (medium/high), `status` (pending/completed + analysing state), `description`, `input_method` (photo/voice/option), `photo_path`, `latitude`, `longitude`, `altitude`, `captured_at`, `gemini_result` (JSON), `created_at`, `completed_at`, `completion_proof_path`, `completion_note`, `last_alert_at`, `alert_count`. No personal data. | Columns exist; CHECK constraints on `priority`, `input_method`, `status`. |
| PRD-092 | §7 | `departments` | `id`, `name`, `contact_email`, `contact_phone`. Backend only; admin may view names. | Seeded with the four departments; admin endpoint returns names only. |
| PRD-093 | §7 | `admin_config` | `allowed admin email`. Backend only. | Exactly one row; not exposed by any endpoint. |
| PRD-094 | §7 | `notification_log` | `id`, `complaint_id`, `recipient` (citizen/department), `channel` (dashboard/email/sms/whatsapp/voice), `kind` (pending_alert/completion), `status`, `created_at`. | Log rows written for alerts and completion deliveries. |
| PRD-095 | §7 | Storage | Buckets `complaint-photos` and `completion-proof` are private; files served **only** through short-lived signed URLs generated by the backend. | Bucket listing blocked; signed URL expiry ≤ 10 minutes. |
| PRD-096 | §7 | schema | Dev team may extend field lists, but may not remove PRD fields. | Additions documented; nothing dropped. |

---

## H. API contract (PRD §8)

| ID | Source | Endpoint | Exact behaviour | Acceptance check |
|---|---|---|---|---|
| PRD-100 | §8 | `POST /api/auth/init` | User App, after login: create (first time) or return the user's token; store encrypted identity. | Idempotent; returns `token_id`. |
| PRD-101 | §8 | `POST /api/complaints/analyze` | Send photo + geo-tag to Gemini; return category/severity or `needs fallback input`. | Returns structured result or fallback flag. |
| PRD-102 | §8 | `POST /api/complaints` | Submit complaint (optional mic text / chosen option); apply validation + priority; register or reject. | Returns registered payload (token, category, priority) or rejection reason. |
| PRD-103 | §8 | `GET /api/admin/complaints` | Admin list; filters: department, status, priority. | Filters combine; non-admin ⇒ 403. |
| PRD-104 | §8 | `GET /api/admin/complaints/{id}` | Complaint detail: photo via signed URL, geo-tag, history/timeline. | Signed URL returned, not a public path. |
| PRD-105 | §8 | `POST /api/admin/complaints/{id}/complete` | Upload completion proof and submit; triggers citizen text + voice notification. | Proof stored, status completed, two notifications logged. |
| PRD-106 | §8 | `GET /api/admin/alerts` | Overdue complaints grouped by department. | Grouped payload with counts. |
| PRD-107 | §8 | `POST /api/cron/pending-alerts` | Cron: find overdue complaints, send dashboard/email/SMS alerts; `CRON_SECRET` protected. | 401 without secret; idempotent per run. |
| PRD-108 | §8, §6 | all | No extra public endpoints beyond this list. The citizen history/detail read must therefore reuse an existing endpoint path or be added as an explicitly logged decision (OPEN-QUESTIONS #4). | Route table matches this list plus documented additions. |

---

## I. Security and privacy (PRD §9)

| ID | Source | Requirement | Acceptance check |
|---|---|---|---|
| PRD-110 | §9 | Citizen personal data AES-256-GCM encrypted by the backend before writing; key only in backend env; decrypted only inside the backend, only to send a notification. | `crypto` service round-trips; DB holds ciphertext; decrypt called only in notification paths. |
| PRD-111 | §9 | Token instead of identity in `complaints` and across the Admin Dashboard. | No identity column/field anywhere in admin surface. |
| PRD-112 | §9 | RLS enabled on every table, **no public policies**; all access through the API. | `select relrowsecurity` true for all tables; policy count 0. |
| PRD-113 | §9 | Secrets only in backend; `.gitignore` excludes every `.env`. | Grep of bundles + `git check-ignore` pass. |
| PRD-114 | §9 | Single admin: only one email may sign up; backend rejects admin routes from other emails. | 403 for allowlisted-check failure, on every admin route. |
| PRD-115 | §9 | JWT verified on every request, role applied (citizen vs admin). | Invalid/expired token ⇒ 401 on every non-cron route. |
| PRD-116 | §9 | Private storage; photos and proof only via expiring signed URLs. | Public object URL ⇒ 400/403. |
| PRD-117 | §9 | CORS locked to the User App and Admin Dashboard origins only. | Foreign `Origin` ⇒ no CORS allow header. |
| PRD-118 | §9 | Cron endpoint protected by `CRON_SECRET`. | See PRD-081. |
| PRD-119 | §9 | No personal data in application or notification logs. | Log audit finds no phone/email/name; token IDs logged instead. |
| PRD-120 | §9 (build §6) | Admin guard checked server-side for every admin route; front-end hiding is not sufficient. | Direct API call with citizen JWT ⇒ 403. |

---

## J. Deployment and go-live (PRD §10)

| ID | Source | Requirement | Acceptance check |
|---|---|---|---|
| PRD-130 | §10.1 | Supabase setup: one project, run `database/schema.sql`, enable RLS, create both private buckets, seed departments and the single admin email. | Fresh project + schema.sql yields a working DB with seed data. |
| PRD-131 | §10.1 | Vercel: import the repo three times with root directories `frontend`, `backend`, `admin`. | Three projects build from one repo. |
| PRD-132 | §10.1 | Env split deployed exactly per §5.2 (secrets only on backend-api). | Vercel var lists match. |
| PRD-133 | §10.1 | `ALLOWED_ORIGINS` = the two front-end URLs. | CORS preflight from both allowed origins succeeds. |
| PRD-134 | §10.1 | `backend/vercel.json` defines the cron schedule and the request carries `CRON_SECRET`. | Cron entry present; unauthorised call rejected. |
| PRD-135 | §10.1 | Gemini / ElevenLabs calls stay within the serverless function time limit. | Analyse and complete endpoints return within the configured max duration. |
| PRD-140 | §10.2 | Logged out: no feature reachable. | Manual check. |
| PRD-141 | §10.2 | Built bundles contain no secret. | Grep: `SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `ENCRYPTION_KEY` absent. |
| PRD-142 | §10.2 | No-garbage photo: not registered, nothing on dashboard. | Fixture test. |
| PRD-143 | §10.2 | Small-garbage (Medium) and large-garbage (High) both appear on the correct department view. | Two fixture tests. |
| PRD-144 | §10.2 | Unclear photo: fallback (mic / options) still completes the complaint. | Fallback flow test. |
| PRD-145 | §10.2 | Admin sign-up with a different email is rejected. | Attempt test. |
| PRD-146 | §10.2 | No phone/email/name in complaint rows or dashboard responses. | Payload audit. |
| PRD-147 | §10.2 | Complaint pending past one week: dashboard alert, email and SMS fire and repeat. | Backdate `created_at`, run cron twice. |
| PRD-148 | §10.2 | Completing a complaint: citizen receives written + voice message. | Two notification log rows with provider success. |

---

## K. PRD open items — defaults adopted (§11)

| ID | §11 # | Item | Decision used in this build |
|---|---|---|---|
| PRD-150 | 1 | Fourth department | **Water** — named in the UI brief (§3). Treated as resolved. |
| PRD-151 | 2 | Citizen login method | **Phone + OTP** (UI brief: phone input, "Send OTP"). Mobile number also needed for voice/WhatsApp. |
| PRD-152 | 3 | Delivery providers | WhatsApp + SMS + email provider **not chosen** — requires a provider decision (OPEN-QUESTIONS #3). Interface is abstracted behind `services/notifications`. |
| PRD-153 | 4 | Speech-to-text engine | Browser-native `SpeechRecognition` with a graceful "not supported" state, submitted as text (OPEN-QUESTIONS #6). |
| PRD-154 | 5 | Priority rules for electrical / roads | Single documented rule set in `services/priority`; defaults logged (OPEN-QUESTIONS #5). |
| PRD-155 | 6 | Alert repeat interval | **Daily** via Vercel Cron. |
| PRD-156 | 7 | Geo-tag fields | latitude, longitude, altitude, captured_at (device) + server `created_at`. |
| PRD-157 | 8 | Fallback option list | One fixed option list per category, derived from department names (OPEN-QUESTIONS #8). |
| PRD-158 | 9 | Message language | English, configurable constant (OPEN-QUESTIONS #9). |
| PRD-159 | 10 | Citizen history/status screen | **In scope** — specified by the UI brief (History + detail view). |

---

## L. Build-prompt requirements (design, parity, DoD)

| ID | Source | Requirement | Acceptance check |
|---|---|---|---|
| PRD-160 | build §2 | Exactly 3 brand colours: Navy `#0B2545`, Teal `#0E9384`, Amber `#F5A524`. | Tokens file defines these; no other brand hue exists. |
| PRD-161 | build §2 | Neutrals derived only: page `#F7F8FA`, card `#FFFFFF`, border `#E4E7EC`, secondary text `#5B6472`, danger `#D92D20`. | Same. |
| PRD-162 | build §2 | Inter; only four type sizes 32/24/16/14. | No other `font-size` value in either app's CSS. |
| PRD-163 | build §2 | 8pt spacing grid; 12px card radius; 8px button radius. | Spacing/radius values all multiples per spec. |
| PRD-164 | build §2 | Content width 1200px admin, 480px user app; light mode only; WCAG AA. | Containers enforce widths; amber never used as small text on white. |
| PRD-165 | build §2 | Tokens duplicated identically in `frontend/src/styles/tokens.css` and `admin/src/styles/tokens.css`; **no hard-coded hex elsewhere**. | Diff of the two files is empty; hex grep outside tokens files returns nothing. |
| PRD-166 | build §3 | Every screen and element in the page briefs exists, mobile-first single column (user) / desktop sidebar (admin). | UI-INVENTORY checklist fully ticked. |
| PRD-167 | build §7 | Every visible button maps to a working action or an explicitly disabled state with a visible reason. | Button audit table green. |
| PRD-168 | build §9 | README has local run steps, env var table, and deploy steps for the three Vercel projects. | README sections present. |
| PRD-169 | build §9 | Every screen in UI-INVENTORY implemented and working. | Inventory checklist green. |
| PRD-170 | build §8 | Loop protocol: 5 passes max per phase; residual red items go to OPEN-QUESTIONS with what was tried. | Loop log per phase recorded in OPEN-QUESTIONS. |
