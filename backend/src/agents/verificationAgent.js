import { makeId, safeJsonParse } from '../utils/id.js';

/**
 * Verification Agent:
 * Generates private ownership verification questions from the lost owner's
 * non-public distinguishing characteristics.
 * NEVER exposes secret answers in public APIs or to the finder.
 */
export async function runVerificationAgent({ match, lostReport, foundReport, db }) {
  const existing = db.prepare(`SELECT * FROM verification_challenges WHERE match_id = ?`).get(match.id);
  if (existing) {
    return {
      agent: 'Verification Agent',
      match_id: match.id,
      challenge_id: existing.id,
      questions_count: safeJsonParse(existing.questions_json, []).length,
      status: 'already_prepared'
    };
  }

  const privateTraits = safeJsonParse(lostReport.private_characteristics_json, []);
  const questions = [];
  const answerKeys = [];

  if (Array.isArray(privateTraits) && privateTraits.length > 0) {
    privateTraits.forEach((trait, idx) => {
      const label = typeof trait === 'string' ? `Distinguishing detail #${idx + 1}` : (trait.label || `Detail #${idx + 1}`);
      const secretVal = typeof trait === 'string' ? trait : (trait.value || '');
      if (!secretVal.trim()) return;

      const qId = `Q${idx + 1}`;
      questions.push({
        id: qId,
        prompt: `Please describe the private "${label}" on this item (not visible in public listings).`,
        type: 'text'
      });
      answerKeys.push({
        id: qId,
        expected: secretVal.trim().toLowerCase()
      });
    });
  }

  // Fallback contextual question if owner didn't provide explicit private traits
  if (questions.length === 0) {
    questions.push({
      id: 'Q1',
      prompt: `Describe one specific mark, inside content, serial detail, or exact circumstance of losing "${lostReport.title}" near "${lostReport.location_name}".`,
      type: 'text'
    });
    answerKeys.push({
      id: 'Q1',
      expected: `${lostReport.location_name} ${lostReport.description}`.toLowerCase()
    });
  }

  const challengeId = makeId('VERIFY');
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO verification_challenges (
      id, match_id, questions_json, answers_key_json, attempts, created_at
    ) VALUES (?, ?, ?, ?, 0, ?)
  `).run(challengeId, match.id, JSON.stringify(questions), JSON.stringify(answerKeys), now);

  db.prepare(`
    UPDATE matches SET verification_status = 'questions_ready', updated_at = ? WHERE id = ?
  `).run(now, match.id);

  return {
    agent: 'Verification Agent',
    match_id: match.id,
    challenge_id: challengeId,
    questions_count: questions.length,
    status: 'questions_ready'
  };
}

/**
 * Server-side validation of ownership verification answers.
 * Never reveals the expected answer in the response.
 */
export function evaluateVerificationAnswers({ matchId, submittedAnswers, db }) {
  const challenge = db.prepare(`SELECT * FROM verification_challenges WHERE match_id = ?`).get(matchId);
  if (!challenge) {
    throw new Error('Verification challenge not found for this match');
  }

  const answerKeys = safeJsonParse(challenge.answers_key_json, []);
  if (!answerKeys.length) {
    throw new Error('No verification answer keys configured');
  }

  let matchedCount = 0;
  const perQuestion = [];

  for (const key of answerKeys) {
    const provided = (submittedAnswers?.[key.id] || '').toString().trim().toLowerCase();
    const expectedTokens = key.expected
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2);

    const providedTokens = provided
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2);

    let hit = false;
    if (provided && expectedTokens.length > 0) {
      const overlap = expectedTokens.filter((t) => providedTokens.includes(t) || provided.includes(t));
      const ratio = overlap.length / expectedTokens.length;
      hit = ratio >= 0.4 || provided.includes(key.expected);
    }

    if (hit) matchedCount++;
    perQuestion.push({
      id: key.id,
      matched: hit
    });
  }

  const passRatio = matchedCount / answerKeys.length;
  const passed = passRatio >= 0.6;
  const now = new Date().toISOString();

  const evaluation = {
    passed,
    matched_count: matchedCount,
    total_questions: answerKeys.length,
    score_percent: Math.round(passRatio * 100),
    per_question: perQuestion,
    evaluated_at: now
  };

  db.prepare(`
    UPDATE verification_challenges
    SET submitted_answers_json = ?, evaluation_json = ?, attempts = attempts + 1
    WHERE id = ?
  `).run(JSON.stringify(submittedAnswers || {}), JSON.stringify(evaluation), challenge.id);

  const newStatus = passed ? 'verified' : 'rejected';
  db.prepare(`
    UPDATE matches SET verification_status = ?, updated_at = ? WHERE id = ?
  `).run(newStatus, now, matchId);

  if (passed) {
    const match = db.prepare(`SELECT * FROM matches WHERE id = ?`).get(matchId);
    if (match) {
      db.prepare(`UPDATE reports SET status = 'verified' WHERE id IN (?, ?)`).run(match.lost_report_id, match.found_report_id);
    }
  }

  return evaluation;
}
