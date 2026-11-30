# BreachCoach — Setup Guide
## From zero to running in under 10 minutes

---

## Prerequisites

### 1. Node.js 20+
Download from https://nodejs.org (choose the LTS version).
Verify: `node --version` should show `v20.x.x` or higher.

### 2. MailHog (local email capture)
MailHog receives all simulated phishing emails. It never delivers externally.

**Windows:**
Download `MailHog_windows_amd64.exe` from https://github.com/mailhog/MailHog/releases
Run it by double-clicking — a command window will open and stay open.

**macOS:**
```bash
brew install mailhog
mailhog
```

**Linux:**
```bash
go install github.com/mailhog/MailHog@latest
~/go/bin/MailHog
```

**Docker (any platform):**
```bash
docker run -d -p 1025:1025 -p 8025:8025 mailhog/mailhog
```

MailHog web UI: http://localhost:8025
MailHog SMTP: localhost:1025 (this is what BreachCoach uses)

---

## Setup Steps

### Step 1 — Clone the repository
```bash
git clone https://github.com/huzaifausman59/breachcode.git
cd breachcode
```

### Step 2 — Create your .env file
```bash
cp .env.example .env
```

Open `.env` in any text editor. Replace `CHANGE_ME_BEFORE_RUNNING` with a real random secret:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```
Copy the output and paste it as the value of `SESSION_SECRET` in `.env`.

The other defaults are fine for local development.

### Step 3 — Install dependencies
```bash
npm install
```
This takes about 60 seconds on first run.

### Step 4 — Create the database
```bash
mkdir -p data
npm run setup
```
This creates `data/breachcoach.db` with all 11 tables.

### Step 5 — Seed demo accounts
```bash
npm run seed
```
This creates 3 demo accounts and 6 default detection rules.

### Step 6 — Start MailHog
Make sure MailHog is running (see Prerequisites above).
Verify: http://localhost:8025 should show the MailHog inbox.

### Step 7 — Start BreachCoach
```bash
npm start
```
You should see:
```
INFO: BreachCoach server started { port: 3000 }
```

### Step 8 — Open in browser
Navigate to: **http://localhost:3000**

You will be redirected to the login page.

---

## Demo Accounts

| Username | Password | Role | Can do |
|----------|----------|------|--------|
| admin | Admin@demo1 | Admin | Everything — users, rules, audit log |
| operator | Operator@demo1 | Operator | Templates, participants, campaigns, reports |
| viewer | Viewer@demo1 | Viewer | Read-only aggregated results only |

**These are demo accounts only. Never use these credentials in any real system.**

---

## Verify Everything Works

```bash
# In a separate terminal while npm start is running:
curl http://localhost:3000/api/v1/health
# Expected: {"status":"ok","uptime":...}

# Run all tests:
npm test
npm run test:security
npm run test:unit

# Run engine evaluation report:
npm run report
```

---

## Troubleshooting

**`SESSION_SECRET` error on startup**
You haven't filled in `.env`. Make sure `SESSION_SECRET` is set to a 64-char hex string (not `CHANGE_ME_BEFORE_RUNNING`).

**`data/` folder missing**
Run `mkdir -p data` before `npm run setup`.

**MailHog not receiving emails**
Check MailHog is running and listening on port 1025. The `.env` default is `SMTP_HOST=localhost` and `SMTP_PORT=1025`.

**Port 3000 already in use**
Change `PORT=3001` in your `.env` file and restart.

**`npm install` fails on argon2**
argon2 requires a C compiler. On Windows, install Visual Studio Build Tools. On macOS, run `xcode-select --install`. On Linux, install `build-essential`.

**Tests fail with "Cannot find module"**
Make sure you ran `npm install` and that all files from all phases are present. Check `src/api/schemas/`, `src/api/middleware/`, and `src/api/routes/` all exist.
