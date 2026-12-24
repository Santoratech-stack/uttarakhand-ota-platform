import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import {
  CreateLeadSchema,
  CreateOrderSchema,
  CreateSubscriberSchema,
  UpdateLeadStageSchema,
  VerifyPaymentSchema,
  calculatePackageQuote,
  calculateSimpleGstBreakdown,
  getDb,
  isValidIndianPhone,
  mapPackageRow,
  normalizeIndianPhone,
  type HotelTier,
} from '../../../packages/shared/src/index.js';
import { runSeed } from '../../../packages/shared/src/seed_uttarakhand.js';
import {
  computeRazorpaySignature,
  createRazorpayOrder,
  generateBookingVoucherPdf,
  generatePackageBrochurePdf,
  getGeneratedPdfPath,
  getInventoryAdapter,
  getRazorpayConfig,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../../../services/inventory/src/index.js';
import {
  cancelDripsForStage,
  getWhatsAppProvider,
  logInboundWhatsAppWebhook,
  runDripJobNow,
  schedulePreTripDrip,
  sendBookingConfirmationWhatsApp,
  sendInstantLeadReply,
  upsertLeadWithRoundRobin,
  dispatchWhatsAppMessage,
} from '../../../services/automation/src/index.js';

const PORT = Number(process.env.API_PORT || 4000);
const API_BASE_URL = process.env.API_BASE_URL || `http://localhost:${PORT}`;

// Auto-seed database on first boot (zero manual data entry)
const db = getDb();
const pkgCount = (db.prepare('SELECT COUNT(*) as cnt FROM packages').get() as { cnt: number }).cnt;
if (pkgCount < 12) {
  const seeded = runSeed();
  console.log(`[auto-seed] Populated ${seeded.packages} packages, ${seeded.agents} agents, ${seeded.leads} leads`);
}

const app = express();
app.use(cors());
app.use(
  express.json({
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
    },
  }),
);

// Helper to fetch a package row by id or slug
function getPackageByIdOrSlug(idOrSlug: string) {
  const row = db
    .prepare('SELECT * FROM packages WHERE id = ? OR slug = ?')
    .get(idOrSlug, idOrSlug) as Record<string, unknown> | undefined;
  return row ? mapPackageRow(row) : null;
}

// ---------- Health & Meta ----------
app.get('/api/health', (_req, res) => {
  const inventory = getInventoryAdapter();
  const rzp = getRazorpayConfig();
  res.json({
    ok: true,
    agency: process.env.AGENCY_NAME || 'DoonPeak Journeys',
    city: 'Dehradun, Uttarakhand',
    gstin: process.env.AGENCY_GSTIN || '05AABCD1234E1Z5',
    inventoryProvider: inventory.name,
    razorpayMode: rzp.mode,
    whatsappProvider: getWhatsAppProvider(),
    packagesCount: (db.prepare('SELECT COUNT(*) as c FROM packages').get() as { c: number }).c,
    leadsCount: (db.prepare('SELECT COUNT(*) as c FROM leads').get() as { c: number }).c,
    bookingsCount: (db.prepare('SELECT COUNT(*) as c FROM bookings').get() as { c: number }).c,
  });
});

// ---------- Packages & Brochures ----------
app.get('/api/packages', (req, res) => {
  const destination = typeof req.query.destination === 'string' ? req.query.destination.trim() : '';
  const featured = req.query.featured === 'true';
  const rows = db
    .prepare('SELECT * FROM packages ORDER BY featured DESC, starting_price_inr ASC')
    .all() as Array<Record<string, unknown>>;
  let packages = rows.map(mapPackageRow);
  if (destination && destination.toLowerCase() !== 'all') {
    packages = packages.filter(
      (p) =>
        p.destination.toLowerCase().includes(destination.toLowerCase()) ||
        p.title.toLowerCase().includes(destination.toLowerCase()) ||
        p.region.toLowerCase().includes(destination.toLowerCase()),
    );
  }
  if (featured) packages = packages.filter((p) => p.featured);
  res.json({ packages });
});

app.get('/api/packages/:slug', (req, res) => {
  const pkg = getPackageByIdOrSlug(req.params.slug);
  if (!pkg) return res.status(404).json({ error: 'Package not found' });
  const reviews = db
    .prepare('SELECT * FROM reviews WHERE package_id = ? ORDER BY created_at DESC')
    .all(pkg.id);
  return res.json({ package: pkg, reviews });
});

app.get('/api/packages/:slug/brochure.pdf', async (req, res) => {
  const pkg = getPackageByIdOrSlug(req.params.slug);
  if (!pkg) return res.status(404).json({ error: 'Package not found' });
  const { filePath, fileName } = await generatePackageBrochurePdf(pkg);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
  return fs.createReadStream(filePath).pipe(res);
});

