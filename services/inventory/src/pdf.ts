import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { getRootDir } from '../../../packages/shared/src/db.js';
import type { TourPackage } from '../../../packages/shared/src/schemas.js';

const GENERATED_DIR = path.join(getRootDir(), 'data', 'generated');

function ensureDir() {
  fs.mkdirSync(GENERATED_DIR, { recursive: true });
}

function formatPdfInr(amount: number): string {
  return `INR ${Math.round(amount).toLocaleString('en-IN')}`;
}

export interface VoucherData {
  bookingRef: string;
  itemTitle: string;
  travelerName: string;
  travelerPhone: string;
  travelerEmail: string;
  travelDate: string;
  adults: number;
  children: number;
  hotelTier: string;
  cabAddon?: string | null;
  baseAmountInr: number;
  cabAmountInr: number;
  seasonalSurchargeInr: number;
  subtotalInr: number;
  gstRatePct: number;
  gstAmountInr: number;
  totalAmountInr: number;
  tokenAmountInr: number;
  paidAmountInr: number;
  paymentOption: string;
  razorpayPaymentId: string;
  issuedAt: string;
}

export async function generateBookingVoucherPdf(data: VoucherData): Promise<{ filePath: string; fileName: string }> {
  ensureDir();
  const fileName = `voucher-${data.bookingRef}.pdf`;
  const filePath = path.join(GENERATED_DIR, fileName);

  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    // Header band
    doc.rect(0, 0, doc.page.width, 118).fill('#0b0d10');
    doc.fillColor('#c9a45c').fontSize(22).font('Helvetica-Bold').text('DOONPEAK JOURNEYS', 48, 36);
    doc.fillColor('#d8d4cc').fontSize(9).font('Helvetica').text('BOUTIQUE LUXURY HIMALAYAN TRAVEL  ·  DEHRADUN, UTTARAKHAND', 48, 66);
    doc.fillColor('#9aa0a6').fontSize(8.5).text('42 Rajpur Road, Jakhan, Dehradun 248001  |  GSTIN: 05AABCD1234E1Z5  |  +91 135 274 8900', 48, 82);

    // Title
    doc.fillColor('#11151a').fontSize(17).font('Helvetica-Bold').text('CONFIRMED BOOKING VOUCHER & TAX INVOICE', 48, 144);
    doc.fillColor('#6b7280').fontSize(9.5).font('Helvetica').text(`Booking Ref: ${data.bookingRef}   ·   Issued: ${data.issuedAt}   ·   Payment ID: ${data.razorpayPaymentId}`, 48, 168);

    // Divider
    doc.moveTo(48, 188).lineTo(547, 188).strokeColor('#c9a45c').lineWidth(1.2).stroke();

    // Guest & Trip Details Grid
    let y = 206;
    doc.fillColor('#11151a').fontSize(11).font('Helvetica-Bold').text('Trip & Traveler Summary', 48, y);
    y = doc.y + 10;

    const pairs: Array<[string, string]> = [
      ['Primary Traveler', `${data.travelerName} (${data.travelerPhone})`],
      ['Email Address', data.travelerEmail],
      ['Experience / Package', data.itemTitle],
      ['Travel Date', data.travelDate],
      ['Guests', `${data.adults} Adult(s), ${data.children} Child(ren)`],
      ['Accommodation Tier', data.hotelTier],
      ['Cab Transfer Add-on', data.cabAddon || 'Self-arranged / Not selected'],
    ];

    for (const [label, value] of pairs) {
      doc.fillColor('#6b7280').fontSize(9.5).font('Helvetica-Bold').text(label, 48, y, { width: 170 });
      const labelEndY = doc.y;
      doc.fillColor('#11151a').fontSize(9.5).font('Helvetica').text(value, 224, y, { width: 320 });
      y = Math.max(labelEndY, doc.y) + 6;
    }

    // GST Invoice Table
    y += 18;
    doc.fillColor('#11151a').fontSize(11).font('Helvetica-Bold').text('INR Tax Breakdown (SAC 9985 — Tour Operator Services)', 48, y);
    y = doc.y + 8;

    doc.rect(48, y, 499, 24).fill('#f3efe6');
    doc.fillColor('#11151a').fontSize(9).font('Helvetica-Bold').text('Description', 60, y + 7).text('Amount (INR)', 430, y + 7, { width: 105, align: 'right' });
    y += 28;

    const cgst = Math.floor(data.gstAmountInr / 2);
    const sgst = data.gstAmountInr - cgst;
    const rows: Array<[string, number]> = [
      ['Base Package / Experience Tariff', data.baseAmountInr],
      ['Private Cab Transfer Add-on', data.cabAmountInr],
      ['Seasonal Peak Snow Adjustment', data.seasonalSurchargeInr],
      [`CGST (${(data.gstRatePct / 2).toFixed(1)}%)`, cgst],
      [`SGST (${(data.gstRatePct / 2).toFixed(1)}%)`, sgst],
    ];

    for (const [label, amt] of rows) {
      if (amt === 0 && label.includes('Seasonal')) continue;
      doc.fillColor('#374151').fontSize(9.5).font('Helvetica').text(label, 60, y).text(formatPdfInr(amt), 430, y, { width: 105, align: 'right' });
      y += 19;
    }

    doc.moveTo(48, y + 4).lineTo(547, y + 4).strokeColor('#d1d5db').lineWidth(0.8).stroke();
    y += 12;
    doc.fillColor('#11151a').fontSize(11).font('Helvetica-Bold').text('Grand Total (Incl. GST)', 60, y).text(formatPdfInr(data.totalAmountInr), 410, y, { width: 125, align: 'right' });
    y += 22;
    doc.fillColor('#0f766e').fontSize(10).font('Helvetica-Bold').text(`Amount Paid (${data.paymentOption === 'token' ? '25% Token' : 'Full Settlement'})`, 60, y).text(formatPdfInr(data.paidAmountInr), 410, y, { width: 125, align: 'right' });
    y += 20;
    const balance = Math.max(0, data.totalAmountInr - data.paidAmountInr);
    if (balance > 0) {
      doc.fillColor('#92400e').fontSize(9.5).font('Helvetica').text('Balance Due (48 hrs prior to departure)', 60, y).text(formatPdfInr(balance), 410, y, { width: 125, align: 'right' });
      y += 20;
    }

    // Concierge Footer Box
    y += 28;
    if (y > 670) {
      doc.addPage();
      y = 48;
    }
    doc.rect(48, y, 499, 68).fill('#0b0d10');
    doc.fillColor('#c9a45c').fontSize(9.5).font('Helvetica-Bold').text('24x7 DEHRADUN MOUNTAIN CONCIERGE & DISPATCH', 64, y + 14);
    doc.fillColor('#e5e7eb').fontSize(8.8).font('Helvetica').text('Your chauffeur details, hotel check-in slip, and live snow-road advisory are dispatched automatically on WhatsApp 48 hours prior to travel. For urgent assistance, call +91 135 274 8900 or reply to our official WhatsApp concierge.', 64, y + 32, { width: 465 });

    doc.fillColor('#9ca3af').fontSize(8).text('This is a computer-generated GST tax invoice & confirmed travel voucher issued by DoonPeak Journeys Pvt. Ltd.', 48, 765, { align: 'center', width: 499 });

    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });

  return { filePath, fileName };
}

