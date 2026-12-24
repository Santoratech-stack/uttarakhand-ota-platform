# Uttarakhand Luxury OTA & Automated Lead-to-Sales Platform

Complete monorepo for a Dehradun-based Indian Online Travel Agency (OTA) featuring a luxury storefront, 12 seeded Uttarakhand winter & snowfall packages, dedicated Flight/Hotel/Cab/Package search & booking forms, Razorpay checkout with GST PDF vouchers, an internal Travel CRM, and WhatsApp Cloud API automation.

> **Note:** `DoonPeak Journeys` and `doonpeak.in` are temporary placeholders until final brand name & domain are confirmed.

## Monorepo Structure

```text
├── apps/
│   ├── web/              # Luxury OTA Storefront (Vite + React, port 5173)
│   ├── crm/              # Internal Sales & Operations CRM (Vite + React, port 5174)
│   └── api/              # Unified Express API Gateway (port 4000)
├── packages/
│   └── shared/           # Zod schemas, INR/GST engine, SQLite DB, PostgreSQL DDL, auto-seeder
├── services/
│   ├── inventory/        # Adapter Pattern (Sandbox / TBO / Trawex / Amadeus / Duffel), Razorpay HMAC, PDFKit
│   └── automation/       # WhatsApp Cloud API (Meta / Interakt / AiSensy / Wati), +91 dedup, round-robin, drips
└── partner-demo/
    └── index.html        # Single-file standalone interactive demo (zero backend required)
```

## Quick Local Start

```bash
cp .env.example .env
npm install
npm run seed          # Seeds 12 Uttarakhand winter packages, 4 agents, reviews & sample leads
npm run start:api     # Starts API gateway on :4000
npm run dev:web       # Starts storefront on :5173
npm run dev:crm       # Starts CRM dashboard on :5174
```

## Instant Partner Preview Link

To deploy an instant shareable HTTPS demo link (without exposing the unauthenticated sandbox CRM API):

- **Netlify:** Connect this repo and set **Publish directory** to `partner-demo` (instant zero-config HTTPS link).
- **Vercel:** Import this repo, set **Root Directory** to `partner-demo`, Framework Preset = `Other`.
- **Full Stack:**
  - Deploy `apps/api` to **Render** or **Railway** (`npm run start:api`, configure `.env` + PostgreSQL via `packages/shared/schema.sql`).
  - Deploy `apps/web` to **Vercel** (`npm run build:web`, output `apps/web/dist`, env `VITE_CRM_URL`).
  - Deploy `apps/crm` to **Vercel** (`npm run build:crm`, output `apps/crm/dist`, env `VITE_STOREFRONT_URL`).

## Security Before Public Launch

- Enable authentication/RBAC on `/api/crm/*` and restrict CORS origins (`QA-005`).
- Set `RAZORPAY_MODE=live` with live KYC keys and wire `checkout.js` modal handler (`QA-003`).
- Convert `apps/web/public/images/*.jpg` to compressed WebP for faster mobile LCP (`QA-020`).
