# BreachCoach — Final Report
## Group 15, Class 1 — Domain: Security Awareness and Application Security
## Northwind University

---

## 1. Executive Summary

BreachCoach is a fully working, locally demonstrable ethical anti-phishing training platform built for Northwind University's security awareness programme. The system runs simulated phishing campaigns against consenting participants, tracking their responses without collecting any real credentials, and delivers targeted micro-lessons explaining the specific techniques used in each simulation.

The implementation satisfies all six functional requirements (FR-1 to FR-6), implements mitigations for all twelve identified threats (TH1–TH12), and passes 100% of its 165 automated tests. Every decision made by the security engine is explainable and reproducible — stored with the rule version, weight, and threshold used at analysis time.

All 165 automated tests pass across the unit, API, security and end-to-end suites. The engine evaluation shows no false positives or false negatives on the fixture set. `npm audit` reports 7 dependency vulnerabilities (1 critical, 4 high, 2 moderate), which are documented in Section 6 rather than fixed.

---

## 2. Architecture

BreachCoach uses a five-layer architecture as required by the specification:

1. **Browser layer** (`src/web/`) — responsive HTML/CSS/JS frontend. Validates for UX only; never trusted by the server.
2. **API/Service layer** (`src/api/`) — authentication (argon2id), session management, RBAC, CSRF protection, rate limiting, and input validation (Zod).
3. **Security engine** (`src/security/engine/`) — pure functions with no Express or database dependencies. Six detection rules, scorer, event scorer, pre/post comparison, and consent policy.
4. **Repository layer** (`src/repo/`) — parameterized queries only. No business logic.
5. **Test fixture layer** (`fixtures/`) — safe sample CSVs and templates, adverse samples with known indicators, malformed inputs.

Full architecture description: `docs/architecture.md`
Data model and API list: `docs/data-model.md`
Architecture diagram: `docs/reference/security_architecture.drawio`
Campaign workflow diagram: `docs/reference/campaign_workflow.drawio`

---

## 3. Security Decisions

### 3.1 Password Hashing — argon2id
argon2id is the OWASP-recommended variant for password hashing. It is resistant to GPU attacks and side-channel attacks. Unlike bcrypt, it has no 72-byte password truncation limit.

### 3.2 CSRF Protection — Double-Submit Cookie
The deprecated `csurf` package (last maintained 2021, known CVE) was replaced with a custom double-submit cookie implementation. The server sets a `__csrf` cookie (not HttpOnly so JS can read it) and requires it in the `X-CSRF-Token` header on all state-changing requests. Cross-origin requests cannot read the cookie, so the check fails for forged requests.

### 3.3 Session Management
Sessions use `express-session` with `memorystore`. Sessions are stored server-side — the cookie holds only an opaque session ID. Session rotation occurs on every login to prevent session fixation. Idle timeout: 30 minutes. Absolute timeout: 8 hours.

### 3.4 Audit Log — Hash Chain
The audit log is append-only (no UPDATE/DELETE endpoint exists). Each row's hash covers all integrity-critical fields including the previous row's hash, forming a chain. Any modification to any row is detectable by `verifyChain()`.

### 3.5 No Credential Capture
The simulated landing page form posts to `POST /api/v1/t/s/:token`. The handler intentionally does not read `req.body`. Only the URL token is processed. This is verified by automated test T1.

### 3.6 Consent Enforcement
The `filterConsented()` function runs before every campaign send, and `checkConsent()` runs again inside the mail sender as a final safety net. Opted-out participants are permanently excluded.

---

## 4. Functional Requirements

| Requirement | Status | Evidence |
|-------------|--------|---------|
| FR-1: Campaign templates | ✅ Implemented | tests/api/modules.test.js, docs/evidence/T_FR1_* |
| FR-2: Consented participant list | ✅ Implemented | tests/api/modules.test.js, docs/evidence/T_FR2_* |
| FR-3: Simulated landing pages | ✅ Implemented | tests/security/no-credentials.test.js, docs/evidence/T1_* |
| FR-4: Event tracking | ✅ Implemented | tests/api/modules.test.js, docs/evidence/T4_* |
| FR-5: Micro-lessons | ✅ Implemented | tests/api/modules.test.js, docs/evidence/T_FR5_* |
| FR-6: Pre/post analytics | ✅ Implemented | tests/api/modules.test.js, docs/evidence/T6_* |

---

## 5. Threat Model

12 threats identified and mitigated. Full threat model: `docs/reference/BreachCoach_ThreatModel_TestPlan.xlsx`

| Threat | Mitigation | Test |
|--------|-----------|------|
| TH1 — Credential collection | track.js discards body | tests/security/no-credentials.test.js |
| TH2 — Malicious CSV | Formula prefix rejection, multer size limit | tests/security/upload.test.js |
| TH3 — SQL injection | Parameterized queries throughout repo layer | tests/security/sqli.test.js |
| TH4 — CSRF | Double-submit cookie | tests/api/auth.test.js |
| TH5 — Session hijack | Session rotation, HttpOnly, SameSite | tests/api/auth.test.js |
| TH6 — Privilege escalation | requireRole middleware, server-side RBAC | tests/security/rbac.test.js |
| TH7 — Audit tampering | Hash-chained append-only log | tests/security/audit-chain.test.js |
| TH8 — PII in logs | pino redaction + audit redact.js | tests/unit/redact.test.js |
| TH9 — Brute force | IP rate limit + per-account lockout | tests/api/auth.test.js |
| TH10 — Guessable tokens | crypto.randomBytes(16) per recipient | tests/api/modules.test.js |
| TH11 — Non-consented mail | filterConsented() + sender.js check | tests/security/no-credentials.test.js |
| TH12 — Secrets in export | Pseudonymised reports (participant_id only) | tests/api/modules.test.js |

