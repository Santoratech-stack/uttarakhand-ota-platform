import { z } from 'zod';

export const HotelTierSchema = z.enum(['3-Star', '4-Star', 'Luxury']);
export type HotelTier = z.infer<typeof HotelTierSchema>;

export const LeadStageSchema = z.enum([
  'New Lead',
  'WhatsApp Itinerary Sent',
  'Follow-up Scheduled',
  'Custom Quote',
  'Token Paid',
  'Confirmed',
  'Lost',
]);
export type LeadStage = z.infer<typeof LeadStageSchema>;

export const IntentTagSchema = z.enum(['Hot', 'Warm', 'Flight/Hotel Quote']);
export type IntentTag = z.infer<typeof IntentTagSchema>;

export const ItineraryDaySchema = z.object({
  day: z.number().int().positive(),
  title: z.string(),
  location: z.string(),
  elevationFt: z.number().int().optional(),
  meals: z.string(),
  driveDistance: z.string().optional(),
  summary: z.string(),
  stay: z.string(),
});
export type ItineraryDay = z.infer<typeof ItineraryDaySchema>;

export const PricingTierDetailSchema = z.object({
  hotelLabel: z.string(),
  adultPriceInr: z.number().int().positive(),
  childPriceInr: z.number().int().nonnegative(),
  singleSupplementInr: z.number().int().nonnegative(),
  roomCategory: z.string(),
});
export type PricingTierDetail = z.infer<typeof PricingTierDetailSchema>;

export const CabAddonSchema = z.object({
  id: z.string(),
  label: z.string(),
  route: z.string(),
  vehicle: z.string(),
  capacity: z.string(),
  priceInr: z.number().int().nonnegative(),
});
export type CabAddon = z.infer<typeof CabAddonSchema>;

export const SeasonalRuleSchema = z.object({
  label: z.string(),
  startMmDd: z.string(),
  endMmDd: z.string(),
  surchargePct: z.number().min(0).max(50),
  minPax: z.number().int().default(1),
});
export type SeasonalRule = z.infer<typeof SeasonalRuleSchema>;

export const TourPackageSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  subtitle: z.string(),
  region: z.string(),
  destination: z.string(),
  durationNights: z.number().int().positive(),
  durationDays: z.number().int().positive(),
  difficulty: z.string(),
  bestMonths: z.string(),
  snowProbability: z.number().int().min(0).max(100),
  altitudeFt: z.number().int().positive(),
  startingPriceInr: z.number().int().positive(),
  mrpPriceInr: z.number().int().positive(),
  featured: z.boolean(),
  heroImage: z.string(),
  gallery: z.array(z.string()),
  highlights: z.array(z.string()),
  itinerary: z.array(ItineraryDaySchema),
  pricingTiers: z.object({
    '3-Star': PricingTierDetailSchema,
    '4-Star': PricingTierDetailSchema,
    Luxury: PricingTierDetailSchema,
  }),
  inclusions: z.array(z.string()),
  exclusions: z.array(z.string()),
  cabAddons: z.array(CabAddonSchema),
  seasonalRules: z.array(SeasonalRuleSchema),
  rating: z.number().min(1).max(5),
  reviewCount: z.number().int().nonnegative(),
  seoTitle: z.string(),
  seoDescription: z.string(),
});
export type TourPackage = z.infer<typeof TourPackageSchema>;

export const AttributionSchema = z.object({
  utm_source: z.string().optional().nullable(),
  utm_medium: z.string().optional().nullable(),
  utm_campaign: z.string().optional().nullable(),
  utm_term: z.string().optional().nullable(),
  utm_content: z.string().optional().nullable(),
  gclid: z.string().optional().nullable(),
  fbclid: z.string().optional().nullable(),
  landing_url: z.string().optional().nullable(),
});
export type Attribution = z.infer<typeof AttributionSchema>;

