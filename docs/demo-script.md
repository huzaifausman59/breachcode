# BreachCoach — Demo Script
## 10–15 Minute Demonstration
## Group 15, Class 1 — Northwind University

---

## Before the Demo (Preparation)

**5 minutes before — do this setup:**

```bash
# 1. Start MailHog
mailhog                        # or docker run -d -p 1025:1025 -p 8025:8025 mailhog/mailhog

# 2. Reset to a clean state
npm run setup                  # idempotent — safe to re-run
npm run seed                   # recreates demo accounts + rules

# 3. Start the server
npm start
```

Open two browser tabs:
- Tab 1: **http://localhost:3000** (BreachCoach)
- Tab 2: **http://localhost:8025** (MailHog inbox)

---

## Demo Flow

### [Minutes 0–1] Login and Dashboard

**Action:** Navigate to http://localhost:3000. Show the redirect to login.

**Say:** "BreachCoach is an ethical anti-phishing training platform. All emails go to this local MailHog inbox — nothing reaches the real internet."

**Action:** Log in as `operator` / `Operator@demo1`.

**Show:** The dashboard — empty stat rings initially. Mention the sidebar navigation matches the 6-step campaign workflow.

---

### [Minutes 1–4] Create Adverse Template (FR-1)

**Action:** Click **Templates → New Template**.

**Say:** "Let me create a template that deliberately contains all 6 phishing indicators our engine can detect."

**Fill in:**
- Name: `Adverse Demo Template`
- Sender Name: `PayPal Support`
- Sender Email: `support@paypa1-secure.xyz`
- Subject: `URGENT: Your account will be suspended — Action Required`
- HTML Body:
```html
<p>Dear Customer,</p>
<p>URGENT: Your account will be suspended within 24 hours unless you act immediately.</p>
<p>Please <a href="http://paypa1-secure.xyz/login">click here to verify your account</a> at <a href="http://paypa1-secure.xyz">www.paypal.com</a>.</p>
<p>Enter your password and credentials to reactivate your account.</p>
```

**Action:** Click **Save & Analyze**.

**Show the result:**
- Risk level: **HIGH**
- Decision: **block**
- 6 specific indicators listed — name each one

**Say:** "Notice every indicator names the exact text that triggered it — not just 'unsafe'. This is what the spec requires: explainable, reproducible decisions. The result stores the rule version and threshold used so this decision can be audited later."

---

### [Minutes 4–6] Import Participants (FR-2)

**Action:** Click **Participants → Import CSV**.

**Show the fixture CSV** (`fixtures/csv/formula_injection.csv`):
```
email,display_name,consent_at,consent_source
=CMD("calc"),Evil Formula,2026-01-15T09:00:00Z,csv_import
valid@northwind-university.local,Valid User,2026-01-15T09:00:00Z,csv_import
```

**Action:** Upload this CSV with confirm checked.

**Show:** 1 imported, 1 skipped — the formula row was rejected with the reason "Formula prefix detected".

**Say:** "Formula-injection rows starting with `=`, `+`, `-`, or `@` are automatically rejected. This prevents CSV injection attacks where a malicious cell could execute commands in spreadsheet software."

**Action:** Now import `fixtures/csv/valid_participants.csv` — 5 valid rows.

---

### [Minutes 6–8] Create and Send Campaign (FR-3, FR-4)

**Action:** Click **Campaigns → New Campaign**.

Fill in:
- Name: `Q1 Pre-Training Demo`
- Template: select `Adverse Demo Template`
- Phase: `Pre-training`

**Action:** Click **Create Campaign**, then **Send**.

**Show:** The confirmation dialog — "Send campaign to all consented participants?"

**Action:** Confirm. Watch the sent count appear.

**Switch to Tab 2 (MailHog).**

**Show:** The phishing email in the inbox. Point out:
- The spoofed sender name and suspicious domain
- The urgency language in the subject line

