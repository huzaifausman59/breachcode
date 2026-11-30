# BreachCoach — Architecture and Data Flow
## Group 15, Class 1 — Northwind University

---

## 1. Overview

BreachCoach uses a **five-layer architecture** as required by the specification. Each layer has a single, well-defined responsibility. Security logic is concentrated in the security engine and auth layers — never in the frontend alone.

```
┌─────────────────────────────────────────────────────────────┐
│  Layer 1: Browser (src/web/)                                │
│  Validates for UX only. Never trusted by the server.        │
├─────────────────────────────────────────────────────────────┤
│  Layer 2: API / Service Layer (src/api/)                    │
│  Auth, RBAC, CSRF, rate limiting, input validation (Zod)   │
├─────────────────────────────────────────────────────────────┤
│  Layer 3: Security Engine (src/security/engine/)            │
│  Pure functions — no Express, no DB. Independently testable │
├─────────────────────────────────────────────────────────────┤
│  Layer 4: Repository Layer (src/repo/)                      │
│  Parameterized queries only. No business logic.             │
├─────────────────────────────────────────────────────────────┤
│  Layer 5: Test Fixture Layer (fixtures/)                    │
│  Safe sample inputs, adverse samples, edge cases            │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Trust Boundaries

Three trust boundaries as shown in `docs/reference/security_architecture.png`:

### Trust Boundary 1 — Untrusted (Browsers / Email Recipients)
All input from browsers and email recipients is considered untrusted. This includes:
- Admin, operator, and viewer browsers — session cookies are validated server-side on every request.
- Phishing simulation recipients — tracking tokens are validated before any event is recorded.

### Trust Boundary 2 — Local Server (Node.js + Express)
The Express application runs entirely on localhost. It enforces all security controls server-side:
- Authentication (argon2id password hashing, session management)
- Authorisation (RBAC middleware checks role on every protected route)
- Input validation (Zod schemas on all API inputs)
- CSRF protection (double-submit cookie pattern)
- Rate limiting (IP-based + per-account lockout)

### Trust Boundary 3 — Local Mail Sink (MailHog)
MailHog is a local SMTP sink that accepts all mail without delivering it externally. The application validates at startup that `SMTP_HOST` is `localhost` or `127.0.0.1`, preventing accidental real delivery.

---

## 3. Six-Step Campaign Workflow

As shown in `docs/reference/campaign_workflow.drawio`:

```
Admin/Operator Login (RBAC enforced)
         │
         ▼
1. Campaign Templates ──► Invalid input rejected & logged
         │ (validated, normalised)
         ▼
2. Consented Participants ──► Opt-out link (permanent exclusion)
         │ (consent checked, formula rows rejected)
         ▼
3. Simulated Landing Pages ──► Credentials discarded server-side
         │ (token validated, body never read)
         ▼
4. Event Tracking ──► Idempotent (UNIQUE constraint prevents duplicates)
         │ (sent / opened / clicked / submitted / reported)
         ▼
5. Micro-Lessons ──► Red flags named from engine analysis
         │ (specific indicators, not generic "unsafe")
         ▼
6. Pre/Post Analytics ──► Delta + interpretation + sample size note
         │
         ▼
   Dashboard & Sanitized Report Export
         │
         ▼
   Append-Only Audit Log (every action, hash-chained)
```

---

## 4. Security Engine Design

The security engine (`src/security/engine/`) is a set of **pure functions** with no Express or database dependencies. This means:
- Every rule can be unit-tested in isolation without starting a server.
- Rules are deterministic — the same input always produces the same output.
- Results are fully reproducible because every output stores the rule version, weight, and threshold used at analysis time.

### Rules (6 implemented)
| Rule ID | What it detects |
|---------|----------------|
| urgency_language | "URGENT", "Act now", "account will be suspended" |
| generic_greeting | "Dear Customer", "Dear User", "To whom it may concern" |
| mismatched_link | Link text domain ≠ href domain |
| suspicious_tld | .xyz, .tk, .top etc. + lookalike domains |
| sender_mismatch | "PayPal Support" with non-PayPal domain |
| credential_request | "enter your password", "verify your credentials" |

### Scoring
Each rule returns a score (0 or its configured weight). The scorer sums all rule scores and compares to the average threshold:
- `score < threshold` → **allow** (low risk)
- `score >= threshold` → **warn** (medium risk)
- `score >= threshold × 1.5` → **block** (high risk)

### Reproducibility
Every result stored in the `results` table includes:
- `engine_version` — the engine code version
- `rule_id`, `rule_name`, `rule_version` — per rule
- `weight`, `threshold` — values used at analysis time
- `reasons[]` — specific matched text, not generic labels

This means if an admin changes a threshold, the old result still shows what threshold was used.

---

## 5. Audit Log Design

The audit log (`audit_events` table) is **append-only and hash-chained**:
- No UPDATE or DELETE endpoint exists for the table.
- Each row's hash covers: `seq | actor_id | action | target_id | outcome | detail | prev_hash`
- The genesis row uses `prev_hash = '0'`.
- `verifyChain()` in `src/security/audit/verify.js` walks every row in sequence order and recomputes each hash. Any tampered row breaks all subsequent hashes.

IP addresses in the audit log are stored as `SHA-256(daily_salt + IP)`. The daily salt rotates in memory, making IP hashes non-reversible.

---

## 6. Data Model Summary

11 tables, all created by `src/repo/migrate.js`:

| Table | Purpose |
|-------|---------|
| users | System accounts (argon2id hashed passwords) |
| sessions | Express session storage (memorystore manages this) |
| templates | Email templates with indicator analysis results |
| participants | Consented participants with opt-out tracking |
| campaigns | Campaign records (draft → sending → active → completed) |
| campaign_recipients | Per-recipient tracking tokens (128-bit random) |
| events | Tracking events (UNIQUE constraint prevents duplicates) |
| lessons | Micro-lessons linked to templates |
| rules | Versioned detection rule thresholds |
| results | Engine analysis outputs (fully reproducible) |
| audit_events | Append-only, hash-chained audit log |

Full ERD and field definitions: `docs/data-model.md`

---

## 7. Technology Decisions

| Decision | Choice | Reason |
|----------|--------|--------|
| Password hashing | argon2id | OWASP recommended; GPU-attack resistant; no 72-byte truncation like bcrypt |
| CSRF protection | Double-submit cookie | csurf is unmaintained (CVE); double-submit is OWASP-approved, no extra dependency |
| Session store | memorystore | connect-sqlite3 has cookie.expires compatibility bug; memorystore works on all platforms |
| Database | SQLite (better-sqlite3) | Zero infrastructure; WAL mode for concurrent reads; FK enforcement enabled |
| Mail sink | MailHog | Captures all mail locally; prevents any real delivery |
| Validation | Zod | Type-safe, composable, good error messages for E_VALIDATION responses |
| Logging | pino | Structured JSON; built-in redaction paths; fast |
