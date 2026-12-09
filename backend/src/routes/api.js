import express from 'express';
import multer from 'multer';
import path from 'node:path';
import { db, uploadsDir } from '../db.js';
import { makeId, safeJsonParse } from '../utils/id.js';
import { resolveCoordinates } from '../utils/geo.js';
import { runInvestigationWorkflow } from '../agents/orchestrator.js';
import { evaluateVerificationAnswers } from '../agents/verificationAgent.js';
import { runNotificationAgent } from '../agents/notificationAgent.js';
import { runRecoveryAgent } from '../agents/recoveryAgent.js';
import { ALLOWED_CATEGORIES } from '../services/geminiVision.js';

const router = express.Router();

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = file.mimetype === 'image/png' ? '.png' : file.mimetype === 'image/webp' ? '.webp' : '.jpg';
    cb(null, `${makeId('IMG')}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Invalid image type. Only JPEG, PNG, and WebP are allowed.'));
    }
    cb(null, true);
  }
});

/**
 * Sanitize report for public APIs: NEVER expose private_characteristics_json!
 */
function sanitizePublicReport(row) {
  if (!row) return null;
  const privateTraits = safeJsonParse(row.private_characteristics_json, []);
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    category: row.category,
    description: row.description,
    location_name: row.location_name,
    latitude: row.latitude,
    longitude: row.longitude,
    occurred_at: row.occurred_at,
    image_path: row.image_path,
    vision_status: row.vision_status,
    vision_analysis: safeJsonParse(row.vision_analysis_json, null),
    additional_observations: row.additional_observations,
    has_private_characteristics: Array.isArray(privateTraits) && privateTraits.length > 0,
    private_characteristics_count: Array.isArray(privateTraits) ? privateTraits.length : 0,
    reporter_name: row.reporter_name,
    is_demo: Boolean(row.is_demo),
    status: row.status,
    created_at: row.created_at
  };
}

function sanitizeMatch(row) {
  if (!row) return null;
  const lost = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(row.lost_report_id);
  const found = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(row.found_report_id);
  const challenge = db.prepare(`SELECT id, match_id, questions_json, evaluation_json, attempts, created_at FROM verification_challenges WHERE match_id = ?`).get(row.id);

  return {
    id: row.id,
    lost_report_id: row.lost_report_id,
    found_report_id: row.found_report_id,
    overall_score: row.overall_score,
    confidence: row.confidence,
    factors: safeJsonParse(row.factors_json, {}),
    supporting_reasons: safeJsonParse(row.supporting_reasons_json, []),
    contradicting_evidence: safeJsonParse(row.contradicting_evidence_json, []),
    verification_status: row.verification_status,
    recovery_status: row.recovery_status,
    handover_location: row.handover_location,
    handover_time: row.handover_time,
    handover_notes: row.handover_notes,
    owner_confirmed: Boolean(row.owner_confirmed),
    finder_confirmed: Boolean(row.finder_confirmed),
    created_at: row.created_at,
    updated_at: row.updated_at,
    lost_report: sanitizePublicReport(lost),
    found_report: sanitizePublicReport(found),
    verification_challenge: challenge
      ? {
          id: challenge.id,
          questions: safeJsonParse(challenge.questions_json, []),
          evaluation: safeJsonParse(challenge.evaluation_json, null),
          attempts: challenge.attempts,
          created_at: challenge.created_at
        }
      : null
  };
}

// Health & system status
router.get('/health', (_req, res) => {
  const geminiConfigured = Boolean((process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim());
  res.json({
    ok: true,
    gemini_configured: geminiConfigured,
    vision_mode: geminiConfigured ? 'gemini' : 'fallback',
    categories: ALLOWED_CATEGORIES
  });
});

// Dashboard summary metrics
router.get('/dashboard', (_req, res) => {
  const totalLost = db.prepare(`SELECT COUNT(*) AS c FROM reports WHERE type = 'lost'`).get().c;
  const totalFound = db.prepare(`SELECT COUNT(*) AS c FROM reports WHERE type = 'found'`).get().c;
  const potentialMatches = db.prepare(`SELECT COUNT(*) AS c FROM matches WHERE recovery_status != 'recovered'`).get().c;
  const recoveredItems = db.prepare(`SELECT COUNT(*) AS c FROM matches WHERE recovery_status = 'recovered'`).get().c;
  const unreadNotifications = db.prepare(`SELECT COUNT(*) AS c FROM notifications WHERE is_read = 0`).get().c;

  const recentInvestigations = db.prepare(`
    SELECT i.*, r.title AS report_title, r.type AS report_type, r.is_demo AS report_is_demo
    FROM investigations i
    JOIN reports r ON r.id = i.trigger_report_id
    ORDER BY i.started_at DESC
    LIMIT 10
  `).all().map((inv) => {
    const runs = db.prepare(`
      SELECT id, agent_name, step_order, status, duration_ms, error_message, started_at, completed_at
      FROM agent_runs
      WHERE investigation_id = ?
      ORDER BY step_order ASC
    `).all(inv.id);
    return { ...inv, report_is_demo: Boolean(inv.report_is_demo), agent_runs: runs };
  });

  const recentMatches = db.prepare(`
    SELECT * FROM matches ORDER BY updated_at DESC LIMIT 8
  `).all().map(sanitizeMatch);

  res.json({
    metrics: {
      total_lost: totalLost,
      total_found: totalFound,
      potential_matches: potentialMatches,
      recovered_items: recoveredItems,
      unread_notifications: unreadNotifications
    },
    recent_investigations: recentInvestigations,
    recent_matches: recentMatches
  });
});

// List reports (public sanitized view)
router.get('/reports', (req, res) => {
  const { type } = req.query;
  let rows;
  if (type === 'lost' || type === 'found') {
    rows = db.prepare(`SELECT * FROM reports WHERE type = ? ORDER BY created_at DESC`).all(type);
  } else {
    rows = db.prepare(`SELECT * FROM reports ORDER BY created_at DESC`).all();
  }
  res.json({ reports: rows.map(sanitizePublicReport) });
});

// Get single report (public sanitized view)
router.get('/reports/:id', (req, res) => {
  const row = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Report not found' });
  res.json({ report: sanitizePublicReport(row) });
});

// Create Lost or Found report + trigger autonomous investigation
router.post('/reports', upload.single('image'), async (req, res) => {
  try {
    const {
      type,
      title,
      category,
      description,
      location_name,
      latitude,
      longitude,
      occurred_at,
      private_characteristics,
      additional_observations,
      reporter_name,
      reporter_contact,
      is_demo
    } = req.body;

    if (type !== 'lost' && type !== 'found') {
      return res.status(400).json({ error: 'type must be "lost" or "found"' });
    }
    if (!description || !description.trim()) {
      return res.status(400).json({ error: 'description is required' });
    }
    if (!location_name || !location_name.trim()) {
      return res.status(400).json({ error: 'location_name is required' });
    }

    const reportId = makeId(type === 'lost' ? 'LOST' : 'FOUND');
    const cleanTitle = (title && title.trim()) || description.trim().slice(0, 60);
    const cleanCategory = (category && category.trim()) || 'Other';
    const cleanOccurredAt = occurred_at || new Date().toISOString();

    const parsedLat = latitude !== undefined && latitude !== '' ? Number(latitude) : null;
    const parsedLng = longitude !== undefined && longitude !== '' ? Number(longitude) : null;
    const coords = resolveCoordinates(location_name, parsedLat, parsedLng);

    let parsedPrivate = [];
    if (type === 'lost' && private_characteristics) {
      if (typeof private_characteristics === 'string') {
        const tryJson = safeJsonParse(private_characteristics, null);
        if (Array.isArray(tryJson)) {
          parsedPrivate = tryJson;
        } else {
          parsedPrivate = private_characteristics
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line, i) => ({ label: `Distinguishing Feature #${i + 1}`, value: line }));
        }
      } else if (Array.isArray(private_characteristics)) {
        parsedPrivate = private_characteristics;
      }
    }

    const imagePath = req.file ? `/uploads/${req.file.filename}` : null;
    const imageMime = req.file ? req.file.mimetype : null;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO reports (
        id, type, title, category, description, location_name, latitude, longitude,
        occurred_at, image_path, image_mime, vision_status, private_characteristics_json,
        additional_observations, reporter_name, reporter_contact, is_demo, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, 'open', ?)
    `).run(
      reportId,
      type,
      cleanTitle,
      cleanCategory,
      description.trim(),
      location_name.trim(),
      coords.lat,
      coords.lng,
      cleanOccurredAt,
      imagePath,
      imageMime,
      JSON.stringify(parsedPrivate),
      additional_observations ? additional_observations.trim() : null,
      reporter_name ? reporter_name.trim() : 'Anonymous',
      reporter_contact ? reporter_contact.trim() : '',
      is_demo === true || is_demo === 'true' || is_demo === '1' ? 1 : 0,
      now
    );

    // Run the 5-agent investigation workflow
    const investigation = await runInvestigationWorkflow({ reportId, db, uploadsDir });
    const savedReport = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(reportId);

    res.status(201).json({
      report: sanitizePublicReport(savedReport),
      investigation_id: investigation.investigationId,
      matches_found: investigation.matchResult?.matches_found || 0
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to create report' });
  }
});

// List all matches
router.get('/matches', (_req, res) => {
  const rows = db.prepare(`SELECT * FROM matches ORDER BY overall_score DESC, updated_at DESC`).all();
  res.json({ matches: rows.map(sanitizeMatch) });
});

// Get single match
router.get('/matches/:id', (req, res) => {
  const row = db.prepare(`SELECT * FROM matches WHERE id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Match not found' });
  res.json({ match: sanitizeMatch(row) });
});