export async function generatePackageBrochurePdf(pkg: TourPackage): Promise<{ filePath: string; fileName: string }> {
  ensureDir();
  const fileName = `brochure-${pkg.slug}.pdf`;
  const filePath = path.join(GENERATED_DIR, fileName);

  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    const subtitleText = `${pkg.durationNights}N / ${pkg.durationDays}D  ·  Snow Probability ${pkg.snowProbability}%  ·  Max Altitude ${pkg.altitudeFt.toLocaleString('en-IN')} ft  ·  From ${formatPdfInr(pkg.startingPriceInr)}/adult`;
    doc.font('Helvetica-Bold').fontSize(20);
    const titleHeight = doc.heightOfString(pkg.title, { width: 499 });
    doc.font('Helvetica').fontSize(10);
    const subtitleHeight = doc.heightOfString(subtitleText, { width: 499 });
    const titleY = 54;
    const subtitleY = titleY + titleHeight + 8;
    const headerHeight = Math.max(130, subtitleY + subtitleHeight + 24);

    doc.rect(0, 0, doc.page.width, headerHeight).fill('#0b0d10');
    doc.fillColor('#c9a45c').fontSize(10).font('Helvetica-Bold').text(`DOONPEAK JOURNEYS  ·  ${pkg.region.toUpperCase()}`, 48, 34, { width: 499 });
    doc.fillColor('#ffffff').fontSize(20).font('Helvetica-Bold').text(pkg.title, 48, titleY, { width: 499 });
    doc.fillColor('#cbd5e1').fontSize(10).font('Helvetica').text(subtitleText, 48, subtitleY, { width: 499 });

    doc.y = headerHeight + 24;
    doc.fillColor('#11151a').fontSize(12).font('Helvetica-Bold').text('Day-by-Day Curated Itinerary', 48, doc.y, { width: 499 });
    doc.y += 10;

    for (const day of pkg.itinerary) {
      const heading = `DAY ${day.day}: ${day.title}`;
      const meta = `${day.location}  ·  ${day.meals}  ·  Stay: ${day.stay}${day.driveDistance ? `  ·  ${day.driveDistance}` : ''}`;

      doc.font('Helvetica-Bold').fontSize(10);
      const headingH = doc.heightOfString(heading, { width: 499 });
      doc.font('Helvetica').fontSize(8.5);
      const metaH = doc.heightOfString(meta, { width: 499 });
      doc.font('Helvetica').fontSize(9.2);
      const summaryH = doc.heightOfString(day.summary, { width: 499 });
      const blockHeight = headingH + 3 + metaH + 4 + summaryH + 12;

      if (doc.y + blockHeight > 740) {
        doc.addPage();
        doc.y = 48;
      }

      doc.fillColor('#7c6125').fontSize(10).font('Helvetica-Bold').text(heading, 48, doc.y, { width: 499 });
      doc.y += 3;
      doc.fillColor('#6b7280').fontSize(8.5).font('Helvetica').text(meta, 48, doc.y, { width: 499 });
      doc.y += 4;
      doc.fillColor('#1f2937').fontSize(9.2).font('Helvetica').text(day.summary, 48, doc.y, { width: 499 });
      doc.y += 12;
    }

    doc.y += 8;
    const tiers = Object.entries(pkg.pricingTiers);
    const pricingHeight = 26 + tiers.length * 20;
    if (doc.y + pricingHeight > 740) {
      doc.addPage();
      doc.y = 48;
    }
    doc.fillColor('#11151a').fontSize(12).font('Helvetica-Bold').text('INR Pricing Tiers (Per Adult, +5% GST)', 48, doc.y, { width: 499 });
    doc.y += 8;
    for (const [tier, detail] of tiers) {
      const rowY = doc.y;
      doc.fillColor('#11151a').fontSize(9.5).font('Helvetica-Bold').text(`${tier} — ${detail.hotelLabel}`, 48, rowY, { width: 360 });
      const labelBottom = doc.y;
      doc.fillColor('#0f766e').fontSize(9.5).font('Helvetica-Bold').text(`${formatPdfInr(detail.adultPriceInr)} / adult`, 415, rowY, { width: 132, align: 'right' });
      doc.y = Math.max(labelBottom, doc.y) + 6;
    }

    doc.fillColor('#6b7280').fontSize(8.5).text('DoonPeak Journeys · 42 Rajpur Road, Dehradun · WhatsApp Concierge: +91 98370 44210 · https://doonpeak.in', 48, 765, { align: 'center', width: 499 });
    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });

  return { filePath, fileName };
}

export function getGeneratedPdfPath(fileName: string): string {
  const safe = path.basename(fileName);
  return path.join(GENERATED_DIR, safe);
}
