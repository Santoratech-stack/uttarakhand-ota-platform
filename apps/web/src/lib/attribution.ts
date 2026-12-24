export interface AttributionParams {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  gclid?: string;
  fbclid?: string;
  landing_url?: string;
}

const STORAGE_KEY = 'doonpeak_attribution_v1';

export function captureAttributionFromUrl(): AttributionParams {
  const params = new URLSearchParams(window.location.search);
  const incoming: AttributionParams = {};
  const keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid'] as const;
  let foundAny = false;
  for (const k of keys) {
    const val = params.get(k);
    if (val) {
      incoming[k] = val;
      foundAny = true;
    }
  }
  if (foundAny) {
    incoming.landing_url = window.location.href;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(incoming));
    return incoming;
  }
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    return stored ? (JSON.parse(stored) as AttributionParams) : {};
  } catch {
    return {};
  }
}

export function getStoredAttribution(): AttributionParams {
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    if (stored) return JSON.parse(stored) as AttributionParams;
  } catch {
    // ignore
  }
  return captureAttributionFromUrl();
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}