app.get('/api/reviews', (_req, res) => {
  const reviews = db.prepare('SELECT * FROM reviews ORDER BY rating DESC, created_at DESC').all();
  res.json({ reviews });
});

// ---------- Early-Bird Deal Alerts Subscribe ----------
app.post('/api/subscribers', async (req, res) => {
  const parsed = CreateSubscriberSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid subscription details.' });
  }
  const { channel, contact, regionPreference, fullName, attribution } = parsed.data;
  const contactNormalized =
    channel === 'whatsapp' ? normalizeIndianPhone(contact) : contact.trim().toLowerCase();

  const existing = db
    .prepare('SELECT id FROM subscribers WHERE contact_normalized = ?')
    .get(contactNormalized) as { id: string } | undefined;

  if (existing) {
    db.prepare(`
      UPDATE subscribers SET
        region_preference = ?,
        full_name = COALESCE(NULLIF(?, ''), full_name),
        status = 'active',
        utm_source = COALESCE(?, utm_source),
        utm_campaign = COALESCE(?, utm_campaign),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      regionPreference,
      fullName || '',
      attribution?.utm_source ?? null,
      attribution?.utm_campaign ?? null,
      existing.id,
    );
    return res.json({
      ok: true,
      alreadySubscribed: true,
      subscriberId: existing.id,
      channel,
      contactNormalized,
      regionPreference,
    });
  }

  const subId = `sub_${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(`
    INSERT INTO subscribers (id, channel, contact_normalized, full_name, region_preference, utm_source, utm_campaign)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    subId,
    channel,
    contactNormalized,
    fullName || null,
    regionPreference,
    attribution?.utm_source ?? null,
    attribution?.utm_campaign ?? null,
  );

  if (channel === 'whatsapp') {
    await dispatchWhatsAppMessage({
      phoneNormalized: contactNormalized,
      templateName: 'deal_alerts_welcome',
      body: `Welcome to Early-Bird Deal Alerts from *DoonPeak Journeys*! You'll get priority drops for *${regionPreference}* (snowfall alerts, long-weekend suites & visa-free global fares). Reply STOP anytime.`,
      meta: { trigger: 'subscribe_welcome', regionPreference },
    });
  }

  return res.status(201).json({
    ok: true,
    alreadySubscribed: false,
    subscriberId: subId,
    channel,
    contactNormalized,
    regionPreference,
  });
});

// ---------- Dynamic Price Calculator ----------
app.post('/api/quote/calculate', (req, res) => {
  const { packageId, travelDate, adults, children, hotelTier, cabAddonId } = req.body || {};
  const pkg = getPackageByIdOrSlug(String(packageId || ''));
  if (!pkg) return res.status(404).json({ error: 'Package not found' });
  const tier: HotelTier = ['3-Star', '4-Star', 'Luxury'].includes(hotelTier) ? hotelTier : '4-Star';
  const breakdown = calculatePackageQuote({
    pkg,
    travelDate: String(travelDate || '2027-01-18'),
    adults: Number(adults || 2),
    children: Number(children || 0),
    hotelTier: tier,
    cabAddonId: cabAddonId || null,
  });
  return res.json({ breakdown });
});

// ---------- Inventory Adapter Search ----------
app.get('/api/inventory/flights', async (req, res) => {
  const adapter = getInventoryAdapter();
  const cabinRaw = String(req.query.cabin || 'Economy');
  const cabin = (['Economy', 'Premium Economy', 'Business'].includes(cabinRaw) ? cabinRaw : 'Economy') as
    | 'Economy'
    | 'Premium Economy'
    | 'Business';
  const adults = Number(req.query.adults || req.query.pax || 2);
  const children = Number(req.query.children || 0);
  const infants = Number(req.query.infants || 0);
  const offers = await adapter.searchFlights({
    from: String(req.query.from || 'DEL'),
    to: String(req.query.to || 'DED'),
    date: String(req.query.date || '2027-01-18'),
    returnDate: req.query.returnDate ? String(req.query.returnDate) : undefined,
    tripType: req.query.tripType === 'round-trip' ? 'round-trip' : 'one-way',
    cabin,
    adults,
    children,
    infants,
    pax: adults + children + infants,
  });
  res.json({ provider: adapter.name, offers });
});

