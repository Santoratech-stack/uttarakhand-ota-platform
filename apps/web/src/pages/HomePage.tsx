import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, MapPin, PhoneCall, ShieldCheck, Snowflake, Star } from 'lucide-react';
import type { TourPackage } from '../../../../packages/shared/src/schemas';
import { SearchBar } from '../components/SearchBar';
import { SubscribeBand } from '../components/SubscribeBand';
import { formatINR, getStoredAttribution } from '../lib/attribution';

interface Review {
  id: string;
  traveler_name: string;
  city: string;
  rating: number;
  title: string;
  comment: string;
  travel_month: string;
}

const DESTINATIONS = ['All', 'Auli', 'Chopta-Tungnath', 'Mussoorie-Dhanaulti', 'Nainital-Bhimtal', 'Rishikesh-Shivpuri', 'Munsiyari'];

const DEFAULT_META_DESCRIPTION =
  'Boutique luxury Uttarakhand winter & snowfall tours curated from Dehradun. Instant INR quotes with transparent GST, heated alpine chalets, private snow-chain cabs, and 24x7 concierge.';

function isValidIndianMobile(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return /^[6-9]\d{9}$/.test(digits);
  if (digits.length === 11 && digits.startsWith('0')) return /^[6-9]\d{9}$/.test(digits.slice(1));
  if (digits.length === 12 && digits.startsWith('91')) return /^[6-9]\d{9}$/.test(digits.slice(2));
  return false;
}

