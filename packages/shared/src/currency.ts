import type { CabAddon, HotelTier, SeasonalRule, TourPackage } from './schemas.js';

export const TOUR_GST_RATE = 5; // 5% GST on tour operator services under SAC 9985 (without ITC)
export const HOTEL_SERVICE_GST_RATE = 18; // 18% GST on standalone luxury stays / agency fees

export function formatINR(amount: number, showDecimals = false): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(Math.round(showDecimals ? amount * 100 : amount) / (showDecimals ? 100 : 1));
}

export interface PriceBreakdown {
  adultRateInr: number;
  childRateInr: number;
  adults: number;
  children: number;
  baseAmountInr: number;
  cabAmountInr: number;
  cabLabel: string | null;
  seasonalRuleApplied: string | null;
  seasonalSurchargePct: number;
  seasonalSurchargeInr: number;
  subtotalInr: number;
  gstRatePct: number;
  cgstInr: number;
  sgstInr: number;
  gstAmountInr: number;
  totalAmountInr: number;
  tokenAmountInr: number;
  perAdultEffectiveInr: number;
}

function matchSeasonalRule(travelDate: string, rules: SeasonalRule[]): SeasonalRule | null {
  if (!travelDate || !/^\d{4}-\d{2}-\d{2}$/.test(travelDate)) return null;
  const mmdd = travelDate.slice(5); // MM-DD
  for (const rule of rules) {
    if (rule.startMmDd <= rule.endMmDd) {
      if (mmdd >= rule.startMmDd && mmdd <= rule.endMmDd) return rule;
    } else {
      // Wraps year-end (e.g., 12-20 to 01-05)
      if (mmdd >= rule.startMmDd || mmdd <= rule.endMmDd) return rule;
    }
  }
  return null;
}

export function calculatePackageQuote(params: {
  pkg: Pick<TourPackage, 'pricingTiers' | 'cabAddons' | 'seasonalRules'>;
  travelDate: string;
  adults: number;
  children: number;
  hotelTier: HotelTier;
  cabAddonId?: string | null;
}): PriceBreakdown {
  const adults = Math.max(1, params.adults);
  const children = Math.max(0, params.children);
  const tier = params.pkg.pricingTiers[params.hotelTier];

  const baseAmountInr = adults * tier.adultPriceInr + children * tier.childPriceInr;

  const cab: CabAddon | undefined = params.cabAddonId
    ? params.pkg.cabAddons.find((c) => c.id === params.cabAddonId)
    : undefined;
  const cabAmountInr = cab ? cab.priceInr : 0;

  const rule = matchSeasonalRule(params.travelDate, params.pkg.seasonalRules);
  const seasonalSurchargePct = rule ? rule.surchargePct : 0;
  const seasonalSurchargeInr = Math.round(((baseAmountInr + cabAmountInr) * seasonalSurchargePct) / 100);

  const subtotalInr = baseAmountInr + cabAmountInr + seasonalSurchargeInr;
  const gstAmountInr = Math.round((subtotalInr * TOUR_GST_RATE) / 100);
  const cgstInr = Math.floor(gstAmountInr / 2);
  const sgstInr = gstAmountInr - cgstInr;
  const totalAmountInr = subtotalInr + gstAmountInr;
  const tokenAmountInr = Math.max(5000, Math.round((totalAmountInr * 0.25) / 100) * 100);

  return {
    adultRateInr: tier.adultPriceInr,
    childRateInr: tier.childPriceInr,
    adults,
    children,
    baseAmountInr,
    cabAmountInr,
    cabLabel: cab ? `${cab.label} (${cab.vehicle})` : null,
    seasonalRuleApplied: rule ? rule.label : null,
    seasonalSurchargePct,
    seasonalSurchargeInr,
    subtotalInr,
    gstRatePct: TOUR_GST_RATE,
    cgstInr,
    sgstInr,
    gstAmountInr,
    totalAmountInr,
    tokenAmountInr,
    perAdultEffectiveInr: Math.round(totalAmountInr / adults),
  };
}

export function calculateSimpleGstBreakdown(baseAmountInr: number, gstRatePct = HOTEL_SERVICE_GST_RATE) {
  const gstAmountInr = Math.round((baseAmountInr * gstRatePct) / 100);
  const cgstInr = Math.floor(gstAmountInr / 2);
  const sgstInr = gstAmountInr - cgstInr;
  const totalAmountInr = baseAmountInr + gstAmountInr;
  const tokenAmountInr = Math.max(3000, Math.round((totalAmountInr * 0.3) / 100) * 100);
  return {
    baseAmountInr,
    subtotalInr: baseAmountInr,
    gstRatePct,
    cgstInr,
    sgstInr,
    gstAmountInr,
    totalAmountInr,
    tokenAmountInr,
  };
}
