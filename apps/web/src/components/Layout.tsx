import { Link } from 'react-router-dom';
import { PhoneCall, ShieldCheck } from 'lucide-react';

const CRM_URL = import.meta.env.VITE_CRM_URL || 'http://localhost:5174';

export function Navbar() {
  return (
    <header className="dp-nav">
      <div className="container dp-nav-inner">
        <Link to="/" className="dp-brand" id="nav-brand">
          <span className="dp-brand-main">DoonPeak Journeys</span>
          <span className="dp-brand-sub">Dehradun · Luxury Himalayas</span>
        </Link>

        <nav className="dp-nav-links" aria-label="Main navigation">
          <Link to="/#packages-catalog">Snowfall Packages</Link>
          <Link to="/#seasonal-deals">Winter Deals</Link>
          <Link to="/#reviews">Verified Reviews</Link>
          <Link to="/#callback-concierge">Concierge</Link>
        </nav>

        <div className="dp-nav-actions">
          <a href={CRM_URL} className="btn btn-ghost-light dp-nav-crm-btn" target="_blank" rel="noreferrer">
            Agent CRM
          </a>
          <Link to="/#callback-concierge" className="btn btn-gold" id="nav-callback-btn">
            <PhoneCall size={15} /> 5-Min Callback
          </Link>
        </div>
      </div>

      <nav className="dp-mobile-nav" aria-label="Mobile section navigation">
        <Link to="/#packages-catalog">Packages</Link>
        <Link to="/#seasonal-deals">Deals</Link>
        <Link to="/#reviews">Reviews</Link>
        <Link to="/#callback-concierge">Concierge</Link>
        <a href={CRM_URL} target="_blank" rel="noreferrer">Agent CRM</a>
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="dp-footer" id="site-footer">
      <div className="container">
        <div className="dp-footer-grid">
          <div>
            <div className="dp-brand-main" style={{ marginBottom: '0.4rem' }}>DoonPeak Journeys</div>
            <p style={{ fontSize: '0.88rem', maxWidth: 320, marginBottom: '0.9rem' }}>
              Uttarakhand’s boutique luxury travel house based on Rajpur Road, Dehradun. Exact INR quotes, verified heated stays, and private snow-chain mountain dispatch.
            </p>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', color: '#e2c78a', fontSize: '0.8rem' }}>
              <ShieldCheck size={16} /> GSTIN: 05AABCD1234E1Z5 · Ministry of Tourism Registered
            </div>
          </div>

          <div>
            <h4>Signature Circuits</h4>
            <Link to="/packages/auli-joshimath-signature-ski-escape">Auli &amp; Joshimath Ski</Link>
            <Link to="/packages/chopta-tungnath-chandrashila-snow-expedition">Chopta-Tungnath Snow</Link>
            <Link to="/packages/mussoorie-dhanaulti-cloud-forest-winter-royale">Mussoorie &amp; Dhanaulti</Link>
            <Link to="/packages/munsiyari-panchachuli-snow-peaks-expedition">Munsiyari Panchachuli</Link>
          </div>

          <div>
            <h4>Kumaon &amp; Wellness</h4>
            <Link to="/packages/nainital-bhimtal-lake-palace-winter-escape">Nainital &amp; Bhimtal Lakes</Link>
            <Link to="/packages/rishikesh-shivpuri-luxury-ganga-glamping">Rishikesh Ganga Glamping</Link>
            <Link to="/packages/grand-kumaon-nainital-binsar-munsiyari-odyssey">Grand Kumaon 6N/7D</Link>
            <a href={CRM_URL} target="_blank" rel="noreferrer">Internal Ops CRM</a>
          </div>

          <div>
            <h4>Dehradun Dispatch Desk</h4>
            <p style={{ fontSize: '0.86rem', marginBottom: '0.35rem' }}>42 Rajpur Road, Jakhan, Dehradun 248001</p>
            <p style={{ fontSize: '0.86rem', marginBottom: '0.35rem', color: '#fff' }}>+91 135 274 8900</p>
            <p style={{ fontSize: '0.86rem', marginBottom: '0.35rem' }}>WhatsApp: +91 98370 44210</p>
            <p style={{ fontSize: '0.86rem' }}>concierge@doonpeak.in</p>
          </div>
        </div>

        <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '1.25rem', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', fontSize: '0.8rem' }}>
          <span>© 2026 DoonPeak Journeys Pvt. Ltd. All prices in INR with GST breakup.</span>
          <span>Powered by Automated WhatsApp Cloud &amp; Razorpay Verified Checkout</span>
        </div>
      </div>
    </footer>
  );
}
