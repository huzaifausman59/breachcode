# BreachCoach — User Guide (Operator)
## Group 15, Class 1 — Northwind University

---

## Overview

As an operator, you can run the full phishing simulation workflow:
1. Create an email template
2. Import consented participants
3. Create and send a campaign
4. View tracking results
5. Create micro-lessons
6. Compare pre/post training results
7. Export a sanitized report

---

## 1. Logging In

Navigate to **http://localhost:3000** and sign in with your operator credentials.

You will land on the **Dashboard** which shows aggregate statistics across all campaigns.

---

## 2. Creating an Email Template (FR-1)

Go to **Templates → New Template**.

Fill in:
- **Template Name** — internal label (e.g. "Password Reset Phish")
- **Sender Display Name** — what recipients see as the sender (e.g. "IT Support")
- **Sender Email** — the From address (use a fictional domain)
- **Subject** — email subject line
- **HTML Body** — the email content (HTML accepted)
- **Plain Text** — optional fallback

Click **Save & Analyze**. The system immediately runs the security engine against your template and shows:
- **Risk Level** — low / medium / high
- **Decision** — allow / warn / block
- **Indicators found** — specific red flags named (e.g. "Urgency language detected: 'Act now'")

For the demo: create an adverse template with urgency language ("URGENT: Act now"), a generic greeting ("Dear Customer"), a mismatched link, and credential request wording ("enter your password") to see all 6 indicators fire.

**The analysis result is stored with the rule version and threshold used, so it is always reproducible.**

---

## 3. Importing Participants (FR-2)

Go to **Participants → Import CSV**.

Your CSV must have these columns:
```
email,display_name,consent_at,consent_source
alice@northwind-university.local,Alice Smith,2026-01-15T09:00:00Z,csv_import
```

- `consent_at` must be a valid ISO 8601 date — this is the recorded consent timestamp.
- Rows with formula prefixes (`=`, `+`, `-`, `@`) are automatically rejected for security reasons.
- Rows with missing or invalid emails are skipped with an error message.
- You will see a per-row import report showing how many rows were imported and how many were skipped with reasons.

A confirmation dialog appears before import — this is a high-impact action.

---

## 4. Creating a Campaign

Go to **Campaigns → New Campaign**.

Fill in:
- **Campaign Name** — e.g. "Q1 Pre-Training"
- **Template** — select the template you created
- **Phase** — Pre-training or Post-training
  - For Post-training, you must also select the matching Pre-training campaign

Click **Create Campaign**. The campaign starts in **draft** status.

---

## 5. Sending a Campaign

From the Campaigns list, click **Send** next to a draft campaign.

A confirmation dialog appears with the recipient count. Click **Send Campaign** to confirm.

The system will:
1. Check consent for every participant — opted-out participants are automatically excluded
2. Generate a unique 128-bit random tracking token per recipient
3. Send each email to MailHog (localhost:1025)
4. Record a "sent" event per recipient

Open **http://localhost:8025** (MailHog) to see the emails in the inbox.

---

## 6. Viewing Results (FR-4)

Go to **Campaigns** and click **View** on any active campaign.

You will see:
- **Stat rings** — Email Sent / Opened / Clicked / Submitted / Reported counts
- **Recipient timeline** — per-recipient send status

To simulate participant behaviour during a demo:
1. Open MailHog at http://localhost:8025
2. Click the link in the email — this records a "clicked" event
3. The landing page loads with the training banner ("Nothing you type is stored")
4. Submit the form — this records a "submitted" event (credentials discarded)
5. The micro-lesson page loads immediately

---

## 7. Creating Micro-Lessons (FR-5)

Go to **Lessons → New Lesson**.

- Select the **template** this lesson is for
- Add a **title** and **content** explaining the red flags
- Add **indicator lines** — these appear as highlighted warnings on the lesson page

Tip: When you select a template, the system automatically pre-fills the indicators from the latest analysis result. Review and edit them to make the lesson specific and educational.

---

## 8. Pre/Post Analytics (FR-6)

Go to **Analytics**.

Select a Pre-training campaign and a Post-training campaign, then click **Compare**.

The system shows:
- Click rate before and after training (lower = better)
- Submit rate before and after training (lower = better)
- Report rate before and after training (higher = better)
- Overall improvement score
- Sample size warnings if either campaign had fewer than 10 recipients

---

## 9. Exporting a Report

From a campaign detail view, click **Export Report**.

Or access directly:
- **HTML report:** `http://localhost:3000/api/v1/reports/campaign/:id`
- **CSV report:** `http://localhost:3000/api/v1/reports/campaign/:id?format=csv`
- **Pre/Post HTML:** `http://localhost:3000/api/v1/reports/prepost/:preId/:postId`
- **Pre/Post CSV:** `http://localhost:3000/api/v1/reports/prepost/:preId/:postId?format=csv`

Reports are **sanitized** — they contain participant IDs only, no email addresses. Rule versions and thresholds are included for reproducibility.
