# Phase 5 Evidence

## Automated tests

The full configured test suite passed: **130/130 tests**, with **89.75% line**, **84.22% branch**, and **89.47% function** coverage.

The separate `test:e2e` script was not run because it points to `tests/e2e/recovery.test.js`, which is absent from the workspace.

## Functional verification

- **FR-1:** Template analysis returns explainable indicator results.
- **FR-2 / T3:** CSV import accepted 3 consented participants and skipped 2 invalid rows, including a formula-injection row.
- **T1:** Submitted the fake password `CANARY_PW_12345`; a database scan found 0 matches.
- **T2:** Bilal's opt-out link changed his status to withdrawn, recorded an opt-out timestamp, and counted once in campaign analytics.
- **T4:** Sara's report link recorded `reported: 1` in campaign analytics.
- **T6:** Pre/post comparison returned data for both campaigns. With 3 recipients per campaign, the pre-training rates were 33.33% clicks and 33.33% reports; post-training rates were 0% for both. The result flags both samples as too small to be statistically reliable and reports no overall improvement because the click rate improved while the report rate declined.
- **Repeated clicks:** Ali's tracked link was clicked twice; the pre-campaign summary counted one clicked participant.
- **Authorization / Admin:** Viewer role had no Admin navigation link and received 403 from the admin API. The Admin page showed 6 rules; audit-chain verification checked 17 events and found no tampering.
- **MailHog:** Two local campaigns delivered 6 messages to the local inbox (SMTP `127.0.0.1:1025`, UI `127.0.0.1:8025`).

## Accessibility (T5)

Desktop Lighthouse accessibility reports are saved here. All reports reached the 90+ target and displayed the intended page URL.

| Page | Accessibility score | Report |
|---|---:|---|
| Login | 100 | [lighthouse-login.json](./lighthouse-login.json) |
| Dashboard | 96 | [lighthouse-dashboard.json](./lighthouse-dashboard.json) |
| Templates | 96 | [lighthouse-templates.json](./lighthouse-templates.json) |
| Participants | 96 | [lighthouse-participants.json](./lighthouse-participants.json) |
| Campaigns | 96 | [lighthouse-campaigns.json](./lighthouse-campaigns.json) |
| Lessons | 96 | [lighthouse-lessons.json](./lighthouse-lessons.json) |
| Analytics | 96 | [lighthouse-analytics.json](./lighthouse-analytics.json) |
| Admin | 96 | [lighthouse-admin.json](./lighthouse-admin.json) |

The saved reports still list color-contrast findings on authenticated pages (the sidebar role label and the Templates delete button). Per the user's direction, no further UI changes were made. Keyboard and mobile checks were performed; laptop-sized layout was also checked at 1366x768 with no horizontal overflow on authenticated pages.

## Evidence availability

The Lighthouse JSON reports are present in this folder. Screenshots referenced in earlier evidence notes were captured separately during the session but are not present in the current `docs/evidence` folder.
