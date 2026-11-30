# TRACEABILITY.md — BreachCoach Requirement → Code → Test → Evidence

| Req | Description | Code (actual paths) | Test | Evidence |
|-----|-------------|---------------------|------|----------|
| FR-1 | Campaign templates | src/api/routes/templates.js, src/repo/templateRepo.js | tests/api/modules.test.js | docs/evidence/T_FR1_* |
| FR-2 | Consented participant list | src/api/routes/participants.js, src/repo/participantRepo.js | tests/api/modules.test.js | docs/evidence/T_FR2_* |
| FR-3 | Simulated landing pages | src/api/routes/track.js (GET /landing/:token, POST /t/s/:token) | tests/api/modules.test.js, tests/security/no-credentials.test.js | docs/evidence/T1_* |
| FR-4 | Event tracking | src/api/routes/track.js, src/repo/eventRepo.js | tests/api/modules.test.js | docs/evidence/T4_* |
| FR-5 | Micro-lessons | src/api/routes/lessons.js, src/repo/lessonRepo.js | tests/api/modules.test.js | docs/evidence/T_FR5_* |
| FR-6 | Pre/post analytics | src/api/routes/analytics.js, src/security/engine/prePostComparison.js | tests/api/modules.test.js | docs/evidence/T6_* |
| TH1 | No credential storage | src/api/routes/track.js POST /t/s/:token (body never read) | tests/security/no-credentials.test.js | docs/evidence/T1_* |
| TH2 | Malicious/oversized CSV | src/api/routes/participants.js (formula prefix check, multer size limit) | tests/security/upload.test.js (Phase 7) | docs/evidence/Tfinal_a_* |
| TH3 | SQL injection | src/repo/*.js (parameterized queries, never string concat) | tests/security/sqli.test.js (Phase 7) | docs/evidence/Tfinal_a_* |
| TH4 | CSRF | src/security/auth/csrf.js (double-submit cookie), src/app.js | tests/api/auth.test.js | docs/evidence/security_* |
| TH5 | Session hijack/fixation | src/security/auth/rbac.js, src/app.js (session rotation on login) | tests/api/auth.test.js, tests/security/session.test.js (Phase 7) | docs/evidence/security_* |
| TH6 | Privilege escalation | src/security/auth/rbac.js (requireRole middleware) | tests/security/rbac.test.js, tests/api/admin.test.js | docs/evidence/Tfinal_b_* |
| TH7 | Audit tampering | src/security/audit/log.js (hash chain), src/security/audit/verify.js | tests/security/audit-chain.test.js | docs/evidence/T3_* |
| TH8 | PII in logs | src/security/audit/redact.js, src/config/logger.js (pino redaction) | tests/unit/redact.test.js | docs/evidence/T3_* |
| TH9 | Brute-force login | src/security/auth/rateLimiter.js (IP + account lockout) | tests/api/auth.test.js | docs/evidence/security_* |
| TH10 | Guessable tracking tokens | src/repo/campaignRepo.js (crypto.randomBytes(16) per recipient) | tests/api/modules.test.js | docs/evidence/T4_* |
| TH11 | Emails to non-consented | src/mail/sender.js (checkConsent), src/security/engine/consentPolicy.js | tests/security/no-credentials.test.js | docs/evidence/T2_* |
| TH12 | Secrets in exports | src/api/routes/reports.js (participant_id only, no email, no hashes) | tests/api/modules.test.js | docs/evidence/T3_* |
| T1 | No credential collection | src/api/routes/track.js POST /t/s/:token | tests/security/no-credentials.test.js | docs/evidence/T1_* |
| T2 | Opt-out flow | src/api/routes/track.js GET /t/x/:token, src/repo/participantRepo.js optOut() | tests/security/no-credentials.test.js | docs/evidence/T2_* |
| T3 | Privacy controls | src/security/audit/redact.js, src/api/routes/reports.js | tests/unit/redact.test.js | docs/evidence/T3_* |
| T4 | Event accuracy | src/repo/eventRepo.js (UNIQUE constraint, INSERT OR IGNORE) | tests/api/modules.test.js | docs/evidence/T4_* |
| T5 | Accessibility | src/web/*.html (semantic HTML, ARIA, skip links, focus states) | tests/accessibility/checklist.md | docs/evidence/T5_lighthouse_*.html |
| T6 | Pre/post learning | src/security/engine/prePostComparison.js, src/api/routes/analytics.js | tests/api/modules.test.js | docs/evidence/T6_* |
| T-final a | Malformed/oversized input | src/api/routes/participants.js (multer), src/api/middleware/validate.js (zod) | tests/security/upload.test.js (Phase 7) | docs/evidence/Tfinal_a_* |
| T-final b | Unauthorized request | src/security/auth/rbac.js requireRole(), src/api/routes/admin.js | tests/security/rbac.test.js | docs/evidence/Tfinal_b_* |
| T-final c | Repeated submission | src/repo/eventRepo.js UNIQUE(campaign_recipient_id, event_type) | tests/security/repeated.test.js (Phase 7) | docs/evidence/Tfinal_c_* |
| T-final d | Safe failure + recovery | src/repo/migrate.js (idempotent), src/server.js (fail-fast config) | tests/e2e/recovery.test.js (Phase 7) | docs/evidence/Tfinal_d_* |