app.get('/api/inventory/hotels', async (req, res) => {
  const adapter = getInventoryAdapter();
  const checkIn = String(req.query.checkIn || '2027-01-18');
  const checkOut = req.query.checkOut ? String(req.query.checkOut) : undefined;
  let nights = Number(req.query.nights || 0);
  if ((!nights || nights < 1) && checkOut) {
    const diffDays = Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000);
    nights = Number.isFinite(diffDays) && diffDays >= 1 ? diffDays : 2;
  }
  if (!nights || nights < 1) nights = 3;
  const rooms = Number(req.query.rooms || 1);
  const adults = Number(req.query.adults || req.query.guests || 2);
  const children = Number(req.query.children || 0);
  const offers = await adapter.searchHotels({
    city: String(req.query.city || 'Auli'),
    checkIn,
    checkOut,
    nights,
    rooms,
    adults,
    children,
    guests: adults + children,
    tier: req.query.tier ? String(req.query.tier) : 'All',
  });
  res.json({ provider: adapter.name, offers });
});

app.get('/api/inventory/cabs', async (req, res) => {
  const adapter = getInventoryAdapter();
  const offers = await adapter.searchCabs({
    from: String(req.query.from || 'Dehradun Airport (DED)'),
    to: String(req.query.to || 'Auli / Joshimath'),
    date: String(req.query.date || '2027-01-18'),
    returnDate: req.query.returnDate ? String(req.query.returnDate) : undefined,
    tripType: req.query.tripType === 'round-trip' ? 'round-trip' : 'one-way',
    pickupTime: String(req.query.pickupTime || '09:00'),
    pax: Number(req.query.pax || 2),
  });
  res.json({ provider: adapter.name, offers });
});

// ---------- Lead Capture + 0s WhatsApp Automation ----------
app.post('/api/leads', async (req, res) => {
  const parsed = CreateLeadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid lead payload', issues: parsed.error.issues });
  }
  if (!isValidIndianPhone(parsed.data.phone)) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number starting with 6–9.' });
  }

  const pkg = parsed.data.packageId ? getPackageByIdOrSlug(parsed.data.packageId) : null;
  const result = upsertLeadWithRoundRobin({
    ...parsed.data,
    packageId: pkg?.id ?? parsed.data.packageId ?? null,
    packageTitle: pkg?.title ?? parsed.data.packageTitle ?? 'Uttarakhand Winter Collection',
  });

  const brochureUrl = pkg
    ? `${API_BASE_URL}/api/packages/${pkg.slug}/brochure.pdf`
    : `${API_BASE_URL}/api/packages/auli-joshimath-signature-ski-escape/brochure.pdf`;

  const whatsapp = await sendInstantLeadReply({
    leadId: result.leadId,
    fullName: parsed.data.fullName,
    phoneNormalized: result.phoneNormalized,
    packageTitle: pkg?.title ?? parsed.data.packageTitle ?? 'Uttarakhand Winter Collection',
    startingPriceInr: pkg?.startingPriceInr ?? 12999,
    quotedTotalInr: parsed.data.quotedTotalInr ?? null,
    brochureUrl,
    agentName: result.assignedAgent.name,
  });

  db.prepare(`UPDATE leads SET stage = CASE WHEN stage = 'New Lead' THEN 'WhatsApp Itinerary Sent' ELSE stage END WHERE id = ?`).run(
    result.leadId,
  );

  return res.status(201).json({
    ok: true,
    leadId: result.leadId,
    isDuplicate: result.isDuplicate,
    phoneNormalized: result.phoneNormalized,
    intentTag: result.intentTag,
    assignedAgent: result.assignedAgent,
    slaDueAt: result.slaDueAt,
    whatsapp,
    brochureUrl,
  });
});

// ---------- External Lead Ads & WhatsApp Webhooks ----------
app.post('/api/webhooks/google-ads', async (req, res) => {
  const b = req.body || {};
  const rawPhone = String(b.phone_number || b.phone || '');
  if (!isValidIndianPhone(rawPhone)) {
    return res.status(400).json({ error: 'Please provide a valid 10-digit Indian mobile number starting with 6–9.' });
  }
  const fullName = String(b.full_name || b.name || 'Google Ads Traveler');
  const pkgId = b.package_id || 'pkg-auli-signature';
  const pkg = getPackageByIdOrSlug(String(pkgId));
  const packageTitle = pkg?.title || b.campaign_name || 'Auli & Joshimath Signature Ski Escape';

  const result = upsertLeadWithRoundRobin({
    fullName,
    phone: rawPhone,
    email: b.email || '',
    sourceChannel: 'google_ads',
    intentTag: 'Hot',
    packageId: pkg?.id ?? String(pkgId),
    packageTitle,
    adults: Number(b.adults || 2),
    children: Number(b.children || 0),
    hotelTier: '4-Star',
    attribution: {
      utm_source: 'google',
      utm_medium: 'cpc',
      utm_campaign: b.campaign_name || 'google_lead_form',
      gclid: b.gclid || `gads_${Date.now()}`,
    },
  });

  let whatsapp = undefined;
  if (b.send_whatsapp !== false) {
    try {
      const brochureUrl = pkg
        ? `${API_BASE_URL}/api/packages/${pkg.slug}/brochure.pdf`
        : `${API_BASE_URL}/api/packages/auli-joshimath-signature-ski-escape/brochure.pdf`;
      whatsapp = await sendInstantLeadReply({
        leadId: result.leadId,
        fullName,
        phoneNormalized: result.phoneNormalized,
        packageTitle,
        startingPriceInr: pkg?.startingPriceInr ?? 12999,
        quotedTotalInr: null,
        brochureUrl,
        agentName: result.assignedAgent.name,
      });
    } catch {
      // Do not fail ad webhook receipt if async WhatsApp notification fails
    }
  }

  return res.json({ ok: true, webhook: 'google_ads', ...result, whatsapp });
});

