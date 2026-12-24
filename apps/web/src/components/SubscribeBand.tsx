import { useState } from 'react';
import { Bell, Mail, MessageCircle } from 'lucide-react';
import { getStoredAttribution } from '../lib/attribution';

const REGIONS = ['All Deals', 'Uttarakhand Snow', 'Domestic India', 'Southeast Asia', 'Middle East'] as const;

export function SubscribeBand() {
  const [channel, setChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [contact, setContact] = useState('');
  const [regionPreference, setRegionPreference] = useState<(typeof REGIONS)[number]>('All Deals');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<{ already: boolean; channel: string; region: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    setDone(null);

    if (channel === 'whatsapp') {
      const digits = contact.replace(/\D/g, '');
      const valid =
        (digits.length === 10 && /^[6-9]/.test(digits)) ||
        (digits.length === 11 && digits.startsWith('0') && /^0[6-9]/.test(digits)) ||
        (digits.length === 12 && digits.startsWith('91') && /^91[6-9]/.test(digits));
      if (!valid) {
        setErr('Enter a valid 10-digit Indian WhatsApp number starting with 6–9.');
        return;
      }
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.trim())) {
      setErr('Please enter a valid email address.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/subscribers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          contact: contact.trim(),
          regionPreference,
          attribution: getStoredAttribution(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(data.error || 'Could not subscribe right now. Please try again.');
        return;
      }
      setDone({ already: Boolean(data.alreadySubscribed), channel, region: regionPreference });
      setContact('');
    } catch {
      setErr('Network error. Please retry in a moment.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="dp-section dp-section-stone" id="deal-alerts">
      <div className="container">
        <div
          className="dp-panel"
          style={{
            background: 'var(--obsidian)',
            color: '#fff',
            borderColor: 'rgba(255,255,255,0.1)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '2rem',
            alignItems: 'center',
            padding: '2.25rem',
          }}
        >
          <div>
            <div className="dp-eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Bell size={14} /> Early-Bird Snow &amp; Global Deal Alerts
            </div>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 'clamp(1.85rem, 3vw, 2.5rem)', lineHeight: 1.12, marginBottom: '0.6rem' }}>
              Get Secret Winter &amp; Visa-Free Fare Drops First
            </h2>
            <p style={{ color: 'rgba(255,255,255,0.74)', fontSize: '0.92rem', maxWidth: 460 }}>
              One crisp alert per week — fresh Uttarakhand snowfall dates, long-weekend suites, and curated India, Southeast Asia &amp; Middle East offers. Unsubscribe anytime.
            </p>
          </div>

          <form onSubmit={handleSubmit} id="subscribe-form" style={{ display: 'grid', gap: '0.85rem' }}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }} role="group" aria-label="Alert channel">
              <button
                type="button"
                id="sub-ch-wa"
                className={`dp-pill-sm ${channel === 'whatsapp' ? 'active' : ''}`}
                onClick={() => { setChannel('whatsapp'); setErr(''); setDone(null); }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <MessageCircle size={13} /> WhatsApp Alerts
              </button>
              <button
                type="button"
                id="sub-ch-email"
                className={`dp-pill-sm ${channel === 'email' ? 'active' : ''}`}
                onClick={() => { setChannel('email'); setErr(''); setDone(null); }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <Mail size={13} /> Email Digest
              </button>
            </div>

            <div className="dp-field">
              <label htmlFor="sub-region">Interests</label>
              <select id="sub-region" value={regionPreference} onChange={(e) => setRegionPreference(e.target.value as (typeof REGIONS)[number])}>
                {REGIONS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <input
                id="sub-contact"
                type={channel === 'email' ? 'email' : 'tel'}
                required
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder={channel === 'whatsapp' ? '+91 98112 23344' : 'you@example.in'}
                aria-label={channel === 'whatsapp' ? 'WhatsApp number' : 'Email address'}
                style={{
                  flex: '1 1 200px',
                  padding: '0.72rem 0.9rem',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid rgba(255,255,255,0.22)',
                  background: 'rgba(255,255,255,0.09)',
                  color: '#fff',
                }}
              />
              <button type="submit" id="btn-subscribe" className="btn btn-gold" disabled={busy}>
                {busy ? 'Joining…' : 'Notify Me'}
              </button>
            </div>

            {err && <div className="dp-alert-err" role="alert">{err}</div>}
            {done && (
              <div className="dp-alert-ok" id="subscribe-success">
                {done.already
                  ? `Preferences updated for ${done.region}! You're on our priority ${done.channel === 'whatsapp' ? 'WhatsApp' : 'email'} list.`
                  : `You're in! Priority ${done.region} alerts will arrive on your ${done.channel === 'whatsapp' ? 'WhatsApp' : 'email'}.`}
              </div>
            )}
          </form>
        </div>
      </div>
    </section>
  );
}
