import { useEffect, useState } from 'react';
import { Bell, Mail, MessageCircle, X } from 'lucide-react';
import { getStoredAttribution } from '../lib/attribution';

const DISMISS_KEY = 'dp_subscribe_popup_dismissed_v1';
const REGIONS = ['All Deals', 'Uttarakhand Snow', 'Domestic India', 'Southeast Asia', 'Middle East'] as const;

export function SubscribePopup() {
  const [open, setOpen] = useState(false);
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [regionPreference, setRegionPreference] = useState<(typeof REGIONS)[number]>('All Deals');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<string>('');

  // Auto-open once per session after 7 seconds if not dismissed yet
  useEffect(() => {
    try {
      if (sessionStorage.getItem(DISMISS_KEY)) return;
    } catch {
      // ignore storage restrictions
    }
    const timer = window.setTimeout(() => setOpen(true), 7000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  function dismiss() {
    setOpen(false);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    setDone('');
    const waTrim = whatsapp.trim();
    const emTrim = email.trim();

    if (!waTrim && !emTrim) {
      setErr('Please enter your WhatsApp number, email address, or both.');
      return;
    }
    if (waTrim) {
      const digits = waTrim.replace(/\D/g, '');
      const validWa =
        (digits.length === 10 && /^[6-9]/.test(digits)) ||
        (digits.length === 11 && digits.startsWith('0') && /^0[6-9]/.test(digits)) ||
        (digits.length === 12 && digits.startsWith('91') && /^91[6-9]/.test(digits));
      if (!validWa) {
        setErr('Enter a valid 10-digit Indian WhatsApp number starting with 6–9.');
        return;
      }
    }
    if (emTrim && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emTrim)) {
      setErr('Please enter a valid email address.');
      return;
    }

    setBusy(true);
    try {
      const attribution = getStoredAttribution();
      const jobs: Array<Promise<Response>> = [];
      if (waTrim) {
        jobs.push(
          fetch('/api/subscribers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ channel: 'whatsapp', contact: waTrim, regionPreference, attribution }),
          }),
        );
      }
      if (emTrim) {
        jobs.push(
          fetch('/api/subscribers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ channel: 'email', contact: emTrim, regionPreference, attribution }),
          }),
        );
      }
      const responses = await Promise.all(jobs);
      for (const r of responses) {
        if (!r.ok) {
          const data = await r.json().catch(() => ({}));
          setErr(data.error || 'Could not complete signup. Please retry.');
          return;
        }
      }
      const channels = [waTrim && 'WhatsApp', emTrim && 'Email'].filter(Boolean).join(' & ');
      setDone(`You're in! Priority ${regionPreference} drops will arrive on your ${channels}.`);
      setWhatsapp('');
      setEmail('');
      try {
        sessionStorage.setItem(DISMISS_KEY, '1');
      } catch {
        // ignore
      }
    } catch {
      setErr('Network error. Please retry in a moment.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {/* Subtle floating trigger button */}
      {!open && (
        <button
          type="button"
          id="btn-open-subscribe-popup"
          onClick={() => { setOpen(true); setErr(''); setDone(''); }}
          aria-label="Open Deal Alerts popup"
          style={{
            position: 'fixed',
            right: 18,
            bottom: 18,
            zIndex: 55,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '0.68rem 1.05rem',
            borderRadius: 999,
            border: '1px solid rgba(230,191,134,0.45)',
            background: 'var(--obsidian)',
            color: 'var(--gold-light)',
            fontSize: '0.82rem',
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 12px 28px rgba(15,33,51,0.28)',
          }}
        >
          <Bell size={15} /> Deal Alerts
        </button>
      )}

      {open && (
        <div
          className="dp-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sub-popup-title"
          onClick={dismiss}
        >
          <div
            className="dp-modal"
            style={{
              maxWidth: 460,
              padding: 0,
              overflow: 'hidden',
              border: '1px solid rgba(198,138,62,0.3)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ background: 'var(--obsidian)', color: '#fff', padding: '1.35rem 1.5rem', position: 'relative' }}>
              <button
                type="button"
                aria-label="Close deal alerts popup"
                onClick={dismiss}
                style={{
                  position: 'absolute',
                  top: 14,
                  right: 14,
                  background: 'rgba(255,255,255,0.1)',
                  border: '1px solid rgba(255,255,255,0.2)',
                  color: '#fff',
                  borderRadius: 8,
                  padding: '0.32rem 0.45rem',
                  cursor: 'pointer',
                }}
              >
                <X size={16} />
              </button>
              <div className="dp-eyebrow" style={{ marginBottom: '0.35rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Bell size={13} /> Early-Bird Access
              </div>
              <h3 id="sub-popup-title" style={{ fontFamily: 'var(--font-serif)', fontSize: '1.75rem', lineHeight: 1.12, paddingRight: 28 }}>
                Get Snowfall &amp; Secret Fare Drops First
              </h3>
              <p style={{ fontSize: '0.84rem', color: 'rgba(255,255,255,0.75)', marginTop: '0.35rem' }}>
                Join via WhatsApp, Email, or both — one curated alert per week, zero spam.
              </p>
            </div>

            <form onSubmit={handleSubmit} id="subscribe-popup-form" style={{ padding: '1.35rem 1.5rem', display: 'grid', gap: '0.85rem' }}>
              <div className="dp-light-field">
                <label htmlFor="pop-wa" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <MessageCircle size={13} color="#144a42" /> WhatsApp Number (+91)
                </label>
                <input
                  id="pop-wa"
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="98112 23344"
                />
              </div>

              <div className="dp-light-field">
                <label htmlFor="pop-email" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Mail size={13} color="#0f2133" /> Email Address
                </label>
                <input
                  id="pop-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.in"
                />
              </div>

              <div className="dp-light-field">
                <label htmlFor="pop-region">Preferred Destinations</label>
                <select id="pop-region" value={regionPreference} onChange={(e) => setRegionPreference(e.target.value as (typeof REGIONS)[number])}>
                  {REGIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              {err && <div className="dp-alert-err" role="alert">{err}</div>}
              {done && <div className="dp-alert-ok" id="subscribe-popup-success">{done}</div>}

              <div style={{ display: 'grid', gap: '0.5rem' }}>
                <button type="submit" id="btn-popup-subscribe" className="btn btn-gold" disabled={busy}>
                  {busy ? 'Subscribing…' : 'Unlock Deal Alerts'}
                </button>
                <button
                  type="button"
                  onClick={dismiss}
                  style={{ background: 'transparent', border: 'none', color: 'var(--ink-muted)', fontSize: '0.8rem', cursor: 'pointer', padding: '0.25rem' }}
                >
                  {done ? 'Continue browsing' : 'No thanks, maybe later'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