app.post('/api/webhooks/meta-ads', async (req, res) => {
  const b = req.body || {};
  const rawPhone = String(b.phone_number || b.phone || '');
  if (!isValidIndianPhone(rawPhone)) {
    return res.status(400).json({ error: 'Please provide a valid 10-digit Indian mobile number starting with 6–9.' });
  }
  const fullName = String(b.full_name || b.name || 'Meta Ads Traveler');
  const pkgId = b.package_id || 'pkg-chopta-tungnath-snow';
  const pkg = getPackageByIdOrSlug(String(pkgId));
  const packageTitle = pkg?.title || b.ad_name || 'Chopta-Tungnath & Chandrashila Snow Expedition';

  const result = upsertLeadWithRoundRobin({
    fullName,
    phone: rawPhone,
    email: b.email || '',
    sourceChannel: 'meta_ads',
    intentTag: 'Hot',
    packageId: pkg?.id ?? String(pkgId),
    packageTitle,
    adults: Number(b.adults || 2),
    children: Number(b.children || 0),
    hotelTier: '4-Star',
    attribution: {
      utm_source: 'meta',
      utm_medium: 'paid_social',
      utm_campaign: b.campaign_name || 'meta_lead_form',
      fbclid: b.fbclid || `fb_${Date.now()}`,
    },
  });

  let whatsapp = undefined;
  if (b.send_whatsapp !== false) {
    try {
      const brochureUrl = pkg
        ? `${API_BASE_URL}/api/packages/${pkg.slug}/brochure.pdf`
        : `${API_BASE_URL}/api/packages/chopta-tungnath-chandrashila-snow-expedition/brochure.pdf`;
      whatsapp = await sendInstantLeadReply({
        leadId: result.leadId,
        fullName,
        phoneNormalized: result.phoneNormalized,
        packageTitle,
        startingPriceInr: pkg?.startingPriceInr ?? 12999,
        quotedTotalInr: null,
        brochureUrl,
        agentName: result.assignedAgent.name,
      });
    } catch {
      // Do not fail ad webhook receipt if async WhatsApp notification fails
    }
  }

  return res.json({ ok: true, webhook: 'meta_ads', ...result, whatsapp });
});

app.get('/api/webhooks/whatsapp', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && token === (process.env.WHATSAPP_VERIFY_TOKEN || 'doonpeak_wa_verify_2026')) {
    return res.status(200).send(challenge);
  }
  return res.status(403).json({ error: 'Invalid verification token' });
});

app.post('/api/webhooks/whatsapp', (req, res) => {
  const b = req.body || {};
  const phone = String(b.from || b.phone || b.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.from || '');
  const text = String(b.text?.body || b.message || b.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.text?.body || 'Inbound message');
  if (!phone) return res.status(400).json({ error: 'Missing sender phone' });
  const logged = logInboundWhatsAppWebhook({
    phoneNormalized: normalizeIndianPhone(phone),
    body: text,
    provider: b.provider || getWhatsAppProvider(),
    rawPayload: b,
  });
  return res.json({ ok: true, ...logged });
});

