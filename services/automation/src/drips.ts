import { getDb } from '../../../packages/shared/src/db.js';
import { dispatchWhatsAppMessage } from './whatsapp.js';

export function cancelDripsForStage(leadId: string, stage: string): number {
  const db = getDb();
  let cancelled = 0;
  if (['Token Paid', 'Confirmed', 'Lost'].includes(stage)) {
    const res = db
      .prepare(`UPDATE drip_jobs SET status = 'cancelled', executed_at = datetime('now') WHERE lead_id = ? AND status = 'scheduled' AND drip_type LIKE 'unbooked_%'`)
      .run(leadId);
    cancelled += Number(res.changes);
  }
  if (stage === 'Lost') {
    const res = db
      .prepare(`UPDATE drip_jobs SET status = 'cancelled', executed_at = datetime('now') WHERE lead_id = ? AND status = 'scheduled' AND drip_type = 'pre_trip_48h'`)
      .run(leadId);
    cancelled += Number(res.changes);
  }
  return cancelled;
}

export async function runDripJobNow(dripId: string) {
  const db = getDb();
  const job = db
    .prepare(`SELECT d.*, l.full_name, l.phone_normalized, l.package_title, l.stage FROM drip_jobs d LEFT JOIN leads l ON d.lead_id = l.id WHERE d.id = ?`)
    .get(dripId) as
    | {
        id: string;
        lead_id: string | null;
        booking_id: string | null;
        drip_type: string;
        status: string;
        full_name: string | null;
        phone_normalized: string | null;
        package_title: string | null;
        stage: string | null;
      }
    | undefined;

  if (!job) {
    return { executed: false, notFound: true, reason: 'Job not found' };
  }

  if (job.status === 'sent' || job.status === 'cancelled') {
    return { executed: false, reason: `Job already ${job.status}` };
  }

  if (!job.phone_normalized) {
    return { executed: false, reason: 'Lead phone number missing' };
  }

  if (
    (job.drip_type.startsWith('unbooked_') && job.stage && ['Token Paid', 'Confirmed', 'Lost'].includes(job.stage)) ||
    (job.drip_type === 'pre_trip_48h' && job.stage === 'Lost')
  ) {
    db.prepare(`UPDATE drip_jobs SET status = 'cancelled', executed_at = datetime('now') WHERE id = ?`).run(dripId);
    return { executed: false, reason: `Skipped because lead stage is ${job.stage}` };
  }

  const name = job.full_name?.split(' ')[0] || 'Traveler';
  const pkg = job.package_title || 'your Uttarakhand winter getaway';

  let body = '';
  if (job.drip_type === 'unbooked_24h') {
    body = `Hi ${name}! Peak snow-season chalets for *${pkg}* are filling fast this week. Shall we lock your preferred dates with just a 25% refundable token? Reply *YES* and your Dehradun specialist will call.`;
  } else if (job.drip_type === 'unbooked_72h') {
    body = `Namaste ${name} — complimentary *snow-chain cab upgrade* worth ₹2,500 is open for bookings on *${pkg}* confirmed in the next 24 hrs. Let us know if you'd like a revised INR quote!`;
  } else {
    body = `Pre-trip advisory for ${name}: Your *DoonPeak Journeys* departure is in 48 hours! Live weather looks crisp & clear. Your chauffeur contact & hotel check-in slip are ready — call +91 135 274 8900 anytime.`;
  }

  const msg = await dispatchWhatsAppMessage({
    leadId: job.lead_id,
    bookingId: job.booking_id,
    phoneNormalized: job.phone_normalized,
    templateName: `drip_${job.drip_type}`,
    body,
    meta: { dripId },
  });

  db.prepare(`UPDATE drip_jobs SET status = 'sent', executed_at = datetime('now') WHERE id = ?`).run(dripId);
  return { executed: true, message: msg };
}
