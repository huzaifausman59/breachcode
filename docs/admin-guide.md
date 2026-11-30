# BreachCoach — Administrator Guide
## Group 15, Class 1 — Northwind University

---

## Admin-Only Capabilities

The admin role has all operator permissions plus:
- Create, update, and disable user accounts
- Edit detection engine rule thresholds (versioned)
- View the full audit log
- Verify the audit hash chain

Access the admin panel at **http://localhost:3000/admin.html**.

---

## 1. User Management

Go to **Admin → Users tab**.

### Creating a user
Click **+ New User** and fill in:
- **Username** — 3–64 chars, letters/numbers/underscore/hyphen only
- **Password** — minimum 12 characters, must include uppercase, lowercase, and a number
- **Role** — Viewer, Operator, or Admin

### Editing a user
Click **Edit** next to any user. You can change their role or disable their account.

A confirmation dialog appears — this is a high-impact action.

**Important:** You cannot disable your own account. This prevents accidental lockout.

### Roles
| Role | Access |
|------|--------|
| Admin | Everything — users, rules, audit log, all operator actions |
| Operator | Templates, participants, campaigns, analytics, reports |
| Viewer | Read-only aggregated campaign results only |

All role checks are enforced server-side. The frontend hides UI elements by role, but the server independently verifies the role on every request.

---

## 2. Detection Engine Rules

Go to **Admin → Detection Rules tab**.

The system has 6 rules, each with a configurable weight and threshold:

| Rule | What it detects | Default weight |
|------|----------------|---------------|
| Urgency Language | "URGENT", "Act now", account suspension threats | 2.0 |
| Generic Greeting | "Dear Customer", "Dear User" | 1.0 |
| Mismatched Link | Link text domain ≠ actual href domain | 3.0 |
| Suspicious TLD | .xyz, .tk, lookalike domains | 2.5 |
| Sender Mismatch | Display name implies known brand, domain does not match | 2.0 |
| Credential Request | "enter your password", "verify your credentials" | 3.0 |

### Editing a rule
Click **Edit** next to any rule.

- **Weight** — how much this rule contributes to the total risk score when triggered (0–10)
- **Threshold** — total score above this value triggers warn/block decisions (0–100)
- **Active** — whether this rule runs at all

A confirmation dialog appears — this is a high-impact action.

**After saving:** the rule version increments by 1. Every subsequent template analysis will record the new version. Old results keep the version that was current when they were created — this is how decisions remain reproducible.

The rule update is recorded in the audit log with the old and new version numbers.

---

## 3. Audit Log

Go to **Admin → Audit Log tab**.

The audit log records every security-relevant action:

| Action | When logged |
|--------|------------|
| login.success | Successful login |
| login.failure | Wrong password |
| login.lockout | Account temporarily locked |
| logout | User signed out |
| user.create | New user created |
| user.update | User role or status changed |
| template.create / update / delete | Template management |
| template.analyze | Template analysis run |
| participant.import | CSV import |
| participant.optout | Participant opted out |
| campaign.create / send / cancel | Campaign lifecycle |
| rule.update | Rule threshold changed |
| export.report | Report downloaded |
| access.denied | Unauthorised access attempt |
| system.start / system.error | Server lifecycle |

The log is paginated — use Previous/Next to browse. Filter by action using the URL: `/admin/audit?action=access.denied`.

### Verifying the hash chain

Click **Verify Hash Chain** to check the audit log has not been tampered with.

- **Green result** — chain is intact, all hashes match
- **Red result** — tampering detected, shows which sequence number was affected

The hash chain is computed as:
`SHA-256(seq | actor_id | action | target_id | outcome | detail | prev_hash)`

Any edit to any row — even changing a single character — breaks the hash of that row and all subsequent rows.

---

## 4. Security Notes for Administrators

- **Session expiry** — sessions expire after 30 minutes of inactivity and 8 hours absolute. Users will be redirected to login.
- **Account lockout** — after 5 failed login attempts, the account is locked for 30 minutes. The lockout and all attempts are recorded in the audit log.
- **CSRF protection** — all state-changing requests require a valid CSRF token. Cross-site requests are rejected.
- **Audit log is permanent** — there is no delete endpoint for audit events. This is by design.