// ---------- Checkout, Razorpay Order & Verification ----------
app.post('/api/checkout/order', async (req, res) => {
  const parsed = CreateOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid booking payload' });
  }
  if (!isValidIndianPhone(parsed.data.travelerPhone)) {
    return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number.' });
  }

  const d = parsed.data;
  const phoneNormalized = normalizeIndianPhone(d.travelerPhone);

  let baseAmountInr = d.customAmountInr || 18999;
  let cabAmountInr = 0;
  let cabLabel: string | null = null;
  let seasonalSurchargeInr = 0;
  let subtotalInr = baseAmountInr;
  let gstRatePct = 5;
  let gstAmountInr = Math.round((subtotalInr * 5) / 100);
  let totalAmountInr = subtotalInr + gstAmountInr;
  let tokenAmountInr = Math.max(5000, Math.round((totalAmountInr * 0.25) / 100) * 100);
  let itemTitle = d.itemTitle;
  let pkgId: string | null = null;

  if (d.itemType === 'package' && d.packageId) {
    const pkg = getPackageByIdOrSlug(d.packageId);
    if (!pkg) return res.status(404).json({ error: 'Selected package not found' });
    const q = calculatePackageQuote({
      pkg,
      travelDate: d.travelDate,
      adults: d.adults,
      children: d.children,
      hotelTier: d.hotelTier,
      cabAddonId: d.cabAddonId || null,
    });
    pkgId = pkg.id;
    itemTitle = pkg.title;
    baseAmountInr = q.baseAmountInr;
    cabAmountInr = q.cabAmountInr;
    cabLabel = q.cabLabel;
    seasonalSurchargeInr = q.seasonalSurchargeInr;
    subtotalInr = q.subtotalInr;
    gstRatePct = q.gstRatePct;
    gstAmountInr = q.gstAmountInr;
    totalAmountInr = q.totalAmountInr;
    tokenAmountInr = q.tokenAmountInr;
  } else if (d.customAmountInr) {
    const simple = calculateSimpleGstBreakdown(d.customAmountInr, d.itemType === 'cab' ? 5 : 12);
    subtotalInr = simple.subtotalInr;
    gstRatePct = simple.gstRatePct;
    gstAmountInr = simple.gstAmountInr;
    totalAmountInr = simple.totalAmountInr;
    tokenAmountInr = simple.tokenAmountInr;
  }

  // Upsert lead into CRM automatically on checkout initiation
  const leadRes = upsertLeadWithRoundRobin({
    fullName: d.travelerName,
    phone: phoneNormalized,
    email: d.travelerEmail,
    sourceChannel: 'checkout',
    intentTag: 'Hot',
    packageId: pkgId,
    packageTitle: itemTitle,
    travelDate: d.travelDate,
    adults: d.adults,
    children: d.children,
    hotelTier: d.hotelTier,
    cabAddon: cabLabel,
    quotedTotalInr: totalAmountInr,
    attribution: d.attribution,
  });

  const bookingId = `bkg_${crypto.randomBytes(6).toString('hex')}`;
  const bookingRef = `DP${new Date().getFullYear().toString().slice(-2)}${crypto.randomInt(100000, 999999)}`;
  const payableAmountInr = d.paymentOption === 'token' ? tokenAmountInr : totalAmountInr;

  let rzpOrder;
  try {
    rzpOrder = await createRazorpayOrder({
      bookingRef,
      amountInr: payableAmountInr,
      notes: { bookingId, bookingRef, leadId: leadRes.leadId },
    });
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to reach Razorpay payment gateway.',
    });
  }

  db.prepare(`
    INSERT INTO bookings (
      id, booking_ref, lead_id, package_id, item_type, item_title,
      traveler_name, traveler_phone, traveler_email, travel_date,
      adults, children, hotel_tier, cab_addon,
      base_amount_inr, cab_amount_inr, seasonal_surcharge_inr, subtotal_inr,
      gst_rate_pct, gst_amount_inr, total_amount_inr, token_amount_inr,
      payment_option, payment_status, booking_status, razorpay_order_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'pending_payment', ?)
  `).run(
    bookingId,
    bookingRef,
    leadRes.leadId,
    pkgId,
    d.itemType,
    itemTitle,
    d.travelerName,
    phoneNormalized,
    d.travelerEmail,
    d.travelDate,
    d.adults,
    d.children,
    d.hotelTier,
    cabLabel,
    baseAmountInr,
    cabAmountInr,
    seasonalSurchargeInr,
    subtotalInr,
    gstRatePct,
    gstAmountInr,
    totalAmountInr,
    tokenAmountInr,
    d.paymentOption,
    rzpOrder.orderId,
  );

  // Provide a test-mode payment helper signature ONLY in sandbox mode so end-to-end automated QA works cleanly
  const testPaymentId = `pay_test_${crypto.randomBytes(5).toString('hex')}`;
  const testModeHelper =
    rzpOrder.mode === 'test'
      ? {
          paymentId: testPaymentId,
          signature: computeRazorpaySignature(rzpOrder.orderId, testPaymentId),
        }
      : undefined;

  return res.status(201).json({
    ok: true,
    bookingId,
    bookingRef,
    leadId: leadRes.leadId,
    payableAmountInr,
    totalAmountInr,
    tokenAmountInr,
    gstAmountInr,
    razorpay: rzpOrder,
    testModeHelper,
  });
});

