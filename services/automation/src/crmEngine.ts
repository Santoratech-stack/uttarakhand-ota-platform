import crypto from 'node:crypto';
import { getDb } from '../../../packages/shared/src/db.js';
import { normalizeIndianPhone, type CreateLeadInput, type IntentTag } from '../../../packages/shared/src/schemas.js';

export function inferIntentTag(input: CreateLeadInput): IntentTag {
  if (input.intentTag) return input.intentTag;
  if (
    input.sourceChannel === 'checkout' ||
    input.sourceChannel === 'quote_calculator' ||
    input.sourceChannel === 'callback_widget' ||
    Boolean(input.quotedTotalInr && input.quotedTotalInr > 0)
  ) {
    return 'Hot';
  }
  if (input.packageTitle?.toLowerCase().includes('flight') || input.packageTitle?.toLowerCase().includes('hotel')) {
    return 'Flight/Hotel Quote';
  }
  return 'Warm';
}

export function pickNextRoundRobinAgent(): { id: string; name: string; phone: string } {
  const db = getDb();
  const agent = db
    .prepare(`
      SELECT id, name, phone
      FROM agents
      WHERE active = 1
      ORDER BY COALESCE(last_assigned_at, '1970-01-01T00:00:00.000Z') ASC, id ASC
      LIMIT 1
    `)
    .get() as { id: string; name: string; phone: string } | undefined;

  if (!agent) {
    return { id: 'agt-arjun', name: 'Arjun Rawat', phone: '+91 98370 11201' };
  }

  db.prepare(`UPDATE agents SET last_assigned_at = ? WHERE id = ?`).run(new Date().toISOString(), agent.id);
  return agent;
}

export function scheduleLeadDrips(leadId: string) {
  const db = getDb();
  const now = Date.now();
  const ins = db.prepare(`
    INSERT INTO drip_jobs (id, lead_id, drip_type, scheduled_for, status)
    VALUES (?, ?, ?, ?, 'scheduled')
  `);
  ins.run(`drip_${crypto.randomBytes(5).toString('hex')}`, leadId, 'unbooked_24h', new Date(now + 24 * 3600_000).toISOString());
  ins.run(`drip_${crypto.randomBytes(5).toString('hex')}`, leadId, 'unbooked_72h', new Date(now + 72 * 3600_000).toISOString());
}

export function schedulePreTripDrip(bookingId: string, leadId: string | null, travelDate: string) {
  const db = getDb();
  const departureMs = Date.parse(`${travelDate}T08:00:00+05:30`);
  const targetMs = Number.isNaN(departureMs) ? Date.now() + 48 * 3600_000 : Math.max(Date.now() + 3600_000, departureMs - 48 * 3600_000);
  db.prepare(`
    INSERT INTO drip_jobs (id, lead_id, booking_id, drip_type, scheduled_for, status)
    VALUES (?, ?, ?, 'pre_trip_48h', ?, 'scheduled')
  `).run(`drip_${crypto.randomBytes(5).toString('hex')}`, leadId, bookingId, new Date(targetMs).toISOString());
}

export interface UpsertLeadResult {
  leadId: string;
  isDuplicate: boolean;
  phoneNormalized: string;
  intentTag: IntentTag;
  assignedAgent: { id: string; name: string; phone: string };
  slaDueAt: string;
}