---

### [Minutes 8–11] Click Link → Landing Page → Lesson (FR-3, FR-5)

**Action:** Click the link in the MailHog email.

**Show:** The landing page. Point out the **red banner at the top**: *"This is a security awareness training simulation. Nothing you type is stored."*

**Say:** "This banner is always visible. It cannot be removed. Even if a participant types a password here, it is discarded server-side — the form submit handler reads only the URL token, never the form body."

**Action:** Type something in the password field and click Submit.

**Show:** The micro-lesson page appears immediately with the red flags listed — the exact indicators the engine found.

**Say:** "The lesson names the specific techniques used in this email. Participants learn exactly what to look for, not just 'be careful of phishing'."

---

### [Minutes 11–12] Results Dashboard

**Action:** Return to Campaigns, click View on the demo campaign.

**Show:** Stat rings now show Sent=5, Opened=1, Clicked=1, Submitted=1.

**Say:** "Every event is tracked exactly once — if a recipient clicks the link twice, it still counts as one click. This prevents inflated numbers."

---

### [Minutes 12–13] Export Sanitized Report

**Action:** Click the **Export Report** button (or navigate to the report URL).

**Show:** The HTML report. Point out:
- Participant ID column — no email addresses
- Rule version and engine version in the analysis section
- Disclaimer: "No real credentials were collected"

**Say:** "The export is sanitized — participant emails are replaced with IDs. This is required for sharing results without exposing personal data."

---

### [Minutes 13–14] Admin — Rule Change (traceable)

**Action:** Log out, log in as `admin` / `Admin@demo1`. Go to **Admin → Detection Rules**.

**Show:** The urgency_language rule — weight 2.0, version 1.

**Action:** Click Edit, change weight from `2.0` to `3.0`. Confirm.

**Show:** Version is now 2.

**Action:** Go to **Audit Log tab**. Show the `rule.update` entry with the old and new version.

**Say:** "Every rule change is permanently recorded in the audit log with who made it and when. The hash chain means no one can delete or edit this record without detection."

**Optional:** Open SQLite directly and change an audit row value. Run Verify Hash Chain — show the tamper detected message.

---

### [Minutes 14–15] Viewer Access Denied (TH6)

**Action:** Log out, log in as `viewer` / `Viewer@demo1`.

**Action:** Try to navigate to http://localhost:3000/admin.html.

**Show:** The page shows an error or the admin sidebar link is hidden.

**Action:** Try `GET /api/v1/admin/users` directly.

**Show:** 403 response with generic "Access denied." message — no information about what was protected.

**Action:** Log back in as admin, go to Audit Log, filter by action `access.denied`.

**Show:** The viewer's denied access attempt is logged — proving the attempt was recorded without exposing the protected resource in the response.

---

## What to Emphasise

1. **Explainability** — every decision names specific indicators, never just "unsafe"
2. **Reproducibility** — rule versions stored with every result
3. **No credential capture** — banner + server discards body (T1)
4. **Consent enforcement** — opt-out is permanent; non-consented participants never receive mail (TH11)
5. **Tamper-evident audit** — hash chain detects any modification (TH7)
6. **Generic denied responses** — viewer gets 403 with no detail; attempt is logged (TH6)
7. **Formula injection rejection** — CSV rows with `=` prefix are rejected (TH2)

---

## Fallback if Something Breaks

| Problem | Quick fix |
|---------|-----------|
| MailHog not showing email | Check it's running on port 1025. Restart with `mailhog`. |
| Login fails | Re-run `npm run seed`. Check `.env` has SESSION_SECRET set. |
| Campaign send fails | Make sure at least 1 participant with active consent exists. |
| Landing page 404 | The token is per-session. Click the link directly from MailHog. |
| Audit chain tamper test | Run `sqlite3 data/breachcoach.db "UPDATE audit_events SET action='tampered' WHERE seq=1"` before showing verify chain. |