async function finalizeVerifiedBooking(
  booking: Record<string, unknown>,
  params: { razorpayPaymentId: string; razorpaySignature: string; actor: string },
) {
  const bookingId = String(booking.id);
  const bookingRef = String(booking.booking_ref);
  const paidAmountInr =
    String(booking.payment_option) === 'token' ? Number(booking.token_amount_inr) : Number(booking.total_amount_inr);
  const newStage = String(booking.payment_option) === 'token' ? 'Token Paid' : 'Confirmed';
  const existingVoucherUrl = `${API_BASE_URL}/api/bookings/${bookingRef}/voucher.pdf`;

  if (String(booking.payment_status) === 'paid') {
    return {
      ok: true,
      alreadyPaid: true,
      bookingRef,
      bookingStatus: String(booking.booking_status || 'confirmed'),
      stage: newStage,
      paidAmountInr,
      voucherUrl: existingVoucherUrl,
    };
  }

  const { fileName } = await generateBookingVoucherPdf({
    bookingRef,
    itemTitle: String(booking.item_title),
    travelerName: String(booking.traveler_name),
    travelerPhone: String(booking.traveler_phone),
    travelerEmail: String(booking.traveler_email),
    travelDate: String(booking.travel_date),
    adults: Number(booking.adults),
    children: Number(booking.children),
    hotelTier: String(booking.hotel_tier),
    cabAddon: booking.cab_addon ? String(booking.cab_addon) : null,
    baseAmountInr: Number(booking.base_amount_inr),
    cabAmountInr: Number(booking.cab_amount_inr),
    seasonalSurchargeInr: Number(booking.seasonal_surcharge_inr),
    subtotalInr: Number(booking.subtotal_inr),
    gstRatePct: Number(booking.gst_rate_pct),
    gstAmountInr: Number(booking.gst_amount_inr),
    totalAmountInr: Number(booking.total_amount_inr),
    tokenAmountInr: Number(booking.token_amount_inr),
    paidAmountInr,
    paymentOption: String(booking.payment_option),
    razorpayPaymentId: params.razorpayPaymentId,
    issuedAt: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
  });

  db.prepare(`
    UPDATE bookings SET
      payment_status = 'paid',
      booking_status = 'confirmed',
      razorpay_payment_id = ?,
      razorpay_signature = ?,
      voucher_pdf_path = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(params.razorpayPaymentId, params.razorpaySignature, fileName, bookingId);

  if (booking.lead_id) {
    const leadId = String(booking.lead_id);
    db.prepare(`UPDATE leads SET stage = ?, updated_at = datetime('now') WHERE id = ?`).run(newStage, leadId);
    cancelDripsForStage(leadId, newStage);
    db.prepare(`INSERT INTO lead_activities (id, lead_id, actor, event_type, note) VALUES (?, ?, ?, ?, ?)`).run(
      `act_${crypto.randomBytes(5).toString('hex')}`,
      leadId,
      params.actor,
      'payment_verified',
      `Verified payment ${params.razorpayPaymentId}. Stage moved to ${newStage}. Voucher ${fileName} generated.`,
    );
  }

  schedulePreTripDrip(bookingId, booking.lead_id ? String(booking.lead_id) : null, String(booking.travel_date));

  const whatsapp = await sendBookingConfirmationWhatsApp({
    leadId: booking.lead_id ? String(booking.lead_id) : null,
    bookingId,
    bookingRef,
    travelerName: String(booking.traveler_name),
    phoneNormalized: String(booking.traveler_phone),
    itemTitle: String(booking.item_title),
    travelDate: String(booking.travel_date),
    paidAmountInr,
    voucherUrl: existingVoucherUrl,
  });

  return {
    ok: true,
    alreadyPaid: false,
    bookingRef,
    bookingStatus: 'confirmed',
    stage: newStage,
    paidAmountInr,
    voucherUrl: existingVoucherUrl,
    whatsapp,
  };
}

app.post('/api/checkout/verify', async (req, res) => {
  const parsed = VerifyPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid payment verification payload' });
  }
  const { bookingId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = parsed.data;
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as Record<string, unknown> | undefined;
  if (!booking) return res.status(404).json({ error: 'Booking not found' });

  if (razorpayOrderId !== String(booking.razorpay_order_id)) {
    return res.status(400).json({ error: 'Razorpay order ID does not match booking record.' });
  }

  if (String(booking.payment_status) === 'paid') {
    const out = await finalizeVerifiedBooking(booking, {
      razorpayPaymentId: String(booking.razorpay_payment_id || razorpayPaymentId),
      razorpaySignature: String(booking.razorpay_signature || razorpaySignature),
      actor: 'Checkout Verify',
    });
    return res.json(out);
  }

  const valid = verifyRazorpayPaymentSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature);
  if (!valid) {
    return res.status(400).json({ error: 'Razorpay HMAC-SHA256 signature verification failed.' });
  }

  const out = await finalizeVerifiedBooking(booking, {
    razorpayPaymentId,
    razorpaySignature,
    actor: 'Checkout Verify',
  });
  return res.json(out);
});

app.post('/api/webhooks/razorpay', async (req, res) => {
  const sig = String(req.headers['x-razorpay-signature'] || '');
  const rawBody = (req as express.Request & { rawBody?: string }).rawBody || JSON.stringify(req.body);
  if (!sig || !verifyRazorpayWebhookSignature(rawBody, sig)) {
    return res.status(401).json({ error: 'Invalid webhook signature' });
  }
  const event = String(req.body?.event || 'payment.captured');
  if (event === 'payment.captured') {
    const entity = req.body?.payload?.payment?.entity;
    const orderId = entity?.order_id ? String(entity.order_id) : '';
    const paymentId = entity?.id ? String(entity.id) : '';
    if (orderId && paymentId) {
      const booking = db
        .prepare('SELECT * FROM bookings WHERE razorpay_order_id = ?')
        .get(orderId) as Record<string, unknown> | undefined;
      if (booking) {
        const finalized = await finalizeVerifiedBooking(booking, {
          razorpayPaymentId: paymentId,
          razorpaySignature: sig,
          actor: 'Razorpay Webhook',
        });
        return res.json({ ...finalized, verified: true, event });
      }
    }
  }
  return res.json({ ok: true, verified: true, event });
});

app.get('/api/bookings/:ref/voucher.pdf', (req, res) => {
  const booking = db
    .prepare('SELECT voucher_pdf_path FROM bookings WHERE booking_ref = ?')
    .get(req.params.ref) as { voucher_pdf_path: string | null } | undefined;
  if (!booking?.voucher_pdf_path) return res.status(404).json({ error: 'Voucher not generated yet' });
  const filePath = getGeneratedPdfPath(booking.voucher_pdf_path);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Voucher PDF file missing' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${booking.voucher_pdf_path}"`);
  return fs.createReadStream(filePath).pipe(res);
});