// Submit ownership verification answers
router.post('/matches/:id/verify', async (req, res) => {
  try {
    const match = db.prepare(`SELECT * FROM matches WHERE id = ?`).get(req.params.id);
    if (!match) return res.status(404).json({ error: 'Match not found' });

    const { answers } = req.body;
    if (!answers || typeof answers !== 'object') {
      return res.status(400).json({ error: 'answers object is required' });
    }

    const evaluation = evaluateVerificationAnswers({
      matchId: match.id,
      submittedAnswers: answers,
      db
    });

    const updatedMatch = db.prepare(`SELECT * FROM matches WHERE id = ?`).get(match.id);
    const lostReport = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(match.lost_report_id);
    const foundReport = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(match.found_report_id);

    await runNotificationAgent({
      eventType: evaluation.passed ? 'verification_passed' : 'verification_failed',
      match: updatedMatch,
      lostReport,
      foundReport,
      db
    });

    res.json({
      evaluation,
      match: sanitizeMatch(updatedMatch)
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Recovery Agent actions: confirm_match, plan_handover, confirm_recovery
router.post('/matches/:id/recovery', async (req, res) => {
  try {
    const match = db.prepare(`SELECT * FROM matches WHERE id = ?`).get(req.params.id);
    if (!match) return res.status(404).json({ error: 'Match not found' });

    const lostReport = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(match.lost_report_id);
    const foundReport = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(match.found_report_id);
    const { action, ...payload } = req.body;

    const result = await runRecoveryAgent({
      match,
      lostReport,
      foundReport,
      action,
      payload,
      db
    });

    const updatedMatch = db.prepare(`SELECT * FROM matches WHERE id = ?`).get(match.id);
    res.json({ result, match: sanitizeMatch(updatedMatch) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Investigations list & detail (live execution status and agent logs)
router.get('/investigations', (_req, res) => {
  const rows = db.prepare(`
    SELECT i.*, r.title AS report_title, r.type AS report_type, r.is_demo AS report_is_demo
    FROM investigations i
    JOIN reports r ON r.id = i.trigger_report_id
    ORDER BY i.started_at DESC
  `).all().map((inv) => {
    const runs = db.prepare(`
      SELECT * FROM agent_runs WHERE investigation_id = ? ORDER BY step_order ASC
    `).all(inv.id).map((run) => ({
      ...run,
      input_summary: safeJsonParse(run.input_summary_json, null),
      output_summary: safeJsonParse(run.output_summary_json, null)
    }));
    return {
      ...inv,
      report_is_demo: Boolean(inv.report_is_demo),
      agent_runs: runs
    };
  });
  res.json({ investigations: rows });
});

// Notifications
router.get('/notifications', (_req, res) => {
  const rows = db.prepare(`SELECT * FROM notifications ORDER BY created_at DESC LIMIT 50`).all();
  res.json({
    notifications: rows.map((n) => ({ ...n, is_read: Boolean(n.is_read) }))
  });
});

router.post('/notifications/:id/read', (req, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

router.post('/notifications/read-all', (_req, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1`).run();
  res.json({ ok: true });
});

// Multer error handler
router.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError || err.message?.includes('Invalid image type')) {
    return res.status(400).json({ error: err.message });
  }
  res.status(500).json({ error: 'Internal server error' });
});

export default router;
