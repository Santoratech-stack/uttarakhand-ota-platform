import crypto from 'node:crypto';
import { getDb } from '../../../packages/shared/src/db.js';
import { formatINR } from '../../../packages/shared/src/currency.js';

export type WhatsAppProvider = 'sandbox' | 'meta' | 'interakt' | 'aisensy' | 'wati';

export interface OutboundWhatsAppPayload {
  leadId?: string | null;
  bookingId?: string | null;
  phoneNormalized: string;
  templateName: string;
  body: string;
  mediaUrl?: string | null;
  meta?: Record<string, unknown>;
}

export function getWhatsAppProvider(): WhatsAppProvider {
  const p = (process.env.WHATSAPP_PROVIDER || 'sandbox').toLowerCase();
  if (['meta', 'interakt', 'aisensy', 'wati'].includes(p)) return p as WhatsAppProvider;
  return 'sandbox';
}

export async function dispatchWhatsAppMessage(payload: OutboundWhatsAppPayload) {
  const provider = getWhatsAppProvider();
  const db = getDb();
  const id = `wa_${crypto.randomBytes(6).toString('hex')}`;
  let externalId = `wamid.sandbox_${crypto.randomBytes(5).toString('hex')}`;
  let status = 'delivered';

  // Live provider hooks when credentials are provided via .env
  if (provider === 'meta' && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN) {
    try {
      const res = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: payload.phoneNormalized.replace(/\+/g, ''),
          type: 'text',
          text: { body: payload.body },
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { messages?: Array<{ id: string }> };
        externalId = json.messages?.[0]?.id || externalId;
        status = 'sent';
      } else {
        status = 'queued_fallback';
      }
    } catch {
      status = 'queued_fallback';
    }
  }

  db.prepare(`
    INSERT INTO whatsapp_messages (
      id, lead_id, booking_id, phone_normalized, direction, provider, template_name,
      body, media_url, status, external_id, payload_json
    ) VALUES (?, ?, ?, ?, 'outbound', ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    payload.leadId ?? null,
    payload.bookingId ?? null,
    payload.phoneNormalized,
    provider,
    payload.templateName,
    payload.body,
    payload.mediaUrl ?? null,
    status,
    externalId,
    JSON.stringify(payload.meta || {}),
  );

  if (payload.leadId) {
    db.prepare(`INSERT INTO lead_activities (id, lead_id, actor, event_type, note) VALUES (?, ?, ?, ?, ?)`).run(
      `act_${crypto.randomBytes(5).toString('hex')}`,
      payload.leadId,
      `WhatsApp (${provider})`,
      'whatsapp_sent',
      `Template "${payload.templateName}" sent to ${payload.phoneNormalized}`,
    );
  }

  return { id, externalId, provider, status, mediaUrl: payload.mediaUrl ?? null, body: payload.body };
}

export async function sendInstantLeadReply(params: {
  leadId: string;
  fullName: string;
  phoneNormalized: string;
  packageTitle: string;
  startingPriceInr: number;
  quotedTotalInr?: number | null;
  brochureUrl: string;
  agentName: string;
}) {
  const firstName = params.fullName.split(' ')[0] || params.fullName;
  const priceLine = params.quotedTotalInr
    ? `Your tailored quote (incl. 5% GST): ${formatINR(params.quotedTotalInr)}`
    : `Packages start at ${formatINR(params.startingPriceInr)} / adult`;

  const body = [
    `Namaste ${firstName}! Thank you for choosing *DoonPeak Journeys* (Dehradun).`,
    ``,
    `Your enquiry for *${params.packageTitle}* is live.`,
    `• ${priceLine}`,
    `• Instant PDF Brochure: ${params.brochureUrl}`,
    `• Dedicated Specialist: *${params.agentName}* will call you within *5 minutes*.`,
    ``,
    `Reply *1* to hold snow-season rooms or *2* to customize flights & cab pickup.`,
  ].join('\n');

  return dispatchWhatsAppMessage({
    leadId: params.leadId,
    phoneNormalized: params.phoneNormalized,
    templateName: 'instant_itinerary_reply_0s',
    body,
    mediaUrl: params.brochureUrl,
    meta: { trigger: '0s_instant_reply', agentName: params.agentName },
  });
}

export async function sendBookingConfirmationWhatsApp(params: {
  leadId?: string | null;
  bookingId: string;
  bookingRef: string;
  travelerName: string;
  phoneNormalized: string;
  itemTitle: string;
  travelDate: string;
  paidAmountInr: number;
  voucherUrl: string;
}) {
  const body = [
    `Confirmed! Namaste ${params.travelerName.split(' ')[0]}, your booking *${params.bookingRef}* is confirmed with *DoonPeak Journeys*.`,
    ``,
    `• Experience: *${params.itemTitle}*`,
    `• Travel Date: ${params.travelDate}`,
    `• Amount Received: ${formatINR(params.paidAmountInr)} (GST invoice attached)`,
    `• Download Voucher PDF: ${params.voucherUrl}`,
    ``,
    `Our Dehradun dispatch desk will share chauffeur details & live snowfall advisory 48 hrs before departure.`,
  ].join('\n');

  return dispatchWhatsAppMessage({
    leadId: params.leadId ?? null,
    bookingId: params.bookingId,
    phoneNormalized: params.phoneNormalized,
    templateName: 'booking_confirmed_voucher',
    body,
    mediaUrl: params.voucherUrl,
    meta: { trigger: 'post_booking_receipt', bookingRef: params.bookingRef },
  });
}

export function logInboundWhatsAppWebhook(params: {
  phoneNormalized: string;
  body: string;
  provider?: string;
  externalId?: string;
  rawPayload?: unknown;
}) {
  const db = getDb();
  const lead = db.prepare('SELECT id FROM leads WHERE phone_normalized = ?').get(params.phoneNormalized) as { id: string } | undefined;
  const id = `wa_in_${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(`
    INSERT INTO whatsapp_messages (
      id, lead_id, phone_normalized, direction, provider, template_name,
      body, status, external_id, payload_json
    ) VALUES (?, ?, ?, 'inbound', ?, 'inbound_reply', ?, 'received', ?, ?)
  `).run(
    id,
    lead?.id ?? null,
    params.phoneNormalized,
    params.provider || getWhatsAppProvider(),
    params.body,
    params.externalId || `in_${Date.now()}`,
    JSON.stringify(params.rawPayload || {}),
  );

  if (lead) {
    db.prepare(`INSERT INTO lead_activities (id, lead_id, actor, event_type, note) VALUES (?, ?, ?, ?, ?)`).run(
      `act_${crypto.randomBytes(5).toString('hex')}`,
      lead.id,
      'Traveler (WhatsApp)',
      'whatsapp_inbound',
      `Replied: "${params.body.slice(0, 120)}"`,
    );
  }
  return { id, matchedLeadId: lead?.id ?? null };
}
