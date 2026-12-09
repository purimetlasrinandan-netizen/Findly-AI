import { scoreReportPair } from '../services/matchingEngine.js';
import { makeId } from '../utils/id.js';

const CANDIDATE_THRESHOLD = 45;

/**
 * Matching Agent: Compares a newly submitted report against opposite-type open reports,
 * ranks candidates, and persists matches above threshold.
 */
export async function runMatchingAgent({ report, db }) {
  const oppositeType = report.type === 'lost' ? 'found' : 'lost';
  const candidates = db.prepare(`
    SELECT * FROM reports
    WHERE type = ? AND status != 'recovered'
    ORDER BY created_at DESC
  `).all(oppositeType);

  const evaluated = [];
  const createdOrUpdatedMatches = [];
  const now = new Date().toISOString();

  for (const candidate of candidates) {
    const lostReport = report.type === 'lost' ? report : candidate;
    const foundReport = report.type === 'found' ? report : candidate;

    const result = scoreReportPair(lostReport, foundReport);
    evaluated.push({
      candidate_id: candidate.id,
      overall_score: result.overall_score,
      confidence: result.confidence
    });

    if (result.overall_score >= CANDIDATE_THRESHOLD) {
      const existing = db.prepare(`
        SELECT * FROM matches
        WHERE lost_report_id = ? AND found_report_id = ?
      `).get(lostReport.id, foundReport.id);

      let matchId;
      if (existing) {
        matchId = existing.id;
        db.prepare(`
          UPDATE matches
          SET overall_score = ?, confidence = ?, factors_json = ?,
              supporting_reasons_json = ?, contradicting_evidence_json = ?, updated_at = ?
          WHERE id = ?
        `).run(
          result.overall_score,
          result.confidence,
          JSON.stringify(result.factors),
          JSON.stringify(result.supporting_reasons),
          JSON.stringify(result.contradicting_evidence),
          now,
          matchId
        );
      } else {
        matchId = makeId('MATCH');
        db.prepare(`
          INSERT INTO matches (
            id, lost_report_id, found_report_id, overall_score, confidence,
            factors_json, supporting_reasons_json, contradicting_evidence_json,
            verification_status, recovery_status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'none', ?, ?)
        `).run(
          matchId,
          lostReport.id,
          foundReport.id,
          result.overall_score,
          result.confidence,
          JSON.stringify(result.factors),
          JSON.stringify(result.supporting_reasons),
          JSON.stringify(result.contradicting_evidence),
          now,
          now
        );
      }

      // Mark reports as matched (candidate stage, NOT recovered)
      db.prepare(`UPDATE reports SET status = 'matched' WHERE id IN (?, ?) AND status = 'open'`)
        .run(lostReport.id, foundReport.id);

      createdOrUpdatedMatches.push({
        match_id: matchId,
        lost_report_id: lostReport.id,
        found_report_id: foundReport.id,
        overall_score: result.overall_score,
        confidence: result.confidence,
        supporting_reasons: result.supporting_reasons,
        contradicting_evidence: result.contradicting_evidence
      });
    }
  }

  createdOrUpdatedMatches.sort((a, b) => b.overall_score - a.overall_score);

  return {
    agent: 'Matching Agent',
    trigger_report_id: report.id,
    candidates_scanned: candidates.length,
    threshold: CANDIDATE_THRESHOLD,
    matches_found: createdOrUpdatedMatches.length,
    ranked_matches: createdOrUpdatedMatches,
    evaluated_summary: evaluated.slice(0, 10)
  };
}
