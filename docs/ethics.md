# Ethics and Limitations Statement
## BreachCoach — Anti-Phishing Training Platform
### Group 15, Class 1 — Northwind University

---

## 1. Purpose and Scope

BreachCoach is designed exclusively for **educational security awareness training** within a controlled, locally-run environment. It is not intended for, and must not be used for, any real-world attack deployment, unsanctioned testing, or surveillance of individuals without their knowledge and consent.

---

## 2. Consent

**Explicit, informed consent is required before any participant receives a simulated phishing email.**

- Every participant record in the system must carry a `consent_at` timestamp and a `consent_source` field recording how consent was obtained.
- The system enforces this technically: the `filterConsented()` function in `src/security/engine/consentPolicy.js` blocks sending to any participant whose consent is missing, withdrawn, or who has opted out. This check runs both in the campaign service and again in the mail sender as a final safety net.
- Participants may withdraw consent at any time via the opt-out link included in every simulation email. Opt-out is permanent and honoured immediately — the participant is excluded from all future sends regardless of which campaign they were part of.

---

## 3. No Real Targets

**Simulated phishing emails are sent only to a local MailHog inbox.**

- The mail sender (`src/mail/sender.js`) validates at startup that `SMTP_HOST` is `localhost` or `127.0.0.1`. If any other value is configured, the application refuses to start.
- No external SMTP relay is configured or supported.
- The system uses fictional sender addresses (e.g. `support@paypa1-secure.xyz`) that are not registered domain names. No real organisation's brand is impersonated in production use.
- The fictional organisation name used throughout is **Northwind University** — a name with no real-world trademark.

---

## 4. No Credential Capture

**No passwords, usernames, or any credential submitted on the simulated landing page are ever read, stored, logged, or transmitted.**

- The landing page form (`POST /api/v1/t/s/:token`) intentionally does not read `req.body`. The handler processes only the URL token.
- The landing page carries a persistent, prominent banner: *"This is a security awareness training simulation. Nothing you type is stored."*
- This guarantee is enforced at the server level — no middleware or logging layer touches the form body.
- Test T1 in the automated test suite (`tests/security/no-credentials.test.js`) verifies this guarantee by submitting a known password string and asserting it never appears in the database or audit log.

---

## 5. Data Minimisation

The system collects and retains the minimum data necessary for its stated training purpose.

| Data type | What is stored | What is NOT stored |
|-----------|---------------|-------------------|
| Participant identity | Email address (hashed in events), display name | Passwords, job title, personal details |
| Email interactions | Event type (opened/clicked/etc.), timestamp, IP hash | IP address (stored as SHA-256 hash only), user agent (truncated to 200 chars) |
| Credentials submitted | Nothing | Nothing — form body discarded |
| Audit log | Action, actor role, outcome, redacted detail | Passwords, tokens, raw email addresses |
| Report exports | Participant ID only | Email addresses, names, hashes |

IP addresses are stored as SHA-256 hashes with a daily rotating salt (`src/security/audit/log.js`). The salt is in-memory and resets on server restart, making IP hashes non-reversible within a 24-hour window.

---

## 6. Retention

This system has no automated data retention or deletion policy — it is designed for local, short-term educational use only. Operators are responsible for:

- Deleting participant data after the training programme concludes.
- Not retaining simulation results beyond their educational purpose.
- Ensuring the SQLite database file (`data/breachcoach.db`) is securely deleted after use.

---

## 7. Audit and Accountability

Every security-relevant action is recorded in the append-only, hash-chained audit log (`audit_events` table). The hash chain makes post-hoc tampering detectable. The audit log includes:

- Login attempts (success and failure)
- Configuration changes (rule threshold updates)
- Campaign creation and sending
- Report exports
- Access denied events
- Participant opt-outs

PII and secrets are redacted before writing to the audit log (`src/security/audit/redact.js`).

---

## 8. Limitations

| Limitation | Details |
|------------|---------|
| Local only | The system is designed for local deployment on a single machine. It is not hardened for internet-facing production deployment. |
| No real SMTP | Emails go to MailHog only. The system cannot send to real email inboxes. |
| In-memory sessions | Sessions use `memorystore` and are lost on server restart. This is acceptable for local demo use. |
| No retention policy | Data is not automatically deleted. Manual cleanup is required. |
| Single SQLite instance | No multi-node or high-availability support. |
| No rate limiting on tracking | The tracking endpoints (open pixel, click, etc.) are not rate-limited beyond token validation. |
| Sample size | The pre/post comparison engine warns when sample sizes are below 10. Results with very small samples should be interpreted with caution. |

---

## 9. Responsible Use

This platform must only be used:

- With the explicit informed consent of all participants.
- Within an organisation that has authorised the security awareness training programme.
- With simulated emails going only to the local MailHog inbox.
- For educational purposes only — not for real attack reconnaissance or credential harvesting.

**Misuse of this platform for unauthorised testing, surveillance, or real phishing attacks is a violation of applicable computer crime laws and institutional policy.**