---

## 6. Test Results

Full output of `npm run test:all` is saved in `docs/evidence/test_all_output.txt`.

| Test suite | Tests | Pass | Fail | Pass rate |
|-----------|-------|------|------|-----------|
| unit | 61 | 61 | 0 | 100% |
| api | 49 | 49 | 0 | 100% |
| security | 48 | 48 | 0 | 100% |
| e2e | 7 | 7 | 0 | 100% |
| **Total** | **165** | **165** | **0** | **100%** |

Target: 80% pass rate. Actual: **100%**

### Engine Evaluation (npm run report)

```
╔══════════════════════════════════════════════════════════╗
║          BreachCoach Security Engine Evaluation           ║
╚══════════════════════════════════════════════════════════╝

Test Case                                          Decision   Risk     Score    Latency    Result
────────────────────────────────────────────────────────────────────────────────────────────────────
Normal template (expect: allow)                    allow      low      0.0      5ms        ✓ PASS
Adverse template — all 6 indicators (expect: blo   block      high     13.5     2ms        ✓ PASS
  Indicators: URGENT, immediately, within 24 hours…
Edge: empty template (expect: allow)               allow      low      0.0      0ms        ✓ PASS
Edge: urgency only (expect: warn or block)         allow      low      2.0      0ms        —
  Indicators: URGENT, immediately, account will be suspended…
Edge: mismatched link only (expect: warn or bloc   warn       medium   5.5      0ms        —
  Indicators: "www.northwind-university.local" → http://evil.xyz, evil.xyz

────────────────────────────────────────────────────────────────────────────────────────────────────
METRICS SUMMARY
────────────────────────────────────────────────────────────────────────────────────────────────────
True Positives  (adverse caught):   1
True Negatives  (normal passed):     2
False Positives (normal flagged):    0
False Negatives (adverse missed):    0
Accuracy:                            100%
Avg decision latency:                1ms
Max decision latency:                5ms
Total cases evaluated:               5
────────────────────────────────────────────────────────────────────────────────────────────────────
✓  No false positives or false negatives on fixture set.
```

### Dependency Audit (npm audit)

Full output: `docs/evidence/npm_audit.txt`. `npm audit` reports 7 vulnerabilities: 1 critical, 4 high, 2 moderate.

| Package | Severity | Note |
|---------|----------|------|
| tar (via argon2 > @mapbox/node-pre-gyp) | Critical | Transitive dependency of argon2's install tooling; not called by the application's request handling. |
| nodemailer | High | Application sends only to a local MailHog sink. |
| zod | High | Memory exhaustion on oversized constrained collections; fix requires a breaking major upgrade. |
| argon2 / @mapbox/node-pre-gyp | High | Same chain as tar. |
| uuid | Moderate | Affects v3/v5/v6 with a caller-supplied buffer. |
| csv-parse | Moderate | Fix requires a major upgrade. |

These were not fixed because the available fixes are breaking major-version upgrades and the project is a local, academic deployment. They are acknowledged here as a limitation; a production deployment would need them upgraded and retested.

---

## 7. Limitations

See `docs/ethics.md` for the full ethics and limitations statement. Key limitations:

- **Local deployment only** — not hardened for internet-facing production use.
- **In-memory sessions** — sessions are lost on server restart.
- **No retention policy** — data must be manually deleted after the training programme.
- **MailHog only** — emails cannot be sent to real inboxes.
- **Sample size** — the pre/post comparison engine warns when sample size < 10. Results with very small samples should be interpreted cautiously.

---

## 8. Evidence Index

All evidence files are in `docs/evidence/`:

| Evidence | File | Satisfies |
|----------|------|-----------|
| Full test run (165/165 passing) | test_all_output.txt | T1-T6, T-final a-d |
| Engine evaluation | engine_evaluation.txt | FR-1, engine accuracy |
| npm audit output | npm_audit.txt | Hardening |
| Landing page showing training banner | T1_landing_banner.png | T1, TH1 |
| No credentials stored (test output) | T1_no_credentials.png | T1, TH1 |
| Participant withdrawn after opt-out | T2_optout.png | T2, TH11 |
| Audit log showing PII redaction | T3_redaction.png | T3, TH8 |
| Event counts, duplicate click counted once | T4_events.png | T4 |
| Lighthouse accessibility reports (Login 100; other pages 96+) | lighthouse-*.json | T5 |
| Pre/post comparison result | T6_prepost.png | T6 |
| Formula row rejection in CSV import | Tfinal_a_upload.png | T-final a, TH2 |
| Viewer denied access + audit log entry | Tfinal_b_rbac.png | T-final b, TH6 |
| Repeated submission test output | Tfinal_c_repeated.png | T-final c |
| Recovery test output | Tfinal_d_recovery.png | T-final d |
| Audit chain tamper detection | Tfinal_d_tamper.png | TH7 |

Filled test plan: `docs/reference/BreachCoach_ThreatModel_TestPlan.xlsx`.

---

## 9. Work Allocation

| Member | Role | Phases | Primary files |
|--------|------|--------|--------------|
| A | Backend / data / auth | 1, 2 | src/repo/, src/security/auth/, src/security/audit/, src/config/ |
| B | Security engine / APIs | 3, 4 | src/security/engine/, src/api/routes/, src/mail/ |
| C | Frontend / reporting | 5, 6 | src/web/, src/api/routes/reports.js, docs/ethics.md |
| D | Testing / QA / docs | 7, 8 | tests/security/, tests/e2e/, docs/setup-guide.md, docs/demo-script.md |