export const CreateLeadSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name').max(100),
  phone: z.string().trim().min(10, 'Enter a valid 10-digit Indian mobile number').max(18),
  email: z.string().trim().email('Enter a valid email address').optional().or(z.literal('')),
  sourceChannel: z
    .enum(['website', 'quote_calculator', 'callback_widget', 'google_ads', 'meta_ads', 'whatsapp', 'checkout'])
    .default('website'),
  intentTag: IntentTagSchema.optional(),
  packageId: z.string().optional().nullable(),
  packageTitle: z.string().optional().nullable(),
  travelDate: z.string().optional().nullable(),
  adults: z.number().int().min(1).max(24).default(2),
  children: z.number().int().min(0).max(16).default(0),
  hotelTier: HotelTierSchema.default('4-Star'),
  cabAddon: z.string().optional().nullable(),
  quotedTotalInr: z.number().int().nonnegative().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
  attribution: AttributionSchema.optional(),
});
export type CreateLeadInput = z.infer<typeof CreateLeadSchema>;

export const UpdateLeadStageSchema = z.object({
  stage: LeadStageSchema,
  lossReason: z.string().trim().max(300).optional().nullable(),
  note: z.string().trim().max(500).optional().nullable(),
  actor: z.string().trim().default('CRM Agent'),
}).superRefine((val, ctx) => {
  if (val.stage === 'Lost' && (!val.lossReason || val.lossReason.trim().length < 3)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['lossReason'],
      message: 'A mandatory loss reason is required when marking a lead as Lost.',
    });
  }
});

export const CreateOrderSchema = z.object({
  packageId: z.string().optional().nullable(),
  itemType: z.enum(['package', 'flight', 'hotel', 'cab']).default('package'),
  itemTitle: z.string().min(2),
  travelerName: z.string().trim().min(2).max(100),
  travelerPhone: z.string().trim().min(10).max(18),
  travelerEmail: z.string().trim().email(),
  travelDate: z.string().min(8),
  adults: z.number().int().min(1).max(24).default(2),
  children: z.number().int().min(0).max(16).default(0),
  hotelTier: HotelTierSchema.default('4-Star'),
  cabAddonId: z.string().optional().nullable(),
  customAmountInr: z.number().int().positive().optional(),
  paymentOption: z.enum(['token', 'full']).default('full'),
  attribution: AttributionSchema.optional(),
});
export type CreateOrderInput = z.infer<typeof CreateOrderSchema>;

export const VerifyPaymentSchema = z.object({
  bookingId: z.string(),
  razorpayOrderId: z.string(),
  razorpayPaymentId: z.string(),
  razorpaySignature: z.string(),
});

export const CreateSubscriberSchema = z
  .object({
    channel: z.enum(['whatsapp', 'email']),
    contact: z.string().trim().min(5, 'Enter a valid WhatsApp number or email address').max(120),
    regionPreference: z
      .enum(['All Deals', 'Uttarakhand Snow', 'Domestic India', 'Southeast Asia', 'Middle East'])
      .default('All Deals'),
    fullName: z.string().trim().max(100).optional().or(z.literal('')),
    attribution: AttributionSchema.optional(),
  })
  .superRefine((val, ctx) => {
    if (val.channel === 'email' && !z.string().email().safeParse(val.contact).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['contact'],
        message: 'Please enter a valid email address.',
      });
    }
    if (val.channel === 'whatsapp' && !isValidIndianPhone(val.contact)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['contact'],
        message: 'Please enter a valid 10-digit Indian WhatsApp number starting with 6–9.',
      });
    }
  });
export type CreateSubscriberInput = z.infer<typeof CreateSubscriberSchema>;

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return digits ? `+${digits}` : '';
}

export function isValidIndianPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  const validLength =
    digits.length === 10 ||
    (digits.length === 11 && digits.startsWith('0')) ||
    (digits.length === 12 && digits.startsWith('91'));
  if (!validLength) return false;
  const normalized = normalizeIndianPhone(raw);
  return /^\+91[6-9]\d{9}$/.test(normalized);
}