// ---------- CRM Operations & Kanban APIs ----------
app.get('/api/crm/overview', (_req, res) => {
  const agents = db
    .prepare(`
      SELECT a.*,
        (SELECT COUNT(*) FROM leads l WHERE l.assigned_agent_id = a.id AND l.stage NOT IN ('Confirmed','Lost')) as active_leads,
        (SELECT COUNT(*) FROM leads l WHERE l.assigned_agent_id = a.id AND l.stage = 'Confirmed') as confirmed_leads
      FROM agents a
      ORDER BY a.id ASC
    `)
    .all();

  const stageCounts = db
    .prepare(`SELECT stage, COUNT(*) as count, COALESCE(SUM(quoted_total_inr), 0) as value_inr FROM leads GROUP BY stage`)
    .all();

  const recentBookings = db.prepare(`SELECT * FROM bookings ORDER BY created_at DESC LIMIT 8`).all();
  const dripJobs = db
    .prepare(`
      SELECT d.*, l.full_name, l.package_title, l.phone_normalized
      FROM drip_jobs d
      LEFT JOIN leads l ON d.lead_id = l.id
      ORDER BY d.created_at DESC
      LIMIT 15
    `)
    .all();
  const whatsappLogs = db
    .prepare(`SELECT * FROM whatsapp_messages ORDER BY created_at DESC LIMIT 25`)
    .all();

  const utmStats = db
    .prepare(`
      SELECT COALESCE(utm_source, source_channel) as source,
             COALESCE(utm_campaign, 'direct') as campaign,
             COUNT(*) as leads,
             COALESCE(SUM(quoted_total_inr), 0) as pipeline_inr
      FROM leads
      GROUP BY source, campaign
      ORDER BY leads DESC
      LIMIT 8
    `)
    .all();

  const counts = {
    totalWhatsappMessages: (db.prepare(`SELECT COUNT(*) as c FROM whatsapp_messages`).get() as { c: number }).c,
    totalBookings: (db.prepare(`SELECT COUNT(*) as c FROM bookings`).get() as { c: number }).c,
    totalDrips: (db.prepare(`SELECT COUNT(*) as c FROM drip_jobs`).get() as { c: number }).c,
    totalSubscribers: (db.prepare(`SELECT COUNT(*) as c FROM subscribers`).get() as { c: number }).c,
  };

  res.json({ agents, stageCounts, recentBookings, dripJobs, whatsappLogs, utmStats, counts });
});