export function HomePage() {
  const [packages, setPackages] = useState<TourPackage[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [activeDest, setActiveDest] = useState('All');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Callback widget state
  const [cbName, setCbName] = useState('');
  const [cbPhone, setCbPhone] = useState('');
  const [cbDest, setCbDest] = useState('Auli & Joshimath Signature Ski Escape');
  const [cbSending, setCbSending] = useState(false);
  const [cbResult, setCbResult] = useState<{ agent: string; waId: string; brochureUrl: string } | null>(null);
  const [cbError, setCbError] = useState('');

  useEffect(() => {
    document.title = 'DoonPeak Journeys — Luxury Uttarakhand Winter & Snowfall Holidays | Dehradun';
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', DEFAULT_META_DESCRIPTION);

    setLoadError('');
    Promise.all([
      fetch('/api/packages').then((r) => {
        if (!r.ok) throw new Error('Unable to load packages.');
        return r.json();
      }),
      fetch('/api/reviews').then((r) => {
        if (!r.ok) throw new Error('Unable to load reviews.');
        return r.json();
      }),
    ])
      .then(([pkgData, revData]) => {
        setPackages(pkgData.packages || []);
        setReviews(revData.reviews || []);
      })
      .catch(() => {
        setLoadError('Unable to load live Uttarakhand packages right now. Please refresh or request a callback below.');
      })
      .finally(() => setLoading(false));
  }, []);

  const featured = packages.filter((p) => p.featured).slice(0, 3);
  const filtered =
    activeDest === 'All'
      ? packages
      : packages.filter(
          (p) =>
            p.destination.toLowerCase().includes(activeDest.toLowerCase()) ||
            p.title.toLowerCase().includes(activeDest.toLowerCase()),
        );

  async function handleCallbackSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCbError('');
    setCbResult(null);
    if (!isValidIndianMobile(cbPhone)) {
      setCbError('Please enter a valid 10-digit Indian mobile number starting with 6–9.');
      return;
    }
    setCbSending(true);
    try {
      const matched = packages.find((p) => p.title === cbDest);
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: cbName,
          phone: cbPhone,
          sourceChannel: 'callback_widget',
          intentTag: 'Hot',
          packageId: matched?.id ?? null,
          packageTitle: cbDest,
          attribution: getStoredAttribution(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCbError(data.error || 'Could not submit callback request.');
      } else {
        setCbResult({
          agent: data.assignedAgent?.name || 'Arjun Rawat',
          waId: data.whatsapp?.externalId || 'sent',
          brochureUrl: data.brochureUrl,
        });
        setCbName('');
        setCbPhone('');
      }
    } catch {
      setCbError('Network error. Please retry in a moment.');
    } finally {
      setCbSending(false);
    }
  }

  return (
    <main>
      {/* Hero Section */}
      <section className="dp-hero">
        <img src="/images/hero-uttarakhand.jpg" alt="Snow-capped Uttarakhand Himalayas at sunrise with luxury wooden lodge" className="dp-hero-img" />
        <div className="dp-hero-overlay" />
        <div className="container dp-hero-content">
          <div className="dp-eyebrow">Dehradun’s Boutique Luxury Travel House · Winter 2026–27</div>
          <h1>Curated Snowfall Journeys Across Uttarakhand</h1>
          <p className="dp-hero-sub">
            Private snow-chain Innova Crystas, heated alpine chalets facing Nanda Devi &amp; Panchachuli, transparent INR pricing with exact GST breakdowns, and 5-minute specialist callbacks from Rajpur Road.
          </p>

          <SearchBar onPackageFilter={(dest) => setActiveDest(dest)} />

          <div className="dp-trust-strip">
            <span><ShieldCheck size={16} color="#e2c78a" /> GST-Verified Tax Invoices (SAC 9985)</span>
            <span><Snowflake size={16} color="#e2c78a" /> Live Snow-Chain Fleet Dispatch</span>
            <span><Star size={16} color="#e2c78a" /> 4.9 / 5 across 1,700+ Travelers</span>
            <span><Clock size={16} color="#e2c78a" /> 5-Min Dehradun Specialist SLA</span>
          </div>
        </div>
      </section>

      {/* Featured Editor's Picks */}
      <section className="dp-section dp-section-dark" id="seasonal-deals">
        <div className="container">
          <div className="dp-section-head">
            <div>
              <div className="dp-eyebrow">Winter Season Privilege</div>
              <h2>Signature Snowfall Editions</h2>
            </div>
            <p>Complimentary snow-chain SUV upgrade on bookings locked with a 25% refundable token before 31 January 2027.</p>
          </div>

          <div className="dp-pkg-grid">
            {featured.map((pkg) => (
              <Link to={`/packages/${pkg.slug}`} key={pkg.id} className="dp-card" style={{ background: '#141920', borderColor: 'rgba(255,255,255,0.1)', color: '#fff' }}>
                <div className="dp-card-media">
                  <img src={pkg.heroImage} alt={pkg.title} loading="lazy" />
                  <span className="dp-card-tag">{pkg.durationNights}N / {pkg.durationDays}D · {pkg.region}</span>
                  <span className="dp-card-snow">{pkg.snowProbability}% Snow Chance</span>
                </div>
                <div className="dp-card-body">
                  <div className="dp-card-meta" style={{ color: '#e2c78a' }}>
                    <span>{pkg.destination}</span>
                    <span>★ {pkg.rating.toFixed(1)} ({pkg.reviewCount})</span>
                  </div>
                  <h3 style={{ color: '#fff' }}>{pkg.title}</h3>
                  <p className="dp-card-desc" style={{ color: 'rgba(255,255,255,0.68)' }}>{pkg.subtitle}</p>
                  <div className="dp-card-foot" style={{ borderColor: 'rgba(255,255,255,0.12)' }}>
                    <div>
                      <div className="dp-price-mrp" style={{ color: 'rgba(255,255,255,0.45)' }}>{formatINR(pkg.mrpPriceInr)}</div>
                      <div className="dp-price-main" style={{ color: '#e2c78a' }}>{formatINR(pkg.startingPriceInr)}</div>
                      <div className="dp-price-unit" style={{ color: 'rgba(255,255,255,0.58)' }}>per adult + 5% GST</div>
                    </div>
                    <span className="btn btn-gold" style={{ padding: '0.58rem 1rem' }}>
                      Customize <ArrowRight size={15} />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Complete 12-Package Catalog */}
      <section className="dp-section" id="packages-catalog">
        <div className="container">
          <div className="dp-section-head">
            <div>
              <div className="dp-eyebrow">Winter 2026–27 Collection · {packages.length} Curated Itineraries</div>
              <h2>Explore All Uttarakhand Winter Packages</h2>
            </div>
            <p>Every itinerary includes verified day-by-day pacing, 3-Star / 4-Star / Luxury INR pricing tiers, and optional Delhi or Dehradun private transfers.</p>
          </div>

          <div className="dp-filter-row" role="group" aria-label="Filter by destination">
            {DESTINATIONS.map((dest) => (
              <button
                key={dest}
                type="button"
                className={`dp-filter-btn ${activeDest === dest ? 'active' : ''}`}
                onClick={() => setActiveDest(dest)}
              >
                {dest}
              </button>
            ))}
          </div>

          {loading ? (
            <p>Loading curated Uttarakhand departures…</p>
          ) : loadError ? (
            <div className="dp-alert-err" role="alert">{loadError}</div>
          ) : filtered.length === 0 ? (
            <div className="dp-panel" style={{ textAlign: 'center', padding: '2.25rem' }}>
              <p style={{ color: 'var(--ink-muted)', marginBottom: '1rem' }}>
                No packages matched <strong>{activeDest}</strong>.
              </p>
              <button type="button" className="btn btn-dark" onClick={() => setActiveDest('All')}>
                View All Uttarakhand Packages
              </button>
            </div>
          ) : (
            <div className="dp-pkg-grid">
              {filtered.map((pkg) => (
                <article key={pkg.id} className="dp-card">
                  <div className="dp-card-media">
                    <Link to={`/packages/${pkg.slug}`}>
                      <img src={pkg.heroImage} alt={pkg.title} loading="lazy" />
                    </Link>
                    <span className="dp-card-tag">{pkg.durationNights}N / {pkg.durationDays}D</span>
                    <span className="dp-card-snow">{pkg.altitudeFt.toLocaleString('en-IN')} ft</span>
                  </div>
                  <div className="dp-card-body">
                    <div className="dp-card-meta">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <MapPin size={13} /> {pkg.destination}
                      </span>
                      <span>★ {pkg.rating.toFixed(1)}</span>
                    </div>
                    <h3>
                      <Link to={`/packages/${pkg.slug}`}>{pkg.title}</Link>
                    </h3>
                    <p className="dp-card-desc">{pkg.subtitle}</p>
                    <div className="dp-card-foot">
                      <div>
                        <div className="dp-price-mrp">{formatINR(pkg.mrpPriceInr)}</div>
                        <div className="dp-price-main">{formatINR(pkg.startingPriceInr)}</div>
                        <div className="dp-price-unit">per adult + 5% GST</div>
                      </div>
                      <Link to={`/packages/${pkg.slug}`} className="btn btn-dark" id={`pkg-cta-${pkg.slug}`} style={{ padding: '0.58rem 1rem' }}>
                        View Itinerary
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Verified Reviews */}
      <section className="dp-section dp-section-stone" id="reviews">
        <div className="container">
          <div className="dp-section-head">
            <div>
              <div className="dp-eyebrow">Verified Guest Stories</div>
              <h2>Trusted by Families &amp; Explorers Across India</h2>
            </div>
            <p>Every review below is linked to a completed Razorpay-verified booking operated out of our Dehradun desk.</p>
          </div>

          <div className="dp-review-grid">
            {reviews.map((r) => (
              <div key={r.id} className="dp-review-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#7c6125', fontWeight: 700, fontSize: '0.9rem' }}>★ {r.rating.toFixed(1)}</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.74rem', color: '#0f766e', fontWeight: 600 }}>
                    <CheckCircle2 size={14} /> Verified Booking
                  </span>
                </div>
                <strong style={{ fontSize: '1rem' }}>{r.title}</strong>
                <p style={{ fontSize: '0.88rem', color: '#4a5260', flex: 1 }}>“{r.comment}”</p>
                <div style={{ fontSize: '0.8rem', color: '#5a6270', borderTop: '1px solid #e4dfd4', paddingTop: '0.65rem' }}>
                  <strong>{r.traveler_name}</strong> · {r.city} · {r.travel_month}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Instant Callback Concierge */}
      <section className="dp-section dp-section-dark" id="callback-concierge">
        <div className="container dp-callback-band">
          <div>
            <div className="dp-eyebrow">0-Second WhatsApp Brochure + 5-Min Call</div>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 'clamp(2rem, 3.5vw, 2.9rem)', lineHeight: 1.1, marginBottom: '0.9rem' }}>
              Speak with a Dehradun Mountain Specialist
            </h2>
            <p style={{ color: 'rgba(255,255,255,0.72)', marginBottom: '1.2rem' }}>
              Submit your number and our automated WhatsApp Cloud dispatches the PDF brochure &amp; starting INR quote in 0 seconds, while round-robin routing alerts an active specialist on Rajpur Road.
            </p>
            <div style={{ display: 'grid', gap: '0.55rem', fontSize: '0.9rem', color: 'rgba(255,255,255,0.82)' }}>
              <span>✓ Automatic +91 deduplication — never spammed by multiple agents</span>
              <span>✓ Custom flight + heated hotel + snow-chain cab bundles</span>
              <span>✓ Razorpay-Protected Instant Checkout with instant GST PDF voucher</span>
            </div>
          </div>

          <form className="dp-panel" onSubmit={handleCallbackSubmit} id="callback-form" style={{ color: 'var(--ink)' }}>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.65rem', marginBottom: '1rem' }}>Request Instant Callback</h3>
            <div style={{ display: 'grid', gap: '0.85rem' }}>
              <div className="dp-light-field">
                <label htmlFor="cb-name">Full Name</label>
                <input id="cb-name" required value={cbName} onChange={(e) => setCbName(e.target.value)} placeholder="e.g. Rohan Verma" />
              </div>
              <div className="dp-light-field">
                <label htmlFor="cb-phone">WhatsApp Mobile (+91)</label>
                <input id="cb-phone" required value={cbPhone} onChange={(e) => setCbPhone(e.target.value)} placeholder="98112 23344" />
              </div>
              <div className="dp-light-field">
                <label htmlFor="cb-dest">Preferred Itinerary</label>
                <select id="cb-dest" value={cbDest} onChange={(e) => setCbDest(e.target.value)}>
                  {packages.map((p) => (
                    <option key={p.id} value={p.title}>{p.title}</option>
                  ))}
                </select>
              </div>
              {cbError && <div className="dp-alert-err">{cbError}</div>}
              {cbResult && (
                <div className="dp-alert-ok">
                  <strong>Brochure dispatched on WhatsApp!</strong> Specialist <strong>{cbResult.agent}</strong> has been assigned (5-min SLA).{' '}
                  <a href={cbResult.brochureUrl} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline', fontWeight: 600 }}>
                    Open PDF Brochure
                  </a>
                </div>
              )}
              <button type="submit" className="btn btn-gold" disabled={cbSending} id="btn-callback-submit" style={{ width: '100%' }}>
                <PhoneCall size={16} />
                {cbSending ? 'Assigning Specialist…' : 'Send WhatsApp Quote & Call Me'}
              </button>
            </div>
          </form>
        </div>
      </section>

      <SubscribeBand />
    </main>
  );
}
