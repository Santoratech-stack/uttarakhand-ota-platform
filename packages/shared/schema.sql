-- ============================================================================
-- DoonPeak Journeys OTA — Production PostgreSQL Schema (DDL)
-- Mirrors the local SQLite schema in packages/shared/src/db.ts
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS agents (
  id                TEXT PRIMARY KEY,
  name              TEXT NOT NULL,
  email             TEXT NOT NULL UNIQUE,
  phone             TEXT NOT NULL,
  shift_label       TEXT NOT NULL DEFAULT '09:00–19:00 IST',
  languages         TEXT NOT NULL DEFAULT 'English, Hindi, Garhwali',
  active            BOOLEAN NOT NULL DEFAULT TRUE,
  last_assigned_at  TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS packages (
  id                TEXT PRIMARY KEY,
  slug              TEXT NOT NULL UNIQUE,
  title             TEXT NOT NULL,
  subtitle          TEXT NOT NULL,
  region            TEXT NOT NULL,
  destination       TEXT NOT NULL,
  duration_nights   INTEGER NOT NULL,
  duration_days     INTEGER NOT NULL,
  difficulty        TEXT NOT NULL DEFAULT 'Easy',
  best_months       TEXT NOT NULL,
  snow_probability  INTEGER NOT NULL DEFAULT 85,
  altitude_ft       INTEGER NOT NULL DEFAULT 7500,
  starting_price_inr INTEGER NOT NULL,
  mrp_price_inr     INTEGER NOT NULL,
  featured          BOOLEAN NOT NULL DEFAULT FALSE,
  hero_image        TEXT NOT NULL,
  gallery_json      JSONB NOT NULL DEFAULT '[]'::jsonb,
  highlights_json   JSONB NOT NULL DEFAULT '[]'::jsonb,
  itinerary_json    JSONB NOT NULL,
  pricing_tiers_json JSONB NOT NULL,
  inclusions_json   JSONB NOT NULL,
  exclusions_json   JSONB NOT NULL,
  cab_addons_json   JSONB NOT NULL,
  seasonal_rules_json JSONB NOT NULL,
  rating            NUMERIC(2,1) NOT NULL DEFAULT 4.8,
  review_count      INTEGER NOT NULL DEFAULT 0,
  seo_title         TEXT NOT NULL,
  seo_description   TEXT NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS leads (
  id                TEXT PRIMARY KEY,
  full_name         TEXT NOT NULL,
  phone_raw         TEXT NOT NULL,
  phone_normalized  TEXT NOT NULL UNIQUE,
  email             TEXT,
  source_channel    TEXT NOT NULL DEFAULT 'website',
  intent_tag        TEXT NOT NULL DEFAULT 'Warm',
  stage             TEXT NOT NULL DEFAULT 'New Lead',
  loss_reason       TEXT,
  package_id        TEXT REFERENCES packages(id),
  package_title     TEXT,
  travel_date       TEXT,
  adults            INTEGER NOT NULL DEFAULT 2,
  children          INTEGER NOT NULL DEFAULT 0,
  hotel_tier        TEXT NOT NULL DEFAULT '4-Star',
  cab_addon         TEXT,
  quoted_total_inr  INTEGER,
  notes             TEXT,
  utm_source        TEXT,
  utm_medium        TEXT,
  utm_campaign      TEXT,
  utm_term          TEXT,
  utm_content       TEXT,
  gclid             TEXT,
  fbclid            TEXT,
  landing_url       TEXT,
  assigned_agent_id TEXT REFERENCES agents(id),
  sla_due_at        TIMESTAMPTZ,
  sla_acknowledged_at TIMESTAMPTZ,
  duplicate_hits    INTEGER NOT NULL DEFAULT 0,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_leads_stage ON leads(stage);
CREATE INDEX IF NOT EXISTS idx_leads_agent ON leads(assigned_agent_id);
CREATE INDEX IF NOT EXISTS idx_leads_utm_campaign ON leads(utm_campaign);

CREATE TABLE IF NOT EXISTS bookings (
  id                  TEXT PRIMARY KEY,
  booking_ref         TEXT NOT NULL UNIQUE,
  lead_id             TEXT REFERENCES leads(id),
  package_id          TEXT REFERENCES packages(id),
  item_type           TEXT NOT NULL DEFAULT 'package',
  item_title          TEXT NOT NULL,
  traveler_name       TEXT NOT NULL,
  traveler_phone      TEXT NOT NULL,
  traveler_email      TEXT NOT NULL,
  travel_date         TEXT NOT NULL,
  adults              INTEGER NOT NULL DEFAULT 2,
  children            INTEGER NOT NULL DEFAULT 0,
  hotel_tier          TEXT NOT NULL DEFAULT '4-Star',
  cab_addon           TEXT,
  base_amount_inr     INTEGER NOT NULL,
  cab_amount_inr      INTEGER NOT NULL DEFAULT 0,
  seasonal_surcharge_inr INTEGER NOT NULL DEFAULT 0,
  subtotal_inr        INTEGER NOT NULL,
  gst_rate_pct        NUMERIC(4,2) NOT NULL DEFAULT 5.00,
  gst_amount_inr      INTEGER NOT NULL,
  total_amount_inr    INTEGER NOT NULL,
  token_amount_inr    INTEGER NOT NULL,
  payment_option      TEXT NOT NULL DEFAULT 'full',
  payment_status      TEXT NOT NULL DEFAULT 'pending',
  booking_status      TEXT NOT NULL DEFAULT 'pending_payment',
  razorpay_order_id   TEXT,
  razorpay_payment_id TEXT,
  razorpay_signature  TEXT,
  voucher_pdf_path    TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS whatsapp_messages (
  id                TEXT PRIMARY KEY,
  lead_id           TEXT REFERENCES leads(id),
  booking_id        TEXT REFERENCES bookings(id),
  phone_normalized  TEXT NOT NULL,
  direction         TEXT NOT NULL,
  provider          TEXT NOT NULL,
  template_name     TEXT,
  body              TEXT NOT NULL,
  media_url         TEXT,
  status            TEXT NOT NULL DEFAULT 'sent',
  external_id       TEXT,
  payload_json      JSONB,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS drip_jobs (
  id                TEXT PRIMARY KEY,
  lead_id           TEXT REFERENCES leads(id),
  booking_id        TEXT REFERENCES bookings(id),
  drip_type         TEXT NOT NULL,
  scheduled_for     TIMESTAMPTZ NOT NULL,
  status            TEXT NOT NULL DEFAULT 'scheduled',
  executed_at       TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lead_activities (
  id                TEXT PRIMARY KEY,
  lead_id           TEXT NOT NULL REFERENCES leads(id),
  actor             TEXT NOT NULL,
  event_type        TEXT NOT NULL,
  note              TEXT NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reviews (
  id                TEXT PRIMARY KEY,
  package_id        TEXT REFERENCES packages(id),
  traveler_name     TEXT NOT NULL,
  city              TEXT NOT NULL,
  rating            NUMERIC(2,1) NOT NULL,
  title             TEXT NOT NULL,
  comment           TEXT NOT NULL,
  travel_month      TEXT NOT NULL,
  verified          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
