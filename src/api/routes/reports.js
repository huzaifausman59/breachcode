'use strict';
/**
 * Report export — sanitized CSV + printable HTML.
 *
 * WHY pseudonymised participant data:
 *   The spec requires sanitized exports. We replace email addresses
 *   with participant IDs only. No raw PII in the export (TH12).
 *   Rule versions and thresholds ARE included so decisions are
 *   reproducible by a reviewer.
 */
const router = require('express').Router();
const { requireAuth, requireRole, ROLES } = require('../../security/auth/rbac');
const { createError }  = require('../errorHandler');
const { appendAudit }  = require('../../security/audit/log');
const campaignRepo     = require('../../repo/campaignRepo');
const eventRepo        = require('../../repo/eventRepo');
const resultRepo       = require('../../repo/resultRepo');
const config           = require('../../config');

router.use(requireAuth, requireRole(ROLES.OPERATOR));

router.get('/campaign/:id', async (req, res, next) => {
  try {
    const campaign = campaignRepo.findById(req.params.id);
    if (!campaign) return next(createError('E_NOT_FOUND', 'Campaign not found.'));

    const events   = eventRepo.listEventsForCampaign(campaign.id);
    const summary  = eventRepo.summariseForCampaign(campaign.id);
    const results  = resultRepo.listResults({ entity_type: 'template', entity_id: campaign.template_id });
    const format   = req.query.format || 'html';

    await appendAudit({
      actorId: req.session.user.id, actorRole: req.session.user.role,
      action: 'export.report', targetType: 'campaign', targetId: campaign.id,
      outcome: 'success', requestId: req.id, ip: req.ip,
    });

    if (format === 'csv') {
      // CSV — pseudonymised (participant_id only, no email).
      const lines = ['participant_id,event_type,occurred_at,risk_level'];
      for (const e of events) {
        lines.push(`${e.participant_id},${e.event_type},${e.occurred_at},${e.risk_level || 'low'}`);
      }
      res.set('Content-Type', 'text/csv');
      res.set('Content-Disposition', `attachment; filename="campaign_${campaign.id}_report.csv"`);
      return res.send(lines.join('\r\n'));
    }

    // HTML printable report.
    const latestResult = results[0];
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <title>Campaign Report — ${campaign.name}</title>
  <style>
    body{font-family:sans-serif;max-width:900px;margin:40px auto;padding:0 20px;color:#333}
    h1{font-size:24px;margin-bottom:4px}
    .meta{color:#666;font-size:13px;margin-bottom:32px}
    h2{font-size:17px;margin:28px 0 12px;border-bottom:1px solid #eee;padding-bottom:6px}
    table{width:100%;border-collapse:collapse;font-size:13px}
    th{text-align:left;padding:8px 10px;background:#f5f5f5;border-bottom:2px solid #ddd}
    td{padding:8px 10px;border-bottom:1px solid #eee}
    .badge{display:inline-block;padding:2px 8px;border-radius:12px;font-size:11px;font-weight:600}
    .high{background:#ffebee;color:#c62828}
    .medium{background:#fff8e1;color:#f57f17}
    .low{background:#e8f5e9;color:#2e7d32}
    .footer{margin-top:40px;font-size:11px;color:#999;border-top:1px solid #eee;padding-top:12px}
  </style>
</head>
<body>
  <h1>Campaign Report: ${campaign.name}</h1>
  <p class="meta">
    Organisation: ${config.app.orgName} &nbsp;|&nbsp;
    Phase: ${campaign.phase} &nbsp;|&nbsp;
    Status: ${campaign.status} &nbsp;|&nbsp;
    Generated: ${new Date().toISOString()}
  </p>

  <h2>Summary</h2>
  <table>
    <tr><th>Metric</th><th>Count</th></tr>
    <tr><td>Total sent</td><td>${summary.total_sent}</td></tr>
    <tr><td>Opened</td><td>${summary.opened}</td></tr>
    <tr><td>Clicked</td><td>${summary.clicked}</td></tr>
    <tr><td>Submitted (credentials discarded)</td><td>${summary.submitted}</td></tr>
    <tr><td>Reported</td><td>${summary.reported}</td></tr>
    <tr><td>Opted out</td><td>${summary.opted_out}</td></tr>
  </table>

  ${latestResult ? `
  <h2>Template Analysis (engine v${latestResult.engine_version})</h2>
  <p>Risk level: <span class="badge ${latestResult.risk_level}">${latestResult.risk_level.toUpperCase()}</span>
     &nbsp; Decision: <strong>${latestResult.decision}</strong>
     &nbsp; Score: ${latestResult.total_score}</p>
  <p>${latestResult.summary}</p>
  ${latestResult.reasons && latestResult.reasons.length > 0 ? `
  <table>
    <tr><th>Indicator</th></tr>
    ${latestResult.reasons.map((r) => `<tr><td>${r}</td></tr>`).join('')}
  </table>` : ''}
  ` : ''}

  <h2>Events (pseudonymised — participant IDs only)</h2>
  <table>
    <tr><th>Participant ID</th><th>Event</th><th>Time</th><th>Risk</th></tr>
    ${events.map((e) => `
    <tr>
      <td>${e.participant_id}</td>
      <td>${e.event_type}</td>
      <td>${e.occurred_at}</td>
      <td><span class="badge ${e.risk_level || 'low'}">${(e.risk_level || 'low').toUpperCase()}</span></td>
    </tr>`).join('')}
  </table>

  <div class="footer">
    <p>CONFIDENTIAL — For internal security training use only.</p>
    <p>Participant emails are not included in this report (privacy policy).</p>
    <p>No real credentials were collected during this simulation.</p>
  </div>
</body>
</html>`;

    res.set('Content-Type', 'text/html');
    res.send(html);
  } catch (err) { next(err); }
});

// ── GET /reports/prepost/:preId/:postId ───────────────────────────────────────
router.get('/prepost/:preId/:postId', async (req, res, next) => {
  try {
    const pre  = campaignRepo.findById(req.params.preId);
    const post = campaignRepo.findById(req.params.postId);
    if (!pre)  return next(createError('E_NOT_FOUND', 'Pre-training campaign not found.'));
    if (!post) return next(createError('E_NOT_FOUND', 'Post-training campaign not found.'));

    const preSummary  = eventRepo.summariseForCampaign(pre.id);
    const postSummary = eventRepo.summariseForCampaign(post.id);
    const { compare } = require('../../security/engine/prePostComparison');
    const comparison  = compare(preSummary, postSummary);
    const format      = req.query.format || 'html';

    await appendAudit({
      actorId: req.session.user.id, actorRole: req.session.user.role,
      action: 'export.report', targetType: 'campaign', targetId: `${pre.id}:${post.id}`,
      outcome: 'success', requestId: req.id, ip: req.ip,
    });

    if (format === 'csv') {
      const c = comparison;
      const lines = [
        'metric,pre_rate,post_rate,delta_pp',
        `click_rate,${c.pre.click_rate},${c.post.click_rate},${c.deltas.click_rate}`,
        `submit_rate,${c.pre.submit_rate},${c.post.submit_rate},${c.deltas.submit_rate}`,
        `report_rate,${c.pre.report_rate},${c.post.report_rate},${c.deltas.report_rate}`,
        `sample_pre,${c.pre.total_sent},,`,
        `sample_post,${c.post.total_sent},,`,
        `improvement_score,,${c.improvementScore},`,
      ];
      res.set('Content-Type', 'text/csv');
      res.set('Content-Disposition', `attachment; filename="prepost_${pre.id}_${post.id}.csv"`);
      return res.send(lines.join('\r\n'));
    }

    // HTML pre/post report.
    const c = comparison;
    const deltaColor = (val, lowerIsBetter = true) => {
      if (val === 0) return '#555';
      const improved = lowerIsBetter ? val < 0 : val > 0;
      return improved ? '#2e7d32' : '#c62828';
    };
    const fmtDelta = (val) => (val > 0 ? '+' : '') + val.toFixed(1) + 'pp';

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <title>Pre/Post Training Report — ${config.app.orgName}</title>
  <style>
    body{font-family:sans-serif;max-width:900px;margin:40px auto;padding:0 20px;color:#333}
    h1{font-size:24px;margin-bottom:4px}
    .meta{color:#666;font-size:13px;margin-bottom:32px}
    h2{font-size:17px;margin:28px 0 12px;border-bottom:1px solid #eee;padding-bottom:6px}
    table{width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px}
    th{text-align:left;padding:8px 12px;background:#f5f5f5;border-bottom:2px solid #ddd;font-size:11px;text-transform:uppercase;letter-spacing:.5px}
    td{padding:8px 12px;border-bottom:1px solid #eee}
    .improved{background:#e8f5e9;border-left:4px solid #2e7d32;padding:14px 18px;border-radius:0 6px 6px 0;margin-bottom:16px}
    .warn{background:#fff8e1;border-left:4px solid #f39c12;padding:14px 18px;border-radius:0 6px 6px 0;margin-bottom:16px}
    .badge{display:inline-block;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:700}
    .green{background:#e8f5e9;color:#1b5e20}
    .red{background:#ffebee;color:#b71c1c}
    .footer{margin-top:40px;font-size:11px;color:#999;border-top:1px solid #eee;padding-top:12px}
    .score{font-size:36px;font-weight:800;color:${c.improved ? '#2e7d32' : '#c62828'}}
  </style>
</head>
<body>
  <h1>Pre/Post Training Comparison Report</h1>
  <p class="meta">
    Organisation: ${config.app.orgName} &nbsp;|&nbsp;
    Pre-training: <strong>${pre.name}</strong> &nbsp;|&nbsp;
    Post-training: <strong>${post.name}</strong> &nbsp;|&nbsp;
    Generated: ${new Date().toISOString()}
  </p>

  <div class="${c.improved ? 'improved' : 'warn'}">
    <div class="score">${c.improvementScore > 0 ? '+' : ''}${c.improvementScore}pp</div>
    <strong>${c.improved ? '✓ Training improved results' : '⚠ No improvement detected'}</strong>
    <p style="margin-top:4px;font-size:13px">${c.improved
      ? 'Post-training behaviour shows improvement across measured metrics.'
      : 'Post-training metrics did not improve. Consider additional training.'}</p>
  </div>

  ${c.warnings.map(w => `<div class="warn" style="font-size:13px">⚠ ${w}</div>`).join('')}

  <h2>Metric Comparison</h2>
  <table>
    <thead>
      <tr>
        <th>Metric</th>
        <th>Pre-Training (n=${c.pre.total_sent})</th>
        <th>Post-Training (n=${c.post.total_sent})</th>
        <th>Change</th>
        <th>Interpretation</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Click Rate</strong></td>
        <td>${c.pre.click_rate}%</td>
        <td>${c.post.click_rate}%</td>
        <td style="color:${deltaColor(c.deltas.click_rate)};font-weight:700">${fmtDelta(c.deltas.click_rate)}</td>
        <td style="font-size:12px;color:#555">${c.deltas.click_rate < 0 ? 'Fewer participants clicked phishing links.' : c.deltas.click_rate > 0 ? 'More participants clicked phishing links.' : 'No change.'}</td>
      </tr>
      <tr>
        <td><strong>Submit Rate</strong></td>
        <td>${c.pre.submit_rate}%</td>
        <td>${c.post.submit_rate}%</td>
        <td style="color:${deltaColor(c.deltas.submit_rate)};font-weight:700">${fmtDelta(c.deltas.submit_rate)}</td>
        <td style="font-size:12px;color:#555">${c.deltas.submit_rate < 0 ? 'Fewer participants submitted credentials.' : c.deltas.submit_rate > 0 ? 'More participants submitted credentials.' : 'No change.'}</td>
      </tr>
      <tr>
        <td><strong>Report Rate</strong></td>
        <td>${c.pre.report_rate}%</td>
        <td>${c.post.report_rate}%</td>
        <td style="color:${deltaColor(c.deltas.report_rate, false)};font-weight:700">${fmtDelta(c.deltas.report_rate)}</td>
        <td style="font-size:12px;color:#555">${c.deltas.report_rate > 0 ? 'More participants correctly reported phishing.' : c.deltas.report_rate < 0 ? 'Fewer participants reported phishing.' : 'No change.'}</td>
      </tr>
    </tbody>
  </table>

  <h2>Interpretations</h2>
  <ul style="font-size:13px;line-height:1.8;padding-left:20px">
    ${c.interpretations.map(i => `<li>${i}</li>`).join('')}
  </ul>

  <h2>Sample Size Note</h2>
  <p style="font-size:13px;color:#555">${c.sample_size_note}</p>

  <div class="footer">
    <p>CONFIDENTIAL — For internal security training use only.</p>
    <p>No participant emails or credentials are included in this report.</p>
    <p>Engine version: recorded per campaign result. Rule versions stored with each analysis result for reproducibility.</p>
    <p>Generated by BreachCoach — ${config.app.orgName}</p>
  </div>
</body>
</html>`;

    res.set('Content-Type', 'text/html');
    res.send(html);
  } catch (err) { next(err); }
});

module.exports = router;
