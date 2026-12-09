import { makeId } from '../utils/id.js';
import { runVisionAgent } from './visionAgent.js';
import { runMatchingAgent } from './matchingAgent.js';
import { runVerificationAgent } from './verificationAgent.js';
import { runNotificationAgent } from './notificationAgent.js';
import { runRecoveryAgent } from './recoveryAgent.js';

const AGENT_SEQUENCE = [
  'Vision Agent',
  'Matching Agent',
  'Verification Agent',
  'Notification Agent',
  'Recovery Agent'
];

function initInvestigation(db, triggerReportId) {
  const investigationId = makeId('INV');
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO investigations (id, trigger_report_id, status, summary, started_at)
    VALUES (?, ?, 'running', 'Autonomous investigation started', ?)
  `).run(investigationId, triggerReportId, now);

  const runIds = {};
  AGENT_SEQUENCE.forEach((agentName, idx) => {
    const runId = makeId('RUN');
    runIds[agentName] = runId;
    db.prepare(`
      INSERT INTO agent_runs (id, investigation_id, agent_name, step_order, status)
      VALUES (?, ?, ?, ?, 'pending')
    `).run(runId, investigationId, agentName, idx + 1);
  });

  return { investigationId, runIds };
}

async function executeAgentStep(db, runId, inputSummary, fn) {
  const start = Date.now();
  const startedAt = new Date().toISOString();
  db.prepare(`
    UPDATE agent_runs
    SET status = 'running', input_summary_json = ?, started_at = ?
    WHERE id = ?
  `).run(JSON.stringify(inputSummary), startedAt, runId);

  try {
    const output = await fn();
    const duration = Date.now() - start;
    const completedAt = new Date().toISOString();
    db.prepare(`
      UPDATE agent_runs
      SET status = 'success', output_summary_json = ?, completed_at = ?, duration_ms = ?
      WHERE id = ?
    `).run(JSON.stringify(output), completedAt, duration, runId);
    return output;
  } catch (err) {
    const duration = Date.now() - start;
    const completedAt = new Date().toISOString();
    db.prepare(`
      UPDATE agent_runs
      SET status = 'failed', error_message = ?, completed_at = ?, duration_ms = ?
      WHERE id = ?
    `).run(err.message || 'Unknown error', completedAt, duration, runId);
    throw err;
  }
}

function markSkipped(db, runId, reason) {
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE agent_runs
    SET status = 'skipped', output_summary_json = ?, started_at = ?, completed_at = ?, duration_ms = 0
    WHERE id = ?
  `).run(JSON.stringify({ skipped: true, reason }), now, now, runId);
}

/**
 * Central Orchestrator:
 * Executes Vision -> Matching -> Verification -> Notification -> Recovery
 * and records every step's real execution state in SQLite.
 */
export async function runInvestigationWorkflow({ reportId, db, uploadsDir }) {
  const report = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(reportId);
  if (!report) {
    throw new Error(`Report ${reportId} not found`);
  }

  const { investigationId, runIds } = initInvestigation(db, reportId);

  try {
    // 1. Vision Agent
    const visionResult = await executeAgentStep(
      db,
      runIds['Vision Agent'],
      { report_id: reportId, has_image: Boolean(report.image_path) },
      () => runVisionAgent({ report, uploadsDir, db })
    );

    const updatedReport = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(reportId);

    // 2. Matching Agent
    const matchResult = await executeAgentStep(
      db,
      runIds['Matching Agent'],
      { report_id: reportId, type: updatedReport.type, category: updatedReport.category },
      () => runMatchingAgent({ report: updatedReport, db })
    );

    const topMatches = matchResult.ranked_matches || [];

    if (topMatches.length === 0) {
      markSkipped(db, runIds['Verification Agent'], 'No candidate matches above threshold');
      markSkipped(db, runIds['Notification Agent'], 'No candidate matches to notify');
      markSkipped(db, runIds['Recovery Agent'], 'Awaiting compatible candidate match');

      db.prepare(`
        UPDATE investigations
        SET status = 'completed',
            summary = ?,
            completed_at = ?
        WHERE id = ?
      `).run(
        `Vision analyzed (${visionResult.vision_status}); scanned ${matchResult.candidates_scanned} candidate(s), 0 matches above threshold.`,
        new Date().toISOString(),
        investigationId
      );

      return { investigationId, visionResult, matchResult, matches_found: 0 };
    }

    // 3. Verification Agent (prepare questions for each promising match)
    const verificationOutputs = await executeAgentStep(
      db,
      runIds['Verification Agent'],
      { match_ids: topMatches.map((m) => m.match_id) },
      async () => {
        const results = [];
        for (const m of topMatches) {
          const matchRow = db.prepare(`SELECT * FROM matches WHERE id = ?`).get(m.match_id);
          const lostRow = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(m.lost_report_id);
          const foundRow = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(m.found_report_id);
          const v = await runVerificationAgent({ match: matchRow, lostReport: lostRow, foundReport: foundRow, db });
          results.push(v);
        }
        return results;
      }
    );

    // 4. Notification Agent
    const notificationOutputs = await executeAgentStep(
      db,
      runIds['Notification Agent'],
      { match_count: topMatches.length },
      async () => {
        const results = [];
        for (const m of topMatches) {
          const matchRow = db.prepare(`SELECT * FROM matches WHERE id = ?`).get(m.match_id);
          const lostRow = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(m.lost_report_id);
          const foundRow = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(m.found_report_id);
          const n1 = await runNotificationAgent({
            eventType: 'match_found',
            match: matchRow,
            lostReport: lostRow,
            foundReport: foundRow,
            db
          });
          const n2 = await runNotificationAgent({
            eventType: 'verification_ready',
            match: matchRow,
            lostReport: lostRow,
            foundReport: foundRow,
            db
          });
          results.push(n1, n2);
        }
        return results;
      }
    );

    // 5. Recovery Agent (prepares recovery state, never auto-confirms)
    const recoveryOutputs = await executeAgentStep(
      db,
      runIds['Recovery Agent'],
      { top_match_id: topMatches[0].match_id },
      async () => {
        const results = [];
        for (const m of topMatches) {
          const matchRow = db.prepare(`SELECT * FROM matches WHERE id = ?`).get(m.match_id);
          const lostRow = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(m.lost_report_id);
          const foundRow = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(m.found_report_id);
          const r = await runRecoveryAgent({ match: matchRow, lostReport: lostRow, foundReport: foundRow, action: 'prepare', db });
          results.push(r);
        }
        return results;
      }
    );

    db.prepare(`
      UPDATE investigations
      SET status = 'completed',
          summary = ?,
          completed_at = ?
      WHERE id = ?
    `).run(
      `Identified ${topMatches.length} candidate match(es). Top score: ${topMatches[0].overall_score}% (${topMatches[0].confidence}). Verification required.`,
      new Date().toISOString(),
      investigationId
    );

    return {
      investigationId,
      visionResult,
      matchResult,
      verificationOutputs,
      notificationOutputs,
      recoveryOutputs
    };
  } catch (err) {
    db.prepare(`
      UPDATE investigations
      SET status = 'failed', summary = ?, completed_at = ?
      WHERE id = ?
    `).run(`Investigation failed: ${err.message}`, new Date().toISOString(), investigationId);
    throw err;
  }
}
