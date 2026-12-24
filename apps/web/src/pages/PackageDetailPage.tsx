import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Download,
  Lock,
  MapPin,
  MessageCircle,
  Mountain,
  ShieldCheck,
  Snowflake,
  Star,
  X,
} from 'lucide-react';
import type { HotelTier, TourPackage } from '../../../../packages/shared/src/schemas';
import { formatINR, getStoredAttribution } from '../lib/attribution';

interface PriceBreakdown {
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

interface Review {
  id: string;
  traveler_name: string;
  city: string;
  rating: number;
  title: string;
  comment: string;
  travel_month: string;
}

const DEFAULT_META_DESCRIPTION =
  'Boutique luxury Uttarakhand winter & snowfall tours curated from Dehradun. Instant INR quotes with transparent GST, heated alpine chalets, private snow-chain cabs, and 24x7 concierge.';

function formatCompactCabOption(label: string, priceInr: number): string {
  const short = label
    .replace('Dehradun Airport / Station Pickup & Drop', 'DDN Airport / Station')
    .replace('Dehradun / Rishikesh Innova Crysta', 'DDN / Rishikesh Crysta')
    .replace('Delhi NCR Door-to-Door Transfer', 'Delhi NCR Transfer')
    .replace('Delhi Group Maharaja Tempo Traveller', 'Delhi Tempo Traveller');
  return `+${formatINR(priceInr)} · ${short}`;
}

export function PackageDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [pkg, setPkg] = useState<TourPackage | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);

  // Interactive Calculator State
  const [travelDate, setTravelDate] = useState('2027-01-18');
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [hotelTier, setHotelTier] = useState<HotelTier>('4-Star');
  const [cabAddonId, setCabAddonId] = useState('ddn-innova');
  const [breakdown, setBreakdown] = useState<PriceBreakdown | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [quoteNonce, setQuoteNonce] = useState(0);
  const minDate = new Date().toISOString().slice(0, 10);

  // WhatsApp Quote Modal
  const [showWaModal, setShowWaModal] = useState(false);
  const [waName, setWaName] = useState('');
  const [waPhone, setWaPhone] = useState('');
  const [waEmail, setWaEmail] = useState('');
  const [waBusy, setWaBusy] = useState(false);
  const [waDone, setWaDone] = useState<{ agentName: string; brochureUrl: string; messageBody: string; isDuplicate: boolean } | null>(null);
  const [waErr, setWaErr] = useState('');

  // Razorpay Checkout Modal
  const [showBookModal, setShowBookModal] = useState(false);
  const [bkName, setBkName] = useState('');
  const [bkPhone, setBkPhone] = useState('');
  const [bkEmail, setBkEmail] = useState('');
  const [paymentOption, setPaymentOption] = useState<'token' | 'full'>('token');
  const [bkBusy, setBkBusy] = useState(false);
  const [bkErr, setBkErr] = useState('');
  const [orderInfo, setOrderInfo] = useState<{
    bookingId: string;
    bookingRef: string;
    payableAmountInr: number;
    razorpay: { orderId: string; keyId: string; mode: string };
    testModeHelper?: { paymentId: string; signature: string };
  } | null>(null);
  const [confirmed, setConfirmed] = useState<{ bookingRef: string; voucherUrl: string; paidAmountInr: number; stage: string } | null>(null);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    fetch(`/api/packages/${slug}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Not found'))))
      .then((data) => {
        const p = data.package as TourPackage;
        setPkg(p);
        setReviews(Array.isArray(data.reviews) ? (data.reviews as Review[]) : []);
        document.title = p.seoTitle;
        const meta = document.querySelector('meta[name="description"]');
        if (meta) meta.setAttribute('content', p.seoDescription);
      })
      .catch(() => {
        setPkg(null);
        setReviews([]);
      })
      .finally(() => setLoading(false));

    return () => {
      const meta = document.querySelector('meta[name="description"]');
      if (meta) meta.setAttribute('content', DEFAULT_META_DESCRIPTION);
    };
  }, [slug]);

  const adultsOnly = pkg ? pkg.pricingTiers[hotelTier].childPriceInr === 0 : false;

  useEffect(() => {
    if (adultsOnly && children !== 0) {
      setChildren(0);
    }
  }, [adultsOnly, children]);

  // Close open modals with Escape key
  useEffect(() => {
    if (!showWaModal && !showBookModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowWaModal(false);
        setShowBookModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showWaModal, showBookModal]);

  // Inject TouristTrip JSON-LD schema markup for SEO
  useEffect(() => {
    if (!pkg) return;
    const ldId = 'doonpeak-jsonld';
    let script = document.getElementById(ldId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = ldId;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'TouristTrip',
      name: pkg.title,
      description: pkg.seoDescription,
      touristType: 'Luxury Winter & Snowfall Travelers',
      offers: {
        '@type': 'Offer',
        priceCurrency: 'INR',
        price: pkg.startingPriceInr,
        availability: 'https://schema.org/InStock',
      },
      provider: {
        '@type': 'TravelAgency',
        name: 'DoonPeak Journeys',
        address: '42 Rajpur Road, Dehradun, Uttarakhand 248001, IN',
      },
    });
    return () => {
      script?.remove();
    };
  }, [pkg]);

  // Recalculate exact INR & GST quote whenever inputs change
  useEffect(() => {
    if (!pkg) return;
    const effectiveChildren = pkg.pricingTiers[hotelTier].childPriceInr === 0 ? 0 : children;
    const controller = new AbortController();
    setQuoteLoading(true);
    setQuoteError('');
    setBreakdown(null);
    fetch('/api/quote/calculate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        packageId: pkg.id,
        travelDate,
        adults,
        children: effectiveChildren,
        hotelTier,
        cabAddonId: cabAddonId || null,
      }),
    })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.breakdown) {
          throw new Error(d.error || 'Could not calculate live quote.');
        }
        return d.breakdown as PriceBreakdown;
      })
      .then((next) => {
        setBreakdown(next);
        setQuoteError('');
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setBreakdown(null);
        setQuoteError(err instanceof Error ? err.message : 'Unable to refresh quote right now.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setQuoteLoading(false);
      });
    return () => controller.abort();
  }, [pkg, travelDate, adults, children, hotelTier, cabAddonId, quoteNonce]);

  async function submitWhatsAppQuote(e: React.FormEvent) {
    e.preventDefault();
    if (!pkg) return;
    setWaErr('');
    setWaBusy(true);
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: waName,
          phone: waPhone,
          email: waEmail,
          sourceChannel: 'quote_calculator',
          intentTag: 'Hot',
          packageId: pkg.id,
          packageTitle: pkg.title,
          travelDate,
          adults,
          children,
          hotelTier,
          cabAddon: breakdown?.cabLabel ?? null,
          quotedTotalInr: breakdown?.totalAmountInr ?? null,
          attribution: getStoredAttribution(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWaErr(data.error || 'Could not dispatch WhatsApp quote.');
      } else {
        setWaDone({
          agentName: data.assignedAgent?.name || 'Arjun Rawat',
          brochureUrl: data.brochureUrl,
          messageBody: data.whatsapp?.body || '',
          isDuplicate: Boolean(data.isDuplicate),
        });
      }
    } catch {
      setWaErr('Network error while dispatching WhatsApp quote. Please try again.');
    } finally {
      setWaBusy(false);
    }
  }

  async function createOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!pkg) return;
    setBkErr('');
    setBkBusy(true);
    try {
      const res = await fetch('/api/checkout/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageId: pkg.id,
          itemType: 'package',
          itemTitle: pkg.title,
          travelerName: bkName,
          travelerPhone: bkPhone,
          travelerEmail: bkEmail,
          travelDate,
          adults,
          children: adultsOnly ? 0 : children,
          hotelTier,
          cabAddonId: cabAddonId || null,
          paymentOption,
          attribution: getStoredAttribution(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBkErr(data.error || 'Unable to create Razorpay order.');
      } else {
        setOrderInfo(data);
      }
    } catch {
      setBkErr('Network error while creating Razorpay order. Please retry.');
    } finally {
      setBkBusy(false);
    }
  }

  async function completeTestPayment() {
    if (!orderInfo?.testModeHelper) return;
    setBkBusy(true);
    setBkErr('');
    try {
      const res = await fetch('/api/checkout/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: orderInfo.bookingId,
          razorpayOrderId: orderInfo.razorpay.orderId,
          razorpayPaymentId: orderInfo.testModeHelper.paymentId,
          razorpaySignature: orderInfo.testModeHelper.signature,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBkErr(data.error || 'Payment verification failed.');
      } else {
        setConfirmed({
          bookingRef: data.bookingRef,
          voucherUrl: data.voucherUrl,
          paidAmountInr: data.paidAmountInr,
          stage: data.stage,
        });
      }
    } catch {
      setBkErr('Network error during payment verification. Please retry.');
    } finally {
      setBkBusy(false);
    }
  }

  if (loading) {
    return <div className="container" style={{ padding: '4rem 0' }}>Loading curated itinerary…</div>;
  }

  if (!pkg) {
    return (
      <main className="container" style={{ padding: '4rem 0' }}>
        <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '2.2rem', marginBottom: '0.5rem' }}>Package not found</h1>
        <p style={{ color: 'var(--ink-muted)' }}>We couldn’t find that Uttarakhand itinerary. Explore our full winter collection below.</p>
        <Link to="/" className="btn btn-dark" style={{ marginTop: '1rem' }}>Back to Home</Link>
      </main>
    );
  }

  return (
    <main>
      {/* Hero Banner */}
      <section className="dp-detail-hero">
        <img src={pkg.heroImage} alt={pkg.title} className="dp-hero-img" />
        <div className="dp-hero-overlay" />
        <div className="container dp-hero-content">
          <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#e2c78a', fontSize: '0.86rem', marginBottom: '0.9rem' }}>
            <ArrowLeft size={16} /> Back to all Uttarakhand packages
          </Link>
          <div className="dp-eyebrow">{pkg.region} · {pkg.durationNights} Nights / {pkg.durationDays} Days</div>
          <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: 'clamp(2.2rem, 4.4vw, 3.6rem)', lineHeight: 1.08, marginBottom: '0.6rem' }}>
            {pkg.title}
          </h1>
          <p style={{ maxWidth: 680, color: 'rgba(255,255,255,0.84)', marginBottom: '1rem' }}>{pkg.subtitle}</p>
          <div className="dp-trust-strip" style={{ marginTop: 0 }}>
            <span><MapPin size={15} color="#e2c78a" /> {pkg.destination}</span>
            <span><Mountain size={15} color="#e2c78a" /> Max {pkg.altitudeFt.toLocaleString('en-IN')} ft</span>
            <span><Snowflake size={15} color="#e2c78a" /> {pkg.snowProbability}% Snow Probability</span>
            <span><Calendar size={15} color="#e2c78a" /> Best: {pkg.bestMonths}</span>
            <span><Star size={15} color="#e2c78a" /> {pkg.rating.toFixed(1)} ({pkg.reviewCount} reviews)</span>
          </div>
        </div>
      </section>

      {/* Main Content + Sticky Price Calculator */}
      <section className="dp-section">
        <div className="container dp-detail-layout">
          <div style={{ display: 'grid', gap: '1.75rem' }}>
            <div className="dp-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.8rem' }}>Signature Highlights</h2>
                <a href={`/api/packages/${pkg.slug}/brochure.pdf`} target="_blank" rel="noreferrer" className="btn btn-outline" id="btn-download-brochure">
                  <Download size={15} /> Download PDF Brochure
                </a>
              </div>
              <div style={{ display: 'grid', gap: '0.65rem' }}>
                {pkg.highlights.map((h) => (
                  <div key={h} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem', fontSize: '0.93rem' }}>
                    <Check size={17} color="#0f766e" style={{ marginTop: 3, flexShrink: 0 }} />
                    <span>{h}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Day-by-Day Timeline */}
            <div className="dp-panel">
              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.8rem', marginBottom: '0.25rem' }}>Day-by-Day Itinerary</h2>
              <p style={{ color: 'var(--ink-muted)', fontSize: '0.88rem' }}>Paced for winter daylight, acclimatization, and private sightseeing stops.</p>
              <div className="dp-timeline">
                {pkg.itinerary.map((d) => (
                  <div key={d.day} className="dp-day-item">
                    <div className="dp-day-num">
                      Day {d.day} · {d.location} {d.elevationFt ? `(${d.elevationFt.toLocaleString('en-IN')} ft)` : ''}
                    </div>
                    <h4>{d.title}</h4>
                    <p style={{ fontSize: '0.9rem', color: '#47505e', marginBottom: '0.35rem' }}>{d.summary}</p>
                    <div style={{ fontSize: '0.79rem', color: '#6b7280' }}>
                      <strong>Meals:</strong> {d.meals} · <strong>Stay:</strong> {d.stay}
                      {d.driveDistance ? ` · ${d.driveDistance}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Inclusions & Exclusions */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1.25rem' }}>
              <div className="dp-panel">
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.5rem', marginBottom: '0.75rem', color: '#0f766e' }}>What’s Included</h3>
                <ul style={{ listStyle: 'none', display: 'grid', gap: '0.55rem', fontSize: '0.88rem' }}>
                  {pkg.inclusions.map((inc) => (
                    <li key={inc} style={{ display: 'flex', gap: 8 }}>
                      <Check size={16} color="#0f766e" style={{ flexShrink: 0, marginTop: 2 }} />
                      <span>{inc}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="dp-panel">
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.5rem', marginBottom: '0.75rem', color: '#9a3412' }}>Exclusions</h3>
                <ul style={{ listStyle: 'none', display: 'grid', gap: '0.55rem', fontSize: '0.88rem' }}>
                  {pkg.exclusions.map((exc) => (
                    <li key={exc} style={{ display: 'flex', gap: 8 }}>
                      <X size={16} color="#9a3412" style={{ flexShrink: 0, marginTop: 2 }} />
                      <span>{exc}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            {/* Verified Guest Reviews */}
            <div className="dp-panel" id="package-reviews">
              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.8rem', marginBottom: '0.3rem' }}>Verified Guest Reviews</h2>
              <p style={{ color: 'var(--ink-muted)', fontSize: '0.88rem', marginBottom: '1rem' }}>
                Feedback from Razorpay-verified bookings operated on this itinerary.
              </p>
              {reviews.length === 0 ? (
                <p style={{ fontSize: '0.9rem', color: 'var(--ink-muted)', fontStyle: 'italic' }}>
                  No published reviews for this itinerary yet. Be the first to share your experience after your trip!
                </p>
              ) : (
                <div style={{ display: 'grid', gap: '0.9rem' }}>
                  {reviews.map((r) => (
                    <article key={r.id} style={{ border: '1px solid var(--border-light)', borderRadius: 10, padding: '1rem', background: 'var(--ivory)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <span style={{ color: '#7c6125', fontWeight: 700, fontSize: '0.88rem' }}>★ {r.rating.toFixed(1)}</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.74rem', color: '#0f766e', fontWeight: 600 }}>
                          <CheckCircle2 size={14} /> Verified Booking
                        </span>
                      </div>
                      <strong style={{ display: 'block', fontSize: '0.98rem', marginBottom: '0.25rem' }}>{r.title}</strong>
                      <p style={{ fontSize: '0.88rem', color: '#47505e', marginBottom: '0.45rem' }}>“{r.comment}”</p>
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                        <strong>{r.traveler_name}</strong> · {r.city} · {r.travel_month}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Interactive Price Calculator */}
          <aside className="dp-panel dp-sticky-calc" id="price-calculator">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
              <div>
                <div style={{ fontSize: '0.72rem', letterSpacing: '0.14em', textTransform: 'uppercase', color: '#7c6125', fontWeight: 700 }}>
                  Live INR Quote Calculator
                </div>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.65rem' }}>Customize Your Trip</h2>
              </div>
              <ShieldCheck size={22} color="#0f766e" />
            </div>

            <div style={{ display: 'grid', gap: '0.85rem' }}>
              <div className="dp-light-field">
                <label htmlFor="calc-date">Travel Date</label>
                <input id="calc-date" type="date" min={minDate} value={travelDate} onChange={(e) => setTravelDate(e.target.value)} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.7rem' }}>
                <div className="dp-light-field">
                  <label htmlFor="calc-adults">Adults (12+ yrs)</label>
                  <select id="calc-adults" value={adults} onChange={(e) => setAdults(Number(e.target.value))}>
                    {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </div>
                <div className="dp-light-field">
                  <label htmlFor="calc-children">Children (5–11 yrs)</label>
                  <select
                    id="calc-children"
                    value={adultsOnly ? 0 : children}
                    disabled={adultsOnly}
                    onChange={(e) => setChildren(Number(e.target.value))}
                    style={adultsOnly ? { opacity: 0.65, cursor: 'not-allowed' } : undefined}
                  >
                    {[0, 1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                  {adultsOnly && (
                    <div style={{ fontSize: '0.72rem', color: '#7c6125', fontWeight: 600, marginTop: '0.25rem' }}>
                      Adults / Couples-only itinerary
                    </div>
                  )}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--ink-muted)', fontWeight: 600, marginBottom: '0.4rem' }}>
                  Hotel Tier
                </div>
                <div className="dp-tier-grid">
                  {(['3-Star', '4-Star', 'Luxury'] as HotelTier[]).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      id={`tier-${tier.toLowerCase()}`}
                      className={`dp-tier-btn ${hotelTier === tier ? 'active' : ''}`}
                      onClick={() => setHotelTier(tier)}
                    >
                      <div>{tier}</div>
                      <div style={{ fontSize: '0.7rem', opacity: 0.78 }}>{formatINR(pkg.pricingTiers[tier].adultPriceInr)}</div>
                    </button>
                  ))}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginTop: '0.35rem' }}>
                  {pkg.pricingTiers[hotelTier].hotelLabel} · {pkg.pricingTiers[hotelTier].roomCategory}
                </div>
              </div>

              <div className="dp-light-field">
                <label htmlFor="calc-cab">Delhi / Dehradun Cab Transfer Add-on</label>
                <select id="calc-cab" value={cabAddonId} onChange={(e) => setCabAddonId(e.target.value)}>
                  <option value="">No cab transfer (Self-arranged)</option>
                  {pkg.cabAddons.map((c) => (
                    <option key={c.id} value={c.id}>
                      {formatCompactCabOption(c.label, c.priceInr)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {quoteLoading ? (
              <div className="dp-breakdown" id="gst-breakdown" aria-live="polite" style={{ color: 'var(--ink-muted)', fontWeight: 600 }}>
                Updating quote…
              </div>
            ) : quoteError ? (
              <div className="dp-alert-err" role="alert" style={{ margin: '1rem 0', display: 'grid', gap: '0.5rem' }}>
                <span>{quoteError}</span>
                <button type="button" className="btn btn-outline" style={{ padding: '0.35rem 0.7rem', width: 'fit-content' }} onClick={() => setQuoteNonce((n) => n + 1)}>
                  Retry Quote
                </button>
              </div>
            ) : breakdown ? (
              <div className="dp-breakdown" id="gst-breakdown">
                <div className="dp-brow">
                  <span>Base Package ({breakdown.adults}A{breakdown.children > 0 ? ` + ${breakdown.children}C` : ''})</span>
                  <strong>{formatINR(breakdown.baseAmountInr)}</strong>
                </div>
                {breakdown.cabAmountInr > 0 && (
                  <div className="dp-brow">
                    <span>Private Cab Transfer</span>
                    <strong>{formatINR(breakdown.cabAmountInr)}</strong>
                  </div>
                )}
                {breakdown.seasonalSurchargeInr > 0 && (
                  <div className="dp-brow" style={{ color: '#9a3412' }}>
                    <span>{breakdown.seasonalRuleApplied} (+{breakdown.seasonalSurchargePct}%)</span>
                    <strong>{formatINR(breakdown.seasonalSurchargeInr)}</strong>
                  </div>
                )}
                <div className="dp-brow" style={{ color: 'var(--ink-muted)' }}>
                  <span>CGST ({(breakdown.gstRatePct / 2).toFixed(1)}%) + SGST ({(breakdown.gstRatePct / 2).toFixed(1)}%)</span>
                  <span>{formatINR(breakdown.gstAmountInr)}</span>
                </div>
                <div className="dp-brow dp-brow-total">
                  <span>Total (Incl. GST)</span>
                  <span id="calc-total-inr">{formatINR(breakdown.totalAmountInr)}</span>
                </div>
                <div style={{ fontSize: '0.78rem', color: '#0f766e', fontWeight: 600 }}>
                  Lock this itinerary today with a 25% token of {formatINR(breakdown.tokenAmountInr)}
                </div>
              </div>
            ) : null}

            <div style={{ display: 'grid', gap: '0.65rem' }}>
              <button
                type="button"
                className="btn btn-gold"
                id="btn-book-now"
                disabled={quoteLoading || !breakdown}
                onClick={() => { setShowBookModal(true); setOrderInfo(null); setConfirmed(null); setBkErr(''); }}
              >
                <Lock size={15} /> Book Now (Razorpay Verified)
              </button>
              <button
                type="button"
                className="btn btn-whatsapp"
                id="btn-whatsapp-quote"
                disabled={quoteLoading}
                onClick={() => { setShowWaModal(true); setWaDone(null); setWaErr(''); }}
              >
                <MessageCircle size={16} /> Get Instant Quote on WhatsApp
              </button>
            </div>
          </aside>
        </div>
      </section>

      {/* WhatsApp Quote Modal */}
      {showWaModal && (
        <div
          className="dp-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wa-modal-title"
          onClick={() => setShowWaModal(false)}
        >
          <div className="dp-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 id="wa-modal-title" style={{ fontFamily: 'var(--font-serif)', fontSize: '1.65rem' }}>Get Instant WhatsApp Quote</h3>
              <button type="button" className="btn btn-outline" aria-label="Close modal" onClick={() => setShowWaModal(false)} style={{ padding: '0.35rem 0.65rem' }}>
                <X size={16} />
              </button>
            </div>

            {waDone ? (
              <div style={{ display: 'grid', gap: '0.9rem' }} id="wa-quote-success">
                <div className="dp-alert-ok">
                  <strong>0-Second WhatsApp Reply Sent!</strong> {waDone.isDuplicate ? '(Existing +91 profile merged cleanly — zero duplicate spam.)' : ''}
                  <br />Assigned to Dehradun specialist <strong>{waDone.agentName}</strong> with a 5-minute callback SLA alert.
                </div>
                <pre style={{ whiteSpace: 'pre-wrap', background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '0.9rem', borderRadius: 8, fontSize: '0.84rem', fontFamily: 'inherit' }}>
                  {waDone.messageBody}
                </pre>
                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <a href={waDone.brochureUrl} target="_blank" rel="noreferrer" className="btn btn-dark">
                    <Download size={15} /> Open PDF Brochure
                  </a>
                  <button type="button" className="btn btn-outline" onClick={() => setShowWaModal(false)}>Done</button>
                </div>
              </div>
            ) : (
              <form onSubmit={submitWhatsAppQuote} style={{ display: 'grid', gap: '0.85rem' }}>
                <div className="dp-light-field">
                  <label htmlFor="wa-name">Your Full Name</label>
                  <input id="wa-name" required value={waName} onChange={(e) => setWaName(e.target.value)} placeholder="e.g. Kabir Malhotra" />
                </div>
                <div className="dp-light-field">
                  <label htmlFor="wa-phone">WhatsApp Mobile (+91)</label>
                  <input id="wa-phone" required value={waPhone} onChange={(e) => setWaPhone(e.target.value)} placeholder="9876543210" />
                </div>
                <div className="dp-light-field">
                  <label htmlFor="wa-email">Email (Optional, for PDF copy)</label>
                  <input id="wa-email" type="email" value={waEmail} onChange={(e) => setWaEmail(e.target.value)} placeholder="kabir@example.in" />
                </div>
                {waErr && <div className="dp-alert-err">{waErr}</div>}
                <button type="submit" id="btn-submit-wa-quote" className="btn btn-whatsapp" disabled={waBusy}>
                  {waBusy ? 'Dispatching on WhatsApp…' : `Send ${breakdown ? formatINR(breakdown.totalAmountInr) : ''} Quote & PDF`}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Razorpay Checkout Modal */}
      {showBookModal && (
        <div
          className="dp-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="book-modal-title"
          onClick={() => setShowBookModal(false)}
        >
          <div className="dp-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 id="book-modal-title" style={{ fontFamily: 'var(--font-serif)', fontSize: '1.65rem' }}>Secure Razorpay Checkout</h3>
              <button type="button" className="btn btn-outline" aria-label="Close modal" onClick={() => setShowBookModal(false)} style={{ padding: '0.35rem 0.65rem' }}>
                <X size={16} />
              </button>
            </div>

            {confirmed ? (
              <div style={{ display: 'grid', gap: '0.9rem' }} id="booking-confirmed-panel">
                <div className="dp-alert-ok">
                  <strong>Booking Confirmed ({confirmed.bookingRef})!</strong>
                  <br />Payment verified via HMAC-SHA256 · Paid {formatINR(confirmed.paidAmountInr)} · CRM Stage: <strong>{confirmed.stage}</strong>
                  <br />Receipt &amp; PDF voucher dispatched on WhatsApp automatically.
                </div>
                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <a href={confirmed.voucherUrl} target="_blank" rel="noreferrer" className="btn btn-gold" id="btn-download-voucher">
                    <Download size={15} /> Download GST Voucher PDF
                  </a>
                  <button type="button" className="btn btn-outline" onClick={() => setShowBookModal(false)}>Close</button>
                </div>
              </div>
            ) : orderInfo ? (
              <div style={{ display: 'grid', gap: '0.9rem' }} id="razorpay-order-panel">
                <div className="dp-breakdown" style={{ margin: 0 }}>
                  <div className="dp-brow"><span>Booking Ref</span><strong>{orderInfo.bookingRef}</strong></div>
                  <div className="dp-brow"><span>Razorpay Order ID</span><code>{orderInfo.razorpay.orderId}</code></div>
                  <div className="dp-brow"><span>Gateway Mode</span><strong>{orderInfo.razorpay.mode.toUpperCase()}</strong></div>
                  <div className="dp-brow dp-brow-total"><span>Payable Now</span><span>{formatINR(orderInfo.payableAmountInr)}</span></div>
                </div>
                {bkErr && <div className="dp-alert-err">{bkErr}</div>}
                {orderInfo.testModeHelper && (
                  <button type="button" id="btn-complete-test-payment" className="btn btn-gold" disabled={bkBusy} onClick={completeTestPayment}>
                    <ShieldCheck size={16} />
                    {bkBusy ? 'Verifying Signature & Generating PDF…' : `Simulate Razorpay Test Payment (${formatINR(orderInfo.payableAmountInr)})`}
                  </button>
                )}
              </div>
            ) : (
              <form onSubmit={createOrder} style={{ display: 'grid', gap: '0.85rem' }}>
                <div className="dp-light-field">
                  <label htmlFor="bk-name">Primary Traveler Name</label>
                  <input id="bk-name" required value={bkName} onChange={(e) => setBkName(e.target.value)} placeholder="e.g. Kabir Malhotra" />
                </div>
                <div className="dp-light-field">
                  <label htmlFor="bk-phone">Mobile Number (+91)</label>
                  <input id="bk-phone" required value={bkPhone} onChange={(e) => setBkPhone(e.target.value)} placeholder="9876543210" />
                </div>
                <div className="dp-light-field">
                  <label htmlFor="bk-email">Email Address (for GST Invoice)</label>
                  <input id="bk-email" type="email" required value={bkEmail} onChange={(e) => setBkEmail(e.target.value)} placeholder="kabir@example.in" />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                  <button type="button" className={`dp-tier-btn ${paymentOption === 'token' ? 'active' : ''}`} onClick={() => setPaymentOption('token')}>
                    <div>25% Refundable Token</div>
                    <div>{breakdown ? formatINR(breakdown.tokenAmountInr) : ''}</div>
                  </button>
                  <button type="button" className={`dp-tier-btn ${paymentOption === 'full' ? 'active' : ''}`} onClick={() => setPaymentOption('full')}>
                    <div>Full Settlement</div>
                    <div>{breakdown ? formatINR(breakdown.totalAmountInr) : ''}</div>
                  </button>
                </div>

                {bkErr && <div className="dp-alert-err">{bkErr}</div>}
                <button type="submit" id="btn-create-order" className="btn btn-dark" disabled={bkBusy}>
                  {bkBusy ? 'Creating Order…' : 'Proceed to Razorpay Order'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