app.get('/api/crm/subscribers', (_req, res) => {
  const subscribers = db
    .prepare(`SELECT * FROM subscribers ORDER BY updated_at DESC, created_at DESC LIMIT 200`)
    .all();
  res.json({ subscribers });
});

app.get('/api/crm/leads', (_req, res) => {
  const leads = db
    .prepare(`
      SELECT l.*, a.name as agent_name, a.phone as agent_phone
      FROM leads l
      LEFT JOIN agents a ON l.assigned_agent_id = a.id
      ORDER BY l.updated_at DESC, l.created_at DESC
    `)
    .all();
  res.json({ leads });
});

app.get('/api/crm/leads/:id', (req, res) => {
  const lead = db
    .prepare(`SELECT l.*, a.name as agent_name, a.phone as agent_phone FROM leads l LEFT JOIN agents a ON l.assigned_agent_id = a.id WHERE l.id = ?`)
    .get(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Lead not found' });
  const activities = db
    .prepare('SELECT * FROM lead_activities WHERE lead_id = ? ORDER BY created_at DESC')
    .all(req.params.id);
  const messages = db
    .prepare('SELECT * FROM whatsapp_messages WHERE lead_id = ? ORDER BY created_at ASC')
    .all(req.params.id);
  const drips = db
    .prepare('SELECT * FROM drip_jobs WHERE lead_id = ? ORDER BY scheduled_for ASC')
    .all(req.params.id);
  return res.json({ lead, activities, messages, drips });
});

app.patch('/api/crm/leads/:id/stage', (req, res) => {
  const parsed = UpdateLeadStageSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid stage transition' });
  }
  const lead = db.prepare('SELECT id, stage FROM leads WHERE id = ?').get(req.params.id) as { id: string; stage: string } | undefined;
  if (!lead) return res.status(404).json({ error: 'Lead not found' });

  db.prepare(`
    UPDATE leads SET
      stage = ?,
      loss_reason = CASE WHEN ? = 'Lost' THEN ? ELSE NULL END,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(parsed.data.stage, parsed.data.stage, parsed.data.lossReason || null, lead.id);

  cancelDripsForStage(lead.id, parsed.data.stage);

  db.prepare(`INSERT INTO lead_activities (id, lead_id, actor, event_type, note) VALUES (?, ?, ?, ?, ?)`).run(
    `act_${crypto.randomBytes(5).toString('hex')}`,
    lead.id,
    parsed.data.actor,
    'stage_change',
    `Moved from "${lead.stage}" → "${parsed.data.stage}"${parsed.data.lossReason ? ` (Reason: ${parsed.data.lossReason})` : ''}`,
  );

  return res.json({ ok: true, id: lead.id, stage: parsed.data.stage });
});

app.post('/api/crm/leads/:id/ack-sla', (req, res) => {
  const lead = db.prepare('SELECT id FROM leads WHERE id = ?').get(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Lead not found' });
  db.prepare(`UPDATE leads SET sla_acknowledged_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`).run(req.params.id);
  db.prepare(`INSERT INTO lead_activities (id, lead_id, actor, event_type, note) VALUES (?, ?, ?, ?, ?)`).run(
    `act_${crypto.randomBytes(5).toString('hex')}`,
    req.params.id,
    String(req.body?.actor || 'Dehradun Agent'),
    'sla_acknowledged',
    'Callback SLA acknowledged — traveler contacted.',
  );
  return res.json({ ok: true });
});

app.post('/api/crm/leads/:id/whatsapp', async (req, res) => {
  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!lead) return res.status(404).json({ error: 'Lead not found' });
  const text = String(req.body?.message || '').trim();
  if (!text) return res.status(400).json({ error: 'Message text is required' });
  const sent = await dispatchWhatsAppMessage({
    leadId: String(lead.id),
    phoneNormalized: String(lead.phone_normalized),
    templateName: 'agent_manual_reply',
    body: text,
  });
  return res.json({ ok: true, message: sent });
});

app.post('/api/crm/drips/:id/run', async (req, res) => {
  const out = await runDripJobNow(req.params.id);
  if (out.notFound) return res.status(404).json(out);
  return res.json(out);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 DoonPeak API Gateway running on http://localhost:${PORT}`);
});
