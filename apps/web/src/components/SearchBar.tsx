import { useEffect, useState } from 'react';
import {
  Building2,
  CarFront,
  Compass,
  Download,
  Lock,
  MessageCircle,
  Plane,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatINR, getStoredAttribution } from '../lib/attribution';

type Tab = 'packages' | 'flights' | 'hotels' | 'cabs';

interface Props {
  onPackageFilter: (destination: string) => void;
}

interface ActionItem {
  itemType: 'flight' | 'hotel' | 'cab';
  title: string;
  subtitle: string;
  amountInr: number;
  baseInr: number;
  travelDate: string;
  adults: number;
  children: number;
  hotelTier: '3-Star' | '4-Star' | 'Luxury';
}

export function SearchBar({ onPackageFilter }: Props) {
  const minDate = new Date().toISOString().slice(0, 10);
  const [tab, setTab] = useState<Tab>('packages');

  // Shared Package / Hotel destination
  const [destination, setDestination] = useState('Auli');
  const [travelDate, setTravelDate] = useState('2027-01-18');
  const [pkgPax, setPkgPax] = useState(2);

  // Flight-specific form state
  const [flightTrip, setFlightTrip] = useState<'one-way' | 'round-trip'>('one-way');
  const [flightFrom, setFlightFrom] = useState('DEL');
  const [flightTo, setFlightTo] = useState('DED');
  const [flightReturnDate, setFlightReturnDate] = useState('2027-01-22');
  const [flightCabin, setFlightCabin] = useState<'Economy' | 'Premium Economy' | 'Business'>('Economy');
  const [flightAdults, setFlightAdults] = useState(2);
  const [flightChildren, setFlightChildren] = useState(0);
  const [flightInfants, setFlightInfants] = useState(0);

  // Hotel-specific form state
  const [hotelCity, setHotelCity] = useState('Auli');
  const [hotelCheckIn, setHotelCheckIn] = useState('2027-01-18');
  const [hotelCheckOut, setHotelCheckOut] = useState('2027-01-21');
  const [hotelRooms, setHotelRooms] = useState(1);
  const [hotelAdults, setHotelAdults] = useState(2);
  const [hotelChildren, setHotelChildren] = useState(0);
  const [hotelTier, setHotelTier] = useState<'All' | '3-Star' | '4-Star' | 'Luxury'>('All');

  // Cab-specific form state
  const [cabTrip, setCabTrip] = useState<'one-way' | 'round-trip'>('round-trip');
  const [cabPickup, setCabPickup] = useState('Dehradun Airport (DED)');
  const [cabDrop, setCabDrop] = useState('Auli / Joshimath');
  const [cabDate, setCabDate] = useState('2027-01-18');
  const [cabReturnDate, setCabReturnDate] = useState('2027-01-22');
  const [cabTime, setCabTime] = useState('09:30');
  const [cabPax, setCabPax] = useState(4);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<{ type: Tab; items: Record<string, unknown>[] } | null>(null);

  // Action modal (WhatsApp Quote or Book Now on any Flight / Hotel / Cab result)
  const [activeAction, setActiveAction] = useState<{ mode: 'quote' | 'book'; item: ActionItem } | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [quoteDone, setQuoteDone] = useState<{ agent: string; waText: string } | null>(null);
  const [orderInfo, setOrderInfo] = useState<{
    bookingId: string;
    bookingRef: string;
    payableAmountInr: number;
    razorpay: { orderId: string; mode: string };
    testModeHelper?: { paymentId: string; signature: string };
  } | null>(null);
  const [bookingDone, setBookingDone] = useState<{ bookingRef: string; voucherUrl: string; paidAmountInr: number } | null>(null);

  useEffect(() => {
    if (!activeAction) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeAction]);

  function openAction(mode: 'quote' | 'book', item: ActionItem) {
    setActiveAction({ mode, item });
    setFormErr('');
    setQuoteDone(null);
    setOrderInfo(null);
    setBookingDone(null);
  }

  function closeModal() {
    setActiveAction(null);
    setFormErr('');
  }

  const hotelNights = Math.max(
    1,
    Math.round((Date.parse(hotelCheckOut) - Date.parse(hotelCheckIn)) / 86_400_000) || 1,
  );

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (tab === 'packages') {
      setResults(null);
      onPackageFilter(destination);
      document.getElementById('packages-catalog')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    if (tab === 'flights' && flightFrom === flightTo) {
      setError('Origin and destination airports must be different.');
      return;
    }
    if (tab === 'flights' && flightTrip === 'round-trip' && flightReturnDate < travelDate) {
      setError('Return date cannot be earlier than departure date.');
      return;
    }
    if (tab === 'hotels' && hotelCheckOut <= hotelCheckIn) {
      setError('Check-out date must be after check-in date.');
      return;
    }
    if (tab === 'cabs' && cabTrip === 'round-trip' && cabReturnDate < cabDate) {
      setError('Cab return date cannot be earlier than pickup date.');
      return;
    }

    setLoading(true);
    try {
      let url = '';
      if (tab === 'flights') {
        const q = new URLSearchParams({
          from: flightFrom,
          to: flightTo,
          date: travelDate,
          tripType: flightTrip,
          cabin: flightCabin,
          adults: String(flightAdults),
          children: String(flightChildren),
          infants: String(flightInfants),
        });
        if (flightTrip === 'round-trip') q.set('returnDate', flightReturnDate);
        url = `/api/inventory/flights?${q.toString()}`;
      } else if (tab === 'hotels') {
        const q = new URLSearchParams({
          city: hotelCity,
          checkIn: hotelCheckIn,
          checkOut: hotelCheckOut,
          nights: String(hotelNights),
          rooms: String(hotelRooms),
          adults: String(hotelAdults),
          children: String(hotelChildren),
          tier: hotelTier,
        });
        url = `/api/inventory/hotels?${q.toString()}`;
      } else {
        const q = new URLSearchParams({
          from: cabPickup,
          to: cabDrop,
          date: cabDate,
          tripType: cabTrip,
          pickupTime: cabTime,
          pax: String(cabPax),
        });
        if (cabTrip === 'round-trip') q.set('returnDate', cabReturnDate);
        url = `/api/inventory/cabs?${q.toString()}`;
      }
      const res = await fetch(url);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResults(null);
        setError(data.error || 'Could not fetch live availability. Please try again.');
        return;
      }
      setResults({ type: tab, items: data.offers || [] });
    } catch {
      setResults(null);
      setError('Network error while checking live rates. Please retry in a moment.');
    } finally {
      setLoading(false);
    }
  }

  async function submitQuote(e: React.FormEvent) {
    e.preventDefault();
    if (!activeAction) return;
    setFormErr('');
    const digits = phone.replace(/\D/g, '');
    const validPhone =
      (digits.length === 10 && /^[6-9]/.test(digits)) ||
      (digits.length === 11 && digits.startsWith('0') && /^0[6-9]/.test(digits)) ||
      (digits.length === 12 && digits.startsWith('91') && /^91[6-9]/.test(digits));
    if (!validPhone) {
      setFormErr('Please enter a valid 10-digit Indian mobile number starting with 6–9.');
      return;
    }

    setBusy(true);
    try {
      const it = activeAction.item;
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          phone,
          email: email || '',
          sourceChannel: 'quote_calculator',
          intentTag: 'Flight/Hotel Quote',
          packageTitle: `${it.itemType.toUpperCase()}: ${it.title}`,
          travelDate: it.travelDate,
          adults: it.adults,
          children: it.children,
          hotelTier: it.hotelTier,
          quotedTotalInr: Math.round(it.amountInr),
          notes: it.subtitle,
          attribution: getStoredAttribution(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormErr(data.error || 'Could not submit quote request.');
        return;
      }
      setQuoteDone({ agent: data.assignedAgent?.name || 'Arjun Rawat', waText: data.whatsapp?.body || '' });
    } catch {
      setFormErr('Network error while sending WhatsApp quote.');
    } finally {
      setBusy(false);
    }
  }

  async function createOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!activeAction) return;
    setFormErr('');
    const it = activeAction.item;
    setBusy(true);
    try {
      const res = await fetch('/api/checkout/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemType: it.itemType,
          itemTitle: `${it.title} (${it.subtitle})`,
          travelerName: fullName,
          travelerPhone: phone,
          travelerEmail: email,
          travelDate: it.travelDate,
          adults: it.adults,
          children: it.children,
          hotelTier: it.hotelTier,
          customAmountInr: Math.round(it.baseInr),
          paymentOption: 'full',
          attribution: getStoredAttribution(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormErr(data.error || 'Unable to create Razorpay order.');
        return;
      }
      setOrderInfo(data);
    } catch {
      setFormErr('Network error while creating checkout order.');
    } finally {
      setBusy(false);
    }
  }

  async function simulatePayment() {
    if (!orderInfo?.testModeHelper) return;
    setBusy(true);
    setFormErr('');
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
        setFormErr(data.error || 'Payment verification failed.');
        return;
      }
      setBookingDone({
        bookingRef: data.bookingRef,
        voucherUrl: data.voucherUrl,
        paidAmountInr: data.paidAmountInr,
      });
    } catch {
      setFormErr('Network error while verifying payment.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <form className="dp-search-shell" onSubmit={handleSearch} id="hero-search-form">
        <div className="dp-search-tabs" role="tablist" aria-label="Travel services">
          {([
            ['packages', 'Holiday Packages', Compass],
            ['flights', 'Flights', Plane],
            ['hotels', 'Hotels', Building2],
            ['cabs', 'Cabs', CarFront],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              id={`tab-${key}`}
              role="tab"
              aria-selected={tab === key}
              className={`dp-tab-btn ${tab === key ? 'active' : ''}`}
              onClick={() => { setTab(key); setResults(null); setError(''); }}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>

        {/* === TAB 1: HOLIDAY PACKAGES === */}
        {tab === 'packages' && (
          <div className="dp-search-grid">
            <div className="dp-field">
              <label htmlFor="search-dest">Himalayan Destination</label>
              <select id="search-dest" value={destination} onChange={(e) => setDestination(e.target.value)}>
                <option value="All">All Uttarakhand Snow Circuits</option>
                <option value="Auli">Auli &amp; Joshimath Ski Slopes</option>
                <option value="Chopta-Tungnath">Chopta-Tungnath &amp; Chandrashila</option>
                <option value="Mussoorie-Dhanaulti">Mussoorie, Landour &amp; Dhanaulti</option>
                <option value="Nainital-Bhimtal">Nainital, Bhimtal &amp; Mukteshwar</option>
                <option value="Rishikesh-Shivpuri">Rishikesh &amp; Shivpuri Glamping</option>
                <option value="Munsiyari">Munsiyari &amp; Panchachuli Peaks</option>
              </select>
            </div>
            <div className="dp-field">
              <label htmlFor="search-date">Travel Date</label>
              <input id="search-date" type="date" min={minDate} value={travelDate} onChange={(e) => setTravelDate(e.target.value)} />
            </div>
            <div className="dp-field">
              <label htmlFor="search-pax">Travelers</label>
              <select id="search-pax" value={pkgPax} onChange={(e) => setPkgPax(Number(e.target.value))}>
                {[1, 2, 3, 4, 6, 8, 12].map((n) => (
                  <option key={n} value={n}>{n} {n === 1 ? 'Adult' : 'Travelers'}</option>
                ))}
              </select>
            </div>
            <button type="submit" id="btn-hero-search" className="btn btn-gold" disabled={loading} style={{ height: 46, padding: '0 1.6rem' }}>
              <Search size={16} /> Explore Packages
            </button>
          </div>
        )}

        {/* === TAB 2: FULL FLIGHT SEARCH FORM === */}
        {tab === 'flights' && (
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            <div className="dp-trip-toggle" role="group" aria-label="Flight trip type">
              <button type="button" id="flt-oneway" className={`dp-pill-sm ${flightTrip === 'one-way' ? 'active' : ''}`} onClick={() => setFlightTrip('one-way')}>One-Way</button>
              <button type="button" id="flt-roundtrip" className={`dp-pill-sm ${flightTrip === 'round-trip' ? 'active' : ''}`} onClick={() => setFlightTrip('round-trip')}>Round-Trip</button>
            </div>

            <div className="dp-search-grid-multi">
              <div className="dp-field">
                <label htmlFor="flt-from">From</label>
                <select id="flt-from" value={flightFrom} onChange={(e) => setFlightFrom(e.target.value)}>
                  <option value="DEL">New Delhi (DEL)</option>
                  <option value="BOM">Mumbai (BOM)</option>
                  <option value="BLR">Bengaluru (BLR)</option>
                  <option value="HYD">Hyderabad (HYD)</option>
                  <option value="MAA">Chennai (MAA)</option>
                  <option value="PNQ">Pune (PNQ)</option>
                  <option value="CCU">Kolkata (CCU)</option>
                  <option value="DED">Dehradun (DED)</option>
                </select>
              </div>
              <div className="dp-field">
                <label htmlFor="flt-to">To</label>
                <select id="flt-to" value={flightTo} onChange={(e) => setFlightTo(e.target.value)}>
                  <option value="DED">Dehradun (DED)</option>
                  <option value="PGH">Pantnagar / Nainital (PGH)</option>
                  <option value="DEL">New Delhi (DEL)</option>
                  <option value="BOM">Mumbai (BOM)</option>
                  <option value="BLR">Bengaluru (BLR)</option>
                </select>
              </div>
              <div className="dp-field">
                <label htmlFor="flt-dep">Departure</label>
                <input id="flt-dep" type="date" min={minDate} value={travelDate} onChange={(e) => setTravelDate(e.target.value)} />
              </div>
              <div className="dp-field">
                <label htmlFor="flt-ret">Return</label>
                <input
                  id="flt-ret"
                  type="date"
                  min={travelDate || minDate}
                  value={flightReturnDate}
                  disabled={flightTrip === 'one-way'}
                  onChange={(e) => setFlightReturnDate(e.target.value)}
                  style={{ opacity: flightTrip === 'one-way' ? 0.45 : 1 }}
                />
              </div>
              <div className="dp-field">
                <label htmlFor="flt-cabin">Cabin Class</label>
                <select id="flt-cabin" value={flightCabin} onChange={(e) => setFlightCabin(e.target.value as 'Economy' | 'Premium Economy' | 'Business')}>
                  <option value="Economy">Economy</option>
                  <option value="Premium Economy">Premium Economy</option>
                  <option value="Business">Business</option>
                </select>
              </div>
            </div>

            <div className="dp-search-subrow">
              <div className="dp-field">
                <label htmlFor="flt-adults">Adults (12+)</label>
                <select id="flt-adults" value={flightAdults} onChange={(e) => setFlightAdults(Number(e.target.value))}>
                  {[1, 2, 3, 4, 5, 6, 8, 9].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <div className="dp-field">
                <label htmlFor="flt-children">Children (2–11)</label>
                <select id="flt-children" value={flightChildren} onChange={(e) => setFlightChildren(Number(e.target.value))}>
                  {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <div className="dp-field">
                <label htmlFor="flt-infants">Infants (&lt;2)</label>
                <select id="flt-infants" value={flightInfants} onChange={(e) => setFlightInfants(Number(e.target.value))}>
                  {[0, 1, 2].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <button type="submit" id="btn-hero-search" className="btn btn-gold" disabled={loading} style={{ height: 46, padding: '0 1.6rem' }}>
                <Search size={16} /> {loading ? 'Searching Flights…' : 'Search Flights'}
              </button>
            </div>
          </div>
        )}

        {/* === TAB 3: FULL HOTEL SEARCH FORM === */}
        {tab === 'hotels' && (
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            <div className="dp-search-grid-multi">
              <div className="dp-field">
                <label htmlFor="htl-city">City / Hill Station</label>
                <select id="htl-city" value={hotelCity} onChange={(e) => setHotelCity(e.target.value)}>
                  <option value="Auli">Auli &amp; Joshimath</option>
                  <option value="Chopta">Chopta &amp; Sari</option>
                  <option value="Mussoorie">Mussoorie &amp; Landour</option>
                  <option value="Dhanaulti">Dhanaulti Ridge</option>
                  <option value="Nainital">Nainital &amp; Bhimtal</option>
                  <option value="Rishikesh">Rishikesh &amp; Shivpuri</option>
                  <option value="Munsiyari">Munsiyari</option>
                  <option value="Dehradun">Dehradun</option>
                </select>
              </div>
              <div className="dp-field">
                <label htmlFor="htl-in">Check-in</label>
                <input id="htl-in" type="date" min={minDate} value={hotelCheckIn} onChange={(e) => setHotelCheckIn(e.target.value)} />
              </div>
              <div className="dp-field">
                <label htmlFor="htl-out">Check-out ({hotelNights}N)</label>
                <input id="htl-out" type="date" min={hotelCheckIn || minDate} value={hotelCheckOut} onChange={(e) => setHotelCheckOut(e.target.value)} />
              </div>
              <div className="dp-field">
                <label htmlFor="htl-tier">Property Tier</label>
                <select id="htl-tier" value={hotelTier} onChange={(e) => setHotelTier(e.target.value as 'All' | '3-Star' | '4-Star' | 'Luxury')}>
                  <option value="All">All Tiers</option>
                  <option value="3-Star">3-Star Boutique</option>
                  <option value="4-Star">4-Star Heritage / Resort</option>
                  <option value="Luxury">5-Star Luxury Collection</option>
                </select>
              </div>
            </div>

            <div className="dp-search-subrow">
              <div className="dp-field">
                <label htmlFor="htl-rooms">Rooms</label>
                <select id="htl-rooms" value={hotelRooms} onChange={(e) => setHotelRooms(Number(e.target.value))}>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} {n === 1 ? 'Room' : 'Rooms'}</option>)}
                </select>
              </div>
              <div className="dp-field">
                <label htmlFor="htl-adults">Adults</label>
                <select id="htl-adults" value={hotelAdults} onChange={(e) => setHotelAdults(Number(e.target.value))}>
                  {[1, 2, 3, 4, 6, 8].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <div className="dp-field">
                <label htmlFor="htl-children">Children</label>
                <select id="htl-children" value={hotelChildren} onChange={(e) => setHotelChildren(Number(e.target.value))}>
                  {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <button type="submit" id="btn-hero-search" className="btn btn-gold" disabled={loading} style={{ height: 46, padding: '0 1.6rem' }}>
                <Search size={16} /> {loading ? 'Searching Hotels…' : 'Search Hotels'}
              </button>
            </div>
          </div>
        )}

        {/* === TAB 4: FULL CAB SEARCH FORM === */}
        {tab === 'cabs' && (
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            <div className="dp-trip-toggle" role="group" aria-label="Cab trip type">
              <button type="button" id="cab-oneway" className={`dp-pill-sm ${cabTrip === 'one-way' ? 'active' : ''}`} onClick={() => setCabTrip('one-way')}>One-Way Drop</button>
              <button type="button" id="cab-roundtrip" className={`dp-pill-sm ${cabTrip === 'round-trip' ? 'active' : ''}`} onClick={() => setCabTrip('round-trip')}>Round-Trip Circuit</button>
            </div>

            <div className="dp-search-grid-multi">
              <div className="dp-field">
                <label htmlFor="search-cab-pickup">Pickup Hub</label>
                <select id="search-cab-pickup" value={cabPickup} onChange={(e) => setCabPickup(e.target.value)}>
                  <option value="Dehradun Airport (DED)">Dehradun Airport (DED)</option>
                  <option value="Dehradun Railway Station">Dehradun Station</option>
                  <option value="Delhi NCR">Delhi NCR / Gurugram</option>
                  <option value="Rishikesh / Haridwar">Rishikesh / Haridwar</option>
                  <option value="Kathgodam Station">Kathgodam Station</option>
                </select>
              </div>
              <div className="dp-field">
                <label htmlFor="cab-drop">Drop / Circuit</label>
                <select id="cab-drop" value={cabDrop} onChange={(e) => setCabDrop(e.target.value)}>
                  <option value="Auli / Joshimath">Auli / Joshimath</option>
                  <option value="Chopta / Tungnath">Chopta / Tungnath</option>
                  <option value="Mussoorie / Dhanaulti">Mussoorie / Dhanaulti</option>
                  <option value="Nainital / Bhimtal">Nainital / Bhimtal</option>
                  <option value="Rishikesh / Shivpuri">Rishikesh / Shivpuri</option>
                  <option value="Munsiyari">Munsiyari</option>
                </select>
              </div>
              <div className="dp-field">
                <label htmlFor="cab-date">Pickup Date</label>
                <input id="cab-date" type="date" min={minDate} value={cabDate} onChange={(e) => setCabDate(e.target.value)} />
              </div>
              <div className="dp-field">
                <label htmlFor="cab-ret">Return Date</label>
                <input
                  id="cab-ret"
                  type="date"
                  min={cabDate || minDate}
                  value={cabReturnDate}
                  disabled={cabTrip === 'one-way'}
                  onChange={(e) => setCabReturnDate(e.target.value)}
                  style={{ opacity: cabTrip === 'one-way' ? 0.45 : 1 }}
                />
              </div>
            </div>

            <div className="dp-search-subrow">
              <div className="dp-field">
                <label htmlFor="cab-time">Pickup Time (IST)</label>
                <input id="cab-time" type="time" value={cabTime} onChange={(e) => setCabTime(e.target.value)} />
              </div>
              <div className="dp-field">
                <label htmlFor="cab-pax">Passengers</label>
                <select id="cab-pax" value={cabPax} onChange={(e) => setCabPax(Number(e.target.value))}>
                  {[2, 4, 6, 8, 12].map((n) => <option key={n} value={n}>{n} Passengers</option>)}
                </select>
              </div>
              <div className="dp-field" aria-hidden="true" />
              <button type="submit" id="btn-hero-search" className="btn btn-gold" disabled={loading} style={{ height: 46, padding: '0 1.6rem' }}>
                <Search size={16} /> {loading ? 'Checking Fleet…' : 'Search Cabs'}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="dp-alert-err" role="alert" style={{ marginTop: '0.85rem' }}>
            {error}
          </div>
        )}
      </form>

      {/* === LIVE RESULTS WITH QUOTE & BOOK ACTIONS === */}
      {results && (
        <div className="dp-results-panel" id="inventory-results">
          <div className="dp-results-head">
            <div>
              <strong style={{ fontSize: '1rem' }}>
                Live {results.type.charAt(0).toUpperCase() + results.type.slice(1)} Availability
              </strong>
              <div style={{ fontSize: '0.78rem', color: '#5a6270' }}>
                Live Rates · Exact INR with GST · Instant WhatsApp Quote or Razorpay Booking
              </div>
            </div>
            <button type="button" className="btn btn-outline" onClick={() => setResults(null)} style={{ padding: '0.4rem 0.8rem' }}>
              Close
            </button>
          </div>

          {results.items.length === 0 ? (
            <p style={{ color: '#5a6270', fontSize: '0.9rem', padding: '0.5rem 0' }}>
              No live {results.type} options found for your selected filters. Try another tier, route, or date.
            </p>
          ) : (
            <div className="dp-offer-list">
              {results.type === 'flights' &&
                results.items.map((o) => {
                  const total = Number(o.totalInr);
                  const subtitle = `${String(o.from)} ${String(o.departureTime)} → ${String(o.to)} ${String(o.arrivalTime)} · ${String(o.cabin)} · ${String(o.tripType)}`;
                  const item: ActionItem = {
                    itemType: 'flight',
                    title: `${String(o.airline)} ${String(o.flightNumber)}`,
                    subtitle,
                    amountInr: total,
                    baseInr: Number(o.baseFareInr),
                    travelDate,
                    adults: flightAdults,
                    children: flightChildren,
                    hotelTier: '4-Star',
                  };
                  return (
                    <div key={String(o.id)} className="dp-offer-row">
                      <div>
                        <strong>{item.title}</strong>
                        <div style={{ fontSize: '0.84rem', color: '#5a6270' }}>
                          {subtitle} · {String(o.duration)} (Non-stop)
                        </div>
                      </div>
                      <div className="dp-offer-actions">
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontWeight: 700, fontSize: '1.08rem' }}>{formatINR(total)}</div>
                          <div style={{ fontSize: '0.74rem', color: '#5a6270' }}>Incl. taxes · {String(o.seatsLeft)} seats left</div>
                        </div>
                        <button type="button" className="btn btn-whatsapp" style={{ padding: '0.48rem 0.85rem', fontSize: '0.8rem' }} onClick={() => openAction('quote', item)}>
                          <MessageCircle size={14} /> Quote
                        </button>
                        <button type="button" className="btn btn-gold" style={{ padding: '0.48rem 0.85rem', fontSize: '0.8rem' }} onClick={() => openAction('book', item)}>
                          <Lock size={14} /> Book
                        </button>
                      </div>
                    </div>
                  );
                })}

              {results.type === 'hotels' &&
                results.items.map((o) => {
                  const stayTotal = Number(o.stayTotalInr || o.totalNightlyInr);
                  const subtitle = `${String(o.roomType)} · ${String(o.nights || hotelNights)}N · ${String(o.rooms || hotelRooms)} Room(s) · ${String(o.city)}`;
                  const tier = (['3-Star', '4-Star', 'Luxury'].includes(String(o.tierLabel)) ? String(o.tierLabel) : '4-Star') as
                    | '3-Star'
                    | '4-Star'
                    | 'Luxury';
                  const item: ActionItem = {
                    itemType: 'hotel',
                    title: `${String(o.name)} (${tier})`,
                    subtitle,
                    amountInr: stayTotal,
                    baseInr: Number(o.nightlyRateInr) * Number(o.nights || hotelNights) * Number(o.rooms || hotelRooms),
                    travelDate: hotelCheckIn,
                    adults: hotelAdults,
                    children: hotelChildren,
                    hotelTier: tier,
                  };
                  return (
                    <div key={String(o.id)} className="dp-offer-row">
                      <div>
                        <strong>{item.title}</strong>
                        <div style={{ fontSize: '0.84rem', color: '#5a6270' }}>
                          {subtitle} · Rating {String(o.rating)} ★
                        </div>
                      </div>
                      <div className="dp-offer-actions">
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontWeight: 700, fontSize: '1.08rem' }}>{formatINR(stayTotal)}</div>
                          <div style={{ fontSize: '0.74rem', color: '#5a6270' }}>{formatINR(Number(o.totalNightlyInr))}/night incl. {String(o.gstRatePct)}% GST</div>
                        </div>
                        <button type="button" className="btn btn-whatsapp" style={{ padding: '0.48rem 0.85rem', fontSize: '0.8rem' }} onClick={() => openAction('quote', item)}>
                          <MessageCircle size={14} /> Quote
                        </button>
                        <button type="button" className="btn btn-gold" style={{ padding: '0.48rem 0.85rem', fontSize: '0.8rem' }} onClick={() => openAction('book', item)}>
                          <Lock size={14} /> Book
                        </button>
                      </div>
                    </div>
                  );
                })}

              {results.type === 'cabs' &&
                results.items.map((o) => {
                  const total = Number(o.totalInr);
                  const subtitle = `${String(o.route)} · ${String(o.pickupTime || cabTime)} IST · ${String(o.seats)} seats · ${o.snowChainsIncluded ? 'Snow chains included' : 'Standard hill tires'}`;
                  const item: ActionItem = {
                    itemType: 'cab',
                    title: `${String(o.vehicle)} (${String(o.category)})`,
                    subtitle,
                    amountInr: total,
                    baseInr: Number(o.baseFareInr),
                    travelDate: cabDate,
                    adults: cabPax,
                    children: 0,
                    hotelTier: '4-Star',
                  };
                  return (
                    <div key={String(o.id)} className="dp-offer-row">
                      <div>
                        <strong>{item.title}</strong>
                        <div style={{ fontSize: '0.84rem', color: '#5a6270' }}>{subtitle}</div>
                      </div>
                      <div className="dp-offer-actions">
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontWeight: 700, fontSize: '1.08rem' }}>{formatINR(total)}</div>
                          <div style={{ fontSize: '0.74rem', color: '#5a6270' }}>Incl. 5% GST &amp; driver</div>
                        </div>
                        <button type="button" className="btn btn-whatsapp" style={{ padding: '0.48rem 0.85rem', fontSize: '0.8rem' }} onClick={() => openAction('quote', item)}>
                          <MessageCircle size={14} /> Quote
                        </button>
                        <button type="button" className="btn btn-gold" style={{ padding: '0.48rem 0.85rem', fontSize: '0.8rem' }} onClick={() => openAction('book', item)}>
                          <Lock size={14} /> Book
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* === QUOTE / BOOKING MODAL FOR FLIGHTS, HOTELS & CABS === */}
      {activeAction && (
        <div className="dp-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="inv-modal-title" onClick={closeModal}>
          <div className="dp-modal" style={{ color: 'var(--ink)' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
              <h3 id="inv-modal-title" style={{ fontFamily: 'var(--font-serif)', fontSize: '1.6rem' }}>
                {activeAction.mode === 'quote' ? 'Get Instant WhatsApp Quote' : `Book ${activeAction.item.itemType.toUpperCase()} Now`}
              </h3>
              <button type="button" className="btn btn-outline" aria-label="Close modal" onClick={closeModal} style={{ padding: '0.35rem 0.65rem' }}>
                <X size={16} />
              </button>
            </div>

            <div className="dp-breakdown" style={{ marginTop: 0 }}>
              <div className="dp-brow"><strong>{activeAction.item.title}</strong><strong>{formatINR(activeAction.item.amountInr)}</strong></div>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>{activeAction.item.subtitle} · Date: {activeAction.item.travelDate}</div>
            </div>

            {activeAction.mode === 'quote' ? (
              quoteDone ? (
                <div style={{ display: 'grid', gap: '0.85rem' }}>
                  <div className="dp-alert-ok">
                    <strong>WhatsApp Quote Dispatched!</strong> Assigned to specialist <strong>{quoteDone.agent}</strong> (tagged <code>Flight/Hotel Quote</code> in CRM, 5-min SLA).
                  </div>
                  <pre style={{ whiteSpace: 'pre-wrap', background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '0.8rem', borderRadius: 8, fontSize: '0.82rem', fontFamily: 'inherit' }}>
                    {quoteDone.waText}
                  </pre>
                  <button type="button" className="btn btn-outline" onClick={closeModal}>Done</button>
                </div>
              ) : (
                <form onSubmit={submitQuote} style={{ display: 'grid', gap: '0.8rem' }}>
                  <div className="dp-light-field"><label htmlFor="inv-name">Full Name</label><input id="inv-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Rohan Verma" /></div>
                  <div className="dp-light-field"><label htmlFor="inv-phone">WhatsApp Mobile (+91)</label><input id="inv-phone" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="9876543210" /></div>
                  <div className="dp-light-field"><label htmlFor="inv-email">Email (Optional)</label><input id="inv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="rohan@example.in" /></div>
                  {formErr && <div className="dp-alert-err" role="alert">{formErr}</div>}
                  <button type="submit" className="btn btn-whatsapp" disabled={busy}>{busy ? 'Sending…' : 'Send Quote on WhatsApp'}</button>
                </form>
              )
            ) : bookingDone ? (
              <div style={{ display: 'grid', gap: '0.85rem' }}>
                <div className="dp-alert-ok">
                  <strong>Confirmed ({bookingDone.bookingRef})!</strong> Paid {formatINR(bookingDone.paidAmountInr)}. GST voucher PDF ready and WhatsApp confirmation sent.
                </div>
                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <a href={bookingDone.voucherUrl} target="_blank" rel="noreferrer" className="btn btn-gold"><Download size={15} /> Download GST Voucher PDF</a>
                  <button type="button" className="btn btn-outline" onClick={closeModal}>Close</button>
                </div>
              </div>
            ) : orderInfo ? (
              <div style={{ display: 'grid', gap: '0.85rem' }}>
                <div className="dp-breakdown" style={{ margin: 0 }}>
                  <div className="dp-brow"><span>Booking Ref</span><strong>{orderInfo.bookingRef}</strong></div>
                  <div className="dp-brow"><span>Order ID</span><code>{orderInfo.razorpay.orderId}</code></div>
                  <div className="dp-brow dp-brow-total"><span>Payable Now</span><span>{formatINR(orderInfo.payableAmountInr)}</span></div>
                </div>
                {formErr && <div className="dp-alert-err" role="alert">{formErr}</div>}
                {orderInfo.testModeHelper && (
                  <button type="button" className="btn btn-gold" disabled={busy} onClick={simulatePayment}>
                    <ShieldCheck size={16} /> {busy ? 'Verifying…' : `Simulate Razorpay Test Payment (${formatINR(orderInfo.payableAmountInr)})`}
                  </button>
                )}
              </div>
            ) : (
              <form onSubmit={createOrder} style={{ display: 'grid', gap: '0.8rem' }}>
                <div className="dp-light-field"><label htmlFor="inv-bk-name">Traveler Name</label><input id="inv-bk-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Rohan Verma" /></div>
                <div className="dp-light-field"><label htmlFor="inv-bk-phone">Mobile (+91)</label><input id="inv-bk-phone" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="9876543210" /></div>
                <div className="dp-light-field"><label htmlFor="inv-bk-email">Email (for GST Invoice)</label><input id="inv-bk-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="rohan@example.in" /></div>
                {formErr && <div className="dp-alert-err" role="alert">{formErr}</div>}
                <button type="submit" className="btn btn-dark" disabled={busy}>{busy ? 'Creating Order…' : 'Proceed to Razorpay Order'}</button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
