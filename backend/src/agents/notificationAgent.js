import { makeId } from '../utils/id.js';

/**
 * Notification Agent:
 * Creates deduplicated in-app notifications when promising matches are found
 * or when verification / recovery status changes.
 */
export async function runNotificationAgent({
  eventType,
  match,
  lostReport,
  foundReport,
  customTitle,
  customMessage,
  db
}) {
  const now = new Date().toISOString();
  const dedupeKey = `${eventType}:${match.id}:${match.verification_status}:${match.recovery_status}`;

  const existing = db.prepare(`SELECT id FROM notifications WHERE dedupe_key = ?`).get(dedupeKey);
  if (existing) {
    return {
      agent: 'Notification Agent',
      created: false,
      reason: 'Duplicate notification prevented',
      notification_id: existing.id
    };
  }

  let title = customTitle;
  let message = customMessage;
  let type = eventType;

  if (!title || !message) {
    switch (eventType) {
      case 'match_found':
        title = `Potential Match (${match.overall_score}% ${match.confidence.toUpperCase()})`;
        message = `Candidate match between Lost "${lostReport.title}" (${lostReport.id}) and Found "${foundReport.title}" (${foundReport.id}). Ownership verification required.`;
        break;
      case 'verification_ready':
        title = `Ownership Verification Ready`;
        message = `Private ownership questions prepared for match ${match.id} (${lostReport.title}). Complete verification before handover.`;
        break;
      case 'verification_passed':
        title = `Ownership Verified`;
        message = `Ownership verification passed for match ${match.id}. Recovery Agent is ready to coordinate handover.`;
        break;
      case 'verification_failed':
        title = `Verification Unsuccessful`;
        message = `Submitted ownership details did not match private records for ${match.id}.`;
        break;
      case 'handover_update':
        title = `Handover Scheduled`;
        message = `Handover planned for match ${match.id} at ${match.handover_location || 'designated safe point'}.`;
        break;
      case 'recovered':
        title = `Item Successfully Recovered`;
        message = `Both parties confirmed recovery for "${lostReport.title}" (${match.id}). Case closed.`;
        break;
      default:
        title = `Investigation Update (${match.id})`;
        message = `Status updated for match ${match.id}.`;
    }
  }

  const notifId = makeId('NOTIF');
  db.prepare(`
    INSERT INTO notifications (
      id, target_role, report_id, match_id, title, message, type, dedupe_key, is_read, created_at
    ) VALUES (?, 'all', ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(notifId, lostReport?.id || null, match.id, title, message, type, dedupeKey, now);

  return {
    agent: 'Notification Agent',
    created: true,
    notification_id: notifId,
    title,
    type
  };
}
