import { runNotificationAgent } from './notificationAgent.js';

/**
 * Recovery Agent:
 * Coordinates match confirmation, verification gating, handover planning,
 * and dual-party recovery confirmation.
 * NEVER automatically declares ownership or successful recovery.
 */
export async function runRecoveryAgent({ match, lostReport, foundReport, action = 'prepare', payload = {}, db }) {
  const now = new Date().toISOString();

  if (action === 'prepare') {
    // During initial autonomous workflow, Recovery Agent only initializes readiness
    // and enforces that verification is required before handover.
    return {
      agent: 'Recovery Agent',
      match_id: match.id,
      recovery_status: match.recovery_status,
      verification_required: match.verification_status !== 'verified',
      next_step: match.verification_status === 'verified'
        ? 'Ready for handover planning'
        : 'Awaiting private ownership verification'
    };
  }

  if (action === 'confirm_match') {
    if (match.verification_status !== 'verified') {
      throw new Error('Cannot confirm match for handover until ownership verification passes');
    }
    db.prepare(`
      UPDATE matches SET recovery_status = 'match_confirmed', updated_at = ? WHERE id = ?
    `).run(now, match.id);

    const updated = db.prepare(`SELECT * FROM matches WHERE id = ?`).get(match.id);
    return {
      agent: 'Recovery Agent',
      action,
      match_id: match.id,
      recovery_status: updated.recovery_status
    };
  }

  if (action === 'plan_handover') {
    if (match.verification_status !== 'verified') {
      throw new Error('Handover cannot be planned before ownership verification passes');
    }
    const { handover_location, handover_time, handover_notes } = payload;
    if (!handover_location || !handover_time) {
      throw new Error('handover_location and handover_time are required');
    }

    db.prepare(`
      UPDATE matches
      SET recovery_status = 'handover_planned',
          handover_location = ?,
          handover_time = ?,
          handover_notes = ?,
          updated_at = ?
      WHERE id = ?
    `).run(handover_location, handover_time, handover_notes || '', now, match.id);

    db.prepare(`
      UPDATE reports SET status = 'handover_scheduled' WHERE id IN (?, ?)
    `).run(match.lost_report_id, match.found_report_id);

    const updated = db.prepare(`SELECT * FROM matches WHERE id = ?`).get(match.id);
    await runNotificationAgent({
      eventType: 'handover_update',
      match: updated,
      lostReport,
      foundReport,
      db
    });

    return {
      agent: 'Recovery Agent',
      action,
      match_id: match.id,
      recovery_status: updated.recovery_status,
      handover_location,
      handover_time
    };
  }

  if (action === 'confirm_recovery') {
    if (match.verification_status !== 'verified') {
      throw new Error('Cannot confirm recovery before ownership verification passes');
    }
    const party = payload.party; // 'owner' | 'finder'
    if (party !== 'owner' && party !== 'finder') {
      throw new Error('party must be "owner" or "finder"');
    }

    const ownerConfirmed = party === 'owner' ? 1 : match.owner_confirmed;
    const finderConfirmed = party === 'finder' ? 1 : match.finder_confirmed;
    const bothConfirmed = ownerConfirmed === 1 && finderConfirmed === 1;

    const newRecoveryStatus = bothConfirmed
      ? 'recovered'
      : ownerConfirmed === 1
        ? 'owner_confirmed'
        : 'finder_confirmed';

    db.prepare(`
      UPDATE matches
      SET owner_confirmed = ?,
          finder_confirmed = ?,
          recovery_status = ?,
          updated_at = ?
      WHERE id = ?
    `).run(ownerConfirmed, finderConfirmed, newRecoveryStatus, now, match.id);

    if (bothConfirmed) {
      db.prepare(`
        UPDATE reports SET status = 'recovered' WHERE id IN (?, ?)
      `).run(match.lost_report_id, match.found_report_id);

      const updated = db.prepare(`SELECT * FROM matches WHERE id = ?`).get(match.id);
      await runNotificationAgent({
        eventType: 'recovered',
        match: updated,
        lostReport,
        foundReport,
        db
      });
    }

    return {
      agent: 'Recovery Agent',
      action,
      match_id: match.id,
      owner_confirmed: Boolean(ownerConfirmed),
      finder_confirmed: Boolean(finderConfirmed),
      recovery_status: newRecoveryStatus,
      fully_recovered: bothConfirmed
    };
  }

  throw new Error(`Unsupported Recovery Agent action: ${action}`);
}
