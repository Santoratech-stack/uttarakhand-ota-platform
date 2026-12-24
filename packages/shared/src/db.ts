import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type { TourPackage } from './schemas.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '../../..');
const DEFAULT_DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(ROOT_DIR, process.env.DATABASE_PATH)
  : path.join(ROOT_DIR, 'data', 'doonpeak.sqlite');

let dbInstance: DatabaseSync | null = null;

export function getDbPath(): string {
  return DEFAULT_DB_PATH;
}

export function getRootDir(): string {
  return ROOT_DIR;
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  fs.mkdirSync(path.dirname(DEFAULT_DB_PATH), { recursive: true });
  dbInstance = new DatabaseSync(DEFAULT_DB_PATH);
  dbInstance.exec('PRAGMA journal_mode = WAL;');
  dbInstance.exec('PRAGMA foreign_keys = ON;');
  initSchema(dbInstance);
  return dbInstance;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS agents (
      id                TEXT PRIMARY KEY,
      name              TEXT NOT NULL,
      email             TEXT NOT NULL UNIQUE,
      phone             TEXT NOT NULL,
      shift_label       TEXT NOT NULL DEFAULT '09:00–19:00 IST',
      languages         TEXT NOT NULL DEFAULT 'English, Hindi, Garhwali',
      active            INTEGER NOT NULL DEFAULT 1,
      last_assigned_at  TEXT,
      created_at        TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS packages (
      id                  TEXT PRIMARY KEY,
      slug                TEXT NOT NULL UNIQUE,
      title               TEXT NOT NULL,
      subtitle            TEXT NOT NULL,
      region              TEXT NOT NULL,
      destination         TEXT NOT NULL,
      duration_nights     INTEGER NOT NULL,
      duration_days       INTEGER NOT NULL,
      difficulty          TEXT NOT NULL DEFAULT 'Easy',
      best_months         TEXT NOT NULL,
      snow_probability    INTEGER NOT NULL DEFAULT 85,
      altitude_ft         INTEGER NOT NULL DEFAULT 7500,
      starting_price_inr  INTEGER NOT NULL,
      mrp_price_inr       INTEGER NOT NULL,
      featured            INTEGER NOT NULL DEFAULT 0,
      hero_image          TEXT NOT NULL,
      gallery_json        TEXT NOT NULL DEFAULT '[]',
      highlights_json     TEXT NOT NULL DEFAULT '[]',
      itinerary_json      TEXT NOT NULL,
      pricing_tiers_json  TEXT NOT NULL,
      inclusions_json     TEXT NOT NULL,
      exclusions_json     TEXT NOT NULL,
      cab_addons_json     TEXT NOT NULL,
      seasonal_rules_json TEXT NOT NULL,
      rating              REAL NOT NULL DEFAULT 4.8,
      review_count        INTEGER NOT NULL DEFAULT 0,
      seo_title           TEXT NOT NULL,
      seo_description     TEXT NOT NULL,
      created_at          TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS leads (
      id                  TEXT PRIMARY KEY,
      full_name           TEXT NOT NULL,
      phone_raw           TEXT NOT NULL,
      phone_normalized    TEXT NOT NULL UNIQUE,
      email               TEXT,
      source_channel      TEXT NOT NULL DEFAULT 'website',
      intent_tag          TEXT NOT NULL DEFAULT 'Warm',
      stage               TEXT NOT NULL DEFAULT 'New Lead',
      loss_reason         TEXT,
      package_id          TEXT,
      package_title       TEXT,
      travel_date         TEXT,
      adults              INTEGER NOT NULL DEFAULT 2,
      children            INTEGER NOT NULL DEFAULT 0,
      hotel_tier          TEXT NOT NULL DEFAULT '4-Star',
      cab_addon           TEXT,
      quoted_total_inr    INTEGER,
      notes               TEXT,
      utm_source          TEXT,
      utm_medium          TEXT,
      utm_campaign        TEXT,
      utm_term            TEXT,
      utm_content         TEXT,
      gclid               TEXT,
      fbclid              TEXT,
      landing_url         TEXT,
      assigned_agent_id   TEXT,
      sla_due_at          TEXT,
      sla_acknowledged_at TEXT,
      duplicate_hits      INTEGER NOT NULL DEFAULT 0,
      created_at          TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (assigned_agent_id) REFERENCES agents(id)
    );

    CREATE INDEX IF NOT EXISTS idx_leads_stage ON leads(stage);
    CREATE INDEX IF NOT EXISTS idx_leads_agent ON leads(assigned_agent_id);

    CREATE TABLE IF NOT EXISTS bookings (
      id                     TEXT PRIMARY KEY,
      booking_ref            TEXT NOT NULL UNIQUE,
      lead_id                TEXT,
      package_id             TEXT,
      item_type              TEXT NOT NULL DEFAULT 'package',
      item_title             TEXT NOT NULL,
      traveler_name          TEXT NOT NULL,
      traveler_phone         TEXT NOT NULL,
      traveler_email         TEXT NOT NULL,
      travel_date            TEXT NOT NULL,
      adults                 INTEGER NOT NULL DEFAULT 2,
      children               INTEGER NOT NULL DEFAULT 0,
      hotel_tier             TEXT NOT NULL DEFAULT '4-Star',
      cab_addon              TEXT,
      base_amount_inr        INTEGER NOT NULL,
      cab_amount_inr         INTEGER NOT NULL DEFAULT 0,
      seasonal_surcharge_inr INTEGER NOT NULL DEFAULT 0,
      subtotal_inr           INTEGER NOT NULL,
      gst_rate_pct           REAL NOT NULL DEFAULT 5.0,
      gst_amount_inr         INTEGER NOT NULL,
      total_amount_inr       INTEGER NOT NULL,
      token_amount_inr       INTEGER NOT NULL,
      payment_option         TEXT NOT NULL DEFAULT 'full',
      payment_status         TEXT NOT NULL DEFAULT 'pending',
      booking_status         TEXT NOT NULL DEFAULT 'pending_payment',
      razorpay_order_id      TEXT,
      razorpay_payment_id    TEXT,
      razorpay_signature     TEXT,
      voucher_pdf_path       TEXT,
      created_at             TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at             TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS whatsapp_messages (
      id               TEXT PRIMARY KEY,
      lead_id          TEXT,
      booking_id       TEXT,
      phone_normalized TEXT NOT NULL,
      direction        TEXT NOT NULL,
      provider         TEXT NOT NULL,
      template_name    TEXT,
      body             TEXT NOT NULL,
      media_url        TEXT,
      status           TEXT NOT NULL DEFAULT 'sent',
      external_id      TEXT,
      payload_json     TEXT,
      created_at       TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS drip_jobs (
      id            TEXT PRIMARY KEY,
      lead_id       TEXT,
      booking_id    TEXT,
      drip_type     TEXT NOT NULL,
      scheduled_for TEXT NOT NULL,
      status        TEXT NOT NULL DEFAULT 'scheduled',
      executed_at   TEXT,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS lead_activities (
      id         TEXT PRIMARY KEY,
      lead_id    TEXT NOT NULL,
      actor      TEXT NOT NULL,
      event_type TEXT NOT NULL,
      note       TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id            TEXT PRIMARY KEY,
      package_id    TEXT,
      traveler_name TEXT NOT NULL,
      city          TEXT NOT NULL,
      rating        REAL NOT NULL,
      title         TEXT NOT NULL,
      comment       TEXT NOT NULL,
      travel_month  TEXT NOT NULL,
      verified      INTEGER NOT NULL DEFAULT 1,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subscribers (
      id                 TEXT PRIMARY KEY,
      channel            TEXT NOT NULL,
      contact_normalized TEXT NOT NULL UNIQUE,
      full_name          TEXT,
      region_preference  TEXT NOT NULL DEFAULT 'All Deals',
      status             TEXT NOT NULL DEFAULT 'active',
      utm_source         TEXT,
      utm_campaign       TEXT,
      created_at         TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

export function mapPackageRow(row: Record<string, unknown>): TourPackage {
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    subtitle: String(row.subtitle),
    region: String(row.region),
    destination: String(row.destination),
    durationNights: Number(row.duration_nights),
    durationDays: Number(row.duration_days),
    difficulty: String(row.difficulty),
    bestMonths: String(row.best_months),
    snowProbability: Number(row.snow_probability),
    altitudeFt: Number(row.altitude_ft),
    startingPriceInr: Number(row.starting_price_inr),
    mrpPriceInr: Number(row.mrp_price_inr),
    featured: Boolean(row.featured),
    heroImage: String(row.hero_image),
    gallery: JSON.parse(String(row.gallery_json || '[]')),
    highlights: JSON.parse(String(row.highlights_json || '[]')),
    itinerary: JSON.parse(String(row.itinerary_json || '[]')),
    pricingTiers: JSON.parse(String(row.pricing_tiers_json)),
    inclusions: JSON.parse(String(row.inclusions_json || '[]')),
    exclusions: JSON.parse(String(row.exclusions_json || '[]')),
    cabAddons: JSON.parse(String(row.cab_addons_json || '[]')),
    seasonalRules: JSON.parse(String(row.seasonal_rules_json || '[]')),
    rating: Number(row.rating),
    reviewCount: Number(row.review_count),
    seoTitle: String(row.seo_title),
    seoDescription: String(row.seo_description),
  };
}