export function upsertLeadWithRoundRobin(input: CreateLeadInput): UpsertLeadResult {
  const db = getDb();
  const phoneNormalized = normalizeIndianPhone(input.phone);
  const slaMinutes = Number(process.env.CRM_SLA_MINUTES || 5);
  const slaDueAt = new Date(Date.now() + slaMinutes * 60_000).toISOString();
  const intentTag = inferIntentTag(input);
  const attr = input.attribution || {};

  const existing = db
    .prepare(`SELECT id, full_name, assigned_agent_id, duplicate_hits, intent_tag, sla_due_at FROM leads WHERE phone_normalized = ?`)
    .get(phoneNormalized) as
    | { id: string; full_name: string | null; assigned_agent_id: string | null; duplicate_hits: number; intent_tag: IntentTag; sla_due_at: string | null }
    | undefined;

  if (existing) {
    const newIntent: IntentTag = intentTag === 'Hot' ? 'Hot' : existing.intent_tag;
    const isGenericName = (n: string | null | undefined) => {
      const cleaned = (n || '').trim();
      if (!cleaned) return true;
      return /^(guest|traveler|google ads traveler|meta ads traveler|unknown|lead)$/i.test(cleaned);
    };
    const preservedName = !isGenericName(existing.full_name)
      ? existing.full_name!.trim()
      : input.fullName.trim();
    const alternateSubmitted =
      existing.full_name &&
      !isGenericName(existing.full_name) &&
      input.fullName.trim().toLowerCase() !== existing.full_name.trim().toLowerCase();

    db.prepare(`
      UPDATE leads SET
        full_name = ?,
        email = COALESCE(NULLIF(?, ''), email),
        intent_tag = ?,
        package_id = COALESCE(?, package_id),
        package_title = COALESCE(?, package_title),
        travel_date = COALESCE(?, travel_date),
        adults = ?,
        children = ?,
        hotel_tier = ?,
        cab_addon = COALESCE(?, cab_addon),
        quoted_total_inr = COALESCE(?, quoted_total_inr),
        utm_source = COALESCE(?, utm_source),
        utm_medium = COALESCE(?, utm_medium),
        utm_campaign = COALESCE(?, utm_campaign),
        utm_term = COALESCE(?, utm_term),
        gclid = COALESCE(?, gclid),
        fbclid = COALESCE(?, fbclid),
        duplicate_hits = duplicate_hits + 1,
        sla_due_at = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      preservedName,
      input.email || '',
      newIntent,
      input.packageId ?? null,
      input.packageTitle ?? null,
      input.travelDate ?? null,
      input.adults,
      input.children,
      input.hotelTier,
      input.cabAddon ?? null,
      input.quotedTotalInr ?? null,
      attr.utm_source ?? null,
      attr.utm_medium ?? null,
      attr.utm_campaign ?? null,
      attr.utm_term ?? null,
      attr.gclid ?? null,
      attr.fbclid ?? null,
      slaDueAt,
      existing.id,
    );

    const agentRow = db
      .prepare(`SELECT id, name, phone FROM agents WHERE id = ?`)
      .get(existing.assigned_agent_id || '') as { id: string; name: string; phone: string } | undefined;
    const assignedAgent = agentRow || pickNextRoundRobinAgent();

    const altNote = alternateSubmitted
      ? ` Alternate name submitted: "${input.fullName.trim()}" (preserved "${preservedName}").`
      : '';
    db.prepare(`INSERT INTO lead_activities (id, lead_id, actor, event_type, note) VALUES (?, ?, ?, ?, ?)`).run(
      `act_${crypto.randomBytes(5).toString('hex')}`,
      existing.id,
      'Dedup Engine',
      'duplicate_merged',
      `Merged repeat enquiry via ${input.sourceChannel} (${phoneNormalized}). Intent upgraded to ${newIntent}.${altNote}`,
    );

    return {
      leadId: existing.id,
      isDuplicate: true,
      phoneNormalized,
      intentTag: newIntent,
      assignedAgent,
      slaDueAt,
    };
  }

  const leadId = `lead_${crypto.randomBytes(6).toString('hex')}`;
  const assignedAgent = pickNextRoundRobinAgent();

  db.prepare(`
    INSERT INTO leads (
      id, full_name, phone_raw, phone_normalized, email, source_channel, intent_tag, stage,
      package_id, package_title, travel_date, adults, children, hotel_tier, cab_addon,
      quoted_total_inr, notes, utm_source, utm_medium, utm_campaign, utm_term, utm_content,
      gclid, fbclid, landing_url, assigned_agent_id, sla_due_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'New Lead', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    leadId,
    input.fullName,
    input.phone,
    phoneNormalized,
    input.email || null,
    input.sourceChannel,
    intentTag,
    input.packageId ?? null,
    input.packageTitle ?? null,
    input.travelDate ?? null,
    input.adults,
    input.children,
    input.hotelTier,
    input.cabAddon ?? null,
    input.quotedTotalInr ?? null,
    input.notes ?? null,
    attr.utm_source ?? null,
    attr.utm_medium ?? null,
    attr.utm_campaign ?? null,
    attr.utm_term ?? null,
    attr.utm_content ?? null,
    attr.gclid ?? null,
    attr.fbclid ?? null,
    attr.landing_url ?? null,
    assignedAgent.id,
    slaDueAt,
  );

  db.prepare(`INSERT INTO lead_activities (id, lead_id, actor, event_type, note) VALUES (?, ?, ?, ?, ?)`).run(
    `act_${crypto.randomBytes(5).toString('hex')}`,
    leadId,
    'Auto-Router',
    'assigned',
    `Round-robin assigned to ${assignedAgent.name} (${slaMinutes}-min callback SLA alert active). Source: ${attr.utm_source || input.sourceChannel}`,
  );

  scheduleLeadDrips(leadId);

  return {
    leadId,
    isDuplicate: false,
    phoneNormalized,
    intentTag,
    assignedAgent,
    slaDueAt,
  };
}
