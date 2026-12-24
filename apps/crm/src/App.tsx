import { useCallback, useEffect, useRef, useState } from 'react';
import { BellRing, ExternalLink, MessageSquare, Play, RefreshCw, Send, ShieldCheck, Users, X } from 'lucide-react';

const STOREFRONT_URL = import.meta.env.VITE_STOREFRONT_URL || 'http://localhost:5173';

const STAGES = [
  'New Lead',
  'WhatsApp Itinerary Sent',
  'Follow-up Scheduled',
  'Custom Quote',
  'Token Paid',
  'Confirmed',
  'Lost',
] as const;

type Lead = {
  id: string;
  full_name: string;
  phone_normalized: string;
  email: string | null;
  source_channel: string;
  intent_tag: string;
  stage: string;
  loss_reason: string | null;
  package_title: string | null;
  travel_date: string | null;
  adults: number;
  children: number;
  hotel_tier: string;
  quoted_total_inr: number | null;
  utm_source: string | null;
  utm_campaign: string | null;
  utm_term: string | null;
  gclid: string | null;
  fbclid: string | null;
  agent_name: string | null;
  agent_phone: string | null;
  sla_due_at: string | null;
  sla_acknowledged_at: string | null;
  duplicate_hits: number;
  updated_at: string;
};

type Agent = {
  id: string;
  name: string;
  phone: string;
  shift_label: string;
  languages: string;
  active_leads: number;
  confirmed_leads: number;
};

type Overview = {
  agents: Agent[];
  recentBookings: Array<Record<string, unknown>>;
  dripJobs: Array<Record<string, unknown>>;
  whatsappLogs: Array<Record<string, unknown>>;
  utmStats: Array<{ source: string; campaign: string; leads: number; pipeline_inr: number }>;
  counts?: {
    totalWhatsappMessages: number;
    totalBookings: number;
    totalDrips: number;
  };
};

const fmtINR = (n: number | null | undefined) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Math.round(Number(n || 0)));

export function App() {
  const [tab, setTab] = useState<'pipeline' | 'whatsapp' | 'attribution'>('pipeline');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    lead: Lead;
    activities: Array<{ id: string; actor: string; note: string; created_at: string }>;
    messages: Array<{ id: string; direction: string; template_name: string; body: string; created_at: string }>;
    drips: Array<{ id: string; drip_type: string; status: string; scheduled_for: string }>;
  } | null>(null);
  const [manualMsg, setManualMsg] = useState('');
  const [lossPrompt, setLossPrompt] = useState<{ leadId: string; reason: string } | null>(null);
  const [toast, setToast] = useState('');
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast('');
      toastTimerRef.current = null;
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!lossPrompt && !selectedId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lossPrompt) {
          setLossPrompt(null);
        } else {
          setSelectedId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lossPrompt, selectedId]);

  const loadAll = useCallback(async () => {
    try {
      const [lRes, oRes] = await Promise.all([fetch('/api/crm/leads'), fetch('/api/crm/overview')]);
      if (!lRes.ok || !oRes.ok) {
        notify('Unable to refresh CRM data from server.');
        return;
      }
      const [lJson, oJson] = await Promise.all([lRes.json(), oRes.json()]);
      setLeads(lJson.leads || []);
      setOverview(oJson);
    } catch {
      notify('Network error refreshing CRM data.');
    }
  }, [notify]);

  useEffect(() => {
    loadAll();
    const t = setInterval(loadAll, 8000);
    return () => clearInterval(t);
  }, [loadAll]);

  const openLead = async (id: string) => {
    try {
      const res = await fetch(`/api/crm/leads/${id}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(json.error || 'Could not load lead details.');
        return;
      }
      setSelectedId(id);
      setDetail(json);
    } catch {
      notify('Network error loading lead details.');
    }
  };

  async function changeStage(leadId: string, stage: string, lossReason?: string) {
    if (stage === 'Lost' && !lossReason) {
      setLossPrompt({ leadId, reason: '' });
      return;
    }
    try {
      const res = await fetch(`/api/crm/leads/${leadId}/stage`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage, lossReason }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(json.error || 'Could not move stage');
        return;
      }
      notify(`Lead moved to "${stage}"`);
      setLossPrompt(null);
      await loadAll();
      if (selectedId === leadId) await openLead(leadId);
    } catch {
      notify('Network error moving lead stage.');
    }
  }

  async function ackSla(leadId: string) {
    try {
      const res = await fetch(`/api/crm/leads/${leadId}/ack-sla`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(json.error || 'Could not acknowledge SLA.');
        return;
      }
      notify('Callback SLA acknowledged!');
      await loadAll();
      if (selectedId === leadId) await openLead(leadId);
    } catch {
      notify('Network error acknowledging SLA.');
    }
  }

  async function sendManualWhatsApp(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !manualMsg.trim()) return;
    try {
      const res = await fetch(`/api/crm/leads/${selectedId}/whatsapp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: manualMsg }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(json.error || 'Could not send WhatsApp message.');
        return;
      }
      setManualMsg('');
      notify('WhatsApp message sent & logged!');
      await openLead(selectedId);
      await loadAll();
    } catch {
      notify('Network error sending WhatsApp message.');
    }
  }

  async function triggerDrip(dripId: string) {
    try {
      const res = await fetch(`/api/crm/drips/${dripId}/run`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(data.reason || data.error || 'Could not trigger drip job.');
        return;
      }
      notify(data.executed ? 'Drip sent via WhatsApp Cloud!' : data.reason || 'Skipped');
      await loadAll();
      if (selectedId) await openLead(selectedId);
    } catch {
      notify('Network error triggering drip job.');
    }
  }

  const slaPending = leads.filter((l) => !l.sla_acknowledged_at && !['Confirmed', 'Lost'].includes(l.stage));
  const totalPipeline = leads.filter((l) => l.stage !== 'Lost').reduce((acc, l) => acc + Number(l.quoted_total_inr || 0), 0);
  const confirmedCount = leads.filter((l) => l.stage === 'Confirmed' || l.stage === 'Token Paid').length;

  return (
    <div>
      <header className="crm-header">
        <div className="crm-brand">
          <div className="crm-logo-mark">D</div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '1rem' }}>DoonPeak Travel CRM</div>
            <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.62)' }}>Dehradun Ops Desk · +91 Dedup · Round-Robin · WhatsApp Cloud</div>
          </div>
        </div>

        <div className="crm-tabs">
          <button type="button" className={`crm-tab ${tab === 'pipeline' ? 'active' : ''}`} onClick={() => setTab('pipeline')}>Kanban Pipeline</button>
          <button type="button" className={`crm-tab ${tab === 'whatsapp' ? 'active' : ''}`} onClick={() => setTab('whatsapp')}>WhatsApp &amp; Drips</button>
          <button type="button" className={`crm-tab ${tab === 'attribution' ? 'active' : ''}`} onClick={() => setTab('attribution')}>UTM &amp; Bookings</button>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button type="button" className="crm-btn" onClick={loadAll}><RefreshCw size={14} /> Refresh</button>
          <a href={STOREFRONT_URL} className="crm-btn crm-btn-gold" target="_blank" rel="noreferrer">
            <ExternalLink size={14} /> Open Storefront
          </a>
        </div>
      </header>

      <main className="crm-main">
        {toast && (
          <div style={{ background: '#0f141b', color: '#e2c78a', padding: '0.7rem 1rem', borderRadius: 8, marginBottom: '0.9rem', fontSize: '0.86rem', fontWeight: 600 }}>
            {toast}
          </div>
        )}

        {/* 5-Minute Callback SLA Alert Bar */}
        {slaPending.length > 0 && (
          <div className="crm-sla-banner" id="sla-alert-banner">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <BellRing size={20} color="#c2410c" />
              <div>
                <strong style={{ color: '#9a3412' }}>5-Minute Callback SLA Active ({slaPending.length} leads awaiting call)</strong>
                <div style={{ fontSize: '0.8rem', color: '#7c2d12' }}>
                  Latest: <strong>{slaPending[0].full_name}</strong> ({slaPending[0].phone_normalized}) → assigned to <strong>{slaPending[0].agent_name}</strong>
                </div>
              </div>
            </div>
            <button type="button" className="crm-btn crm-btn-dark" onClick={() => ackSla(slaPending[0].id)}>
              Mark Called
            </button>
          </div>
        )}

        {/* KPI Row */}
        <div className="crm-kpis">
          <div className="crm-kpi">
            <div className="crm-kpi-label">Active Pipeline Value</div>
            <div className="crm-kpi-val">{fmtINR(totalPipeline)}</div>
          </div>
          <div className="crm-kpi">
            <div className="crm-kpi-label">Deduplicated Leads (+91)</div>
            <div className="crm-kpi-val">{leads.length}</div>
          </div>
          <div className="crm-kpi">
            <div className="crm-kpi-label">Token Paid / Confirmed</div>
            <div className="crm-kpi-val" style={{ color: 'var(--teal)' }}>{confirmedCount}</div>
          </div>
          <div className="crm-kpi">
            <div className="crm-kpi-label">WhatsApp Messages Logged</div>
            <div className="crm-kpi-val">{overview?.counts?.totalWhatsappMessages ?? overview?.whatsappLogs?.length ?? 0}</div>
          </div>
        </div>

        {/* Dehradun Round-Robin Agent Load */}
        <div className="crm-agents" id="agent-roster">
          {overview?.agents.map((a) => (
            <div key={a.id} className="crm-agent-card">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 700, fontSize: '0.88rem' }}>
                  <Users size={14} color="#9a7b38" /> {a.name}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>{a.shift_label} · {a.languages}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{a.active_leads} active</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--teal)' }}>{a.confirmed_leads} won</div>
              </div>
            </div>
          ))}
        </div>

        {/* TAB 1: KANBAN */}
        {tab === 'pipeline' && (
          <div className="crm-board" id="kanban-board">
            {STAGES.map((stage) => {
              const items = leads.filter((l) => l.stage === stage);
              return (
                <section key={stage} className="crm-col" data-stage={stage}>
                  <div className="crm-col-head">
                    <span>{stage}</span>
                    <span className="crm-col-count">{items.length}</span>
                  </div>

                  {items.map((lead) => (
                    <div
                      key={lead.id}
                      className="crm-lead-card"
                      role="button"
                      tabIndex={0}
                      onClick={() => openLead(lead.id)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openLead(lead.id);
                        }
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                        <strong style={{ fontSize: '0.92rem' }}>{lead.full_name}</strong>
                        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--teal)' }}>
                          {lead.quoted_total_inr ? fmtINR(lead.quoted_total_inr) : '—'}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                        {lead.phone_normalized} · {lead.package_title || 'General Enquiry'}
                      </div>
                      <div className="crm-badges">
                        <span className={`badge ${lead.intent_tag === 'Hot' ? 'badge-hot' : lead.intent_tag === 'Warm' ? 'badge-warm' : 'badge-quote'}`}>
                          {lead.intent_tag}
                        </span>
                        {lead.utm_source && <span className="badge badge-utm">{lead.utm_source}{lead.utm_campaign ? ` / ${lead.utm_campaign}` : ''}</span>}
                        {lead.duplicate_hits > 0 && <span className="badge badge-dup">{lead.duplicate_hits} dup merged</span>}
                      </div>
                      {lead.loss_reason && (
                        <div style={{ fontSize: '0.74rem', color: 'var(--red)', background: 'var(--red-bg)', padding: '0.3rem 0.5rem', borderRadius: 6 }}>
                          Loss Reason: {lead.loss_reason}
                        </div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2, fontSize: '0.72rem', color: 'var(--muted)' }}>
                        <span>{lead.agent_name || 'Unassigned'}</span>
                        <span>{lead.hotel_tier} · {lead.adults}A{lead.children > 0 ? `+${lead.children}C` : ''}</span>
                      </div>
                      <select
                        value={lead.stage}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => changeStage(lead.id, e.target.value)}
                        aria-label={`Move ${lead.full_name} stage`}
                        style={{ padding: '0.3rem 0.45rem', borderRadius: 6, border: '1px solid #d1d5db', fontSize: '0.76rem' }}
                      >
                        {STAGES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </section>
              );
            })}
          </div>
        )}

        {/* TAB 2: WHATSAPP & DRIPS */}
        {tab === 'whatsapp' && (
          <div style={{ display: 'grid', gap: '1.25rem' }}>
            <div className="crm-table-wrap">
              <div style={{ padding: '0.9rem 1rem', fontWeight: 700, borderBottom: '1px solid var(--border)' }}>
                Scheduled Automated Drips (24h, 72h Unbooked &amp; 48h Pre-Trip)
              </div>
              <table className="crm-table">
                <thead>
                  <tr><th>Lead</th><th>Type</th><th>Phone</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {(overview?.dripJobs || []).map((d) => (
                    <tr key={String(d.id)}>
                      <td><strong>{String(d.full_name || 'Guest')}</strong><div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{String(d.package_title || '')}</div></td>
                      <td><code>{String(d.drip_type)}</code></td>
                      <td>{String(d.phone_normalized || '')}</td>
                      <td><span className={`badge ${d.status === 'sent' ? 'badge-ok' : 'badge-warm'}`}>{String(d.status)}</span></td>
                      <td>
                        {d.status === 'scheduled' ? (
                          <button type="button" className="crm-btn crm-btn-teal" onClick={() => triggerDrip(String(d.id))}>
                            <Play size={12} /> Run Now
                          </button>
                        ) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="crm-table-wrap">
              <div style={{ padding: '0.9rem 1rem', fontWeight: 700, borderBottom: '1px solid var(--border)' }}>
                Official WhatsApp Cloud API Message Log
              </div>
              <table className="crm-table">
                <thead>
                  <tr><th>Direction</th><th>Phone</th><th>Template</th><th>Preview</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {(overview?.whatsappLogs || []).map((m) => (
                    <tr key={String(m.id)}>
                      <td><span className={`badge ${m.direction === 'outbound' ? 'badge-ok' : 'badge-quote'}`}>{String(m.direction)}</span></td>
                      <td>{String(m.phone_normalized)}</td>
                      <td><code>{String(m.template_name || '')}</code></td>
                      <td style={{ maxWidth: 440, whiteSpace: 'pre-wrap', fontSize: '0.8rem' }}>{String(m.body).slice(0, 180)}</td>
                      <td>{String(m.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: ATTRIBUTION & BOOKINGS */}
        {tab === 'attribution' && (
          <div style={{ display: 'grid', gap: '1.25rem' }}>
            <div className="crm-table-wrap">
              <div style={{ padding: '0.9rem 1rem', fontWeight: 700, borderBottom: '1px solid var(--border)' }}>
                UTM &amp; Campaign Attribution Breakdown
              </div>
              <table className="crm-table">
                <thead><tr><th>Source</th><th>Campaign</th><th>Leads</th><th>Pipeline INR</th></tr></thead>
                <tbody>
                  {(overview?.utmStats || []).map((u, i) => (
                    <tr key={i}>
                      <td><strong>{u.source}</strong></td>
                      <td><code>{u.campaign}</code></td>
                      <td>{u.leads}</td>
                      <td><strong>{fmtINR(u.pipeline_inr)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="crm-table-wrap">
              <div style={{ padding: '0.9rem 1rem', fontWeight: 700, borderBottom: '1px solid var(--border)' }}>
                Razorpay-Verified Bookings &amp; PDF Vouchers
              </div>
              <table className="crm-table">
                <thead><tr><th>Ref</th><th>Traveler</th><th>Experience</th><th>Total (GST)</th><th>Status</th><th>Voucher</th></tr></thead>
                <tbody>
                  {(overview?.recentBookings || []).map((b) => (
                    <tr key={String(b.id)}>
                      <td><code>{String(b.booking_ref)}</code></td>
                      <td><strong>{String(b.traveler_name)}</strong><div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{String(b.traveler_phone)}</div></td>
                      <td>{String(b.item_title)}</td>
                      <td>{fmtINR(Number(b.total_amount_inr))}</td>
                      <td><span className={`badge ${b.booking_status === 'confirmed' ? 'badge-ok' : 'badge-warm'}`}>{String(b.booking_status)}</span></td>
                      <td>
                        {b.voucher_pdf_path ? (
                          <a href={`/api/bookings/${String(b.booking_ref)}/voucher.pdf`} target="_blank" rel="noreferrer" className="crm-btn">
                            <ShieldCheck size={13} /> PDF
                          </a>
                        ) : 'Pending'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Lead Inspector Drawer */}
      {selectedId && detail && (
        <div className="crm-drawer-bg" onClick={() => setSelectedId(null)}>
          <aside
            className="crm-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lead-drawer-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 id="lead-drawer-title" style={{ fontSize: '1.25rem' }}>{detail.lead.full_name}</h2>
                <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>{detail.lead.phone_normalized} · {detail.lead.email || 'No email'}</div>
              </div>
              <button type="button" className="crm-btn" aria-label="Close lead details" onClick={() => setSelectedId(null)}><X size={16} /></button>
            </div>

            <div className="crm-badges">
              <span className="badge badge-hot">{detail.lead.intent_tag}</span>
              <span className="badge badge-ok">{detail.lead.stage}</span>
              {detail.lead.utm_source && <span className="badge badge-utm">utm_source: {detail.lead.utm_source}</span>}
              {detail.lead.utm_campaign && <span className="badge badge-utm">utm_campaign: {detail.lead.utm_campaign}</span>}
              {detail.lead.gclid && <span className="badge badge-utm">gclid: {detail.lead.gclid.slice(0, 14)}…</span>}
            </div>

            {!detail.lead.sla_acknowledged_at && !['Confirmed', 'Lost'].includes(detail.lead.stage) && (
              <div style={{ background: '#fff7ed', border: '1px solid #fdba74', borderRadius: 8, padding: '0.65rem 0.85rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#9a3412' }}>Callback SLA pending</span>
                <button type="button" className="crm-btn crm-btn-dark" onClick={() => ackSla(detail.lead.id)}>
                  Mark Called (Ack SLA)
                </button>
              </div>
            )}

            <div style={{ background: '#f9fafb', border: '1px solid var(--border)', borderRadius: 10, padding: '0.85rem', fontSize: '0.85rem', display: 'grid', gap: 4 }}>
              <div><strong>Package:</strong> {detail.lead.package_title}</div>
              <div><strong>Quote:</strong> {detail.lead.quoted_total_inr ? fmtINR(detail.lead.quoted_total_inr) : '—'} ({detail.lead.hotel_tier}, {detail.lead.adults}A+{detail.lead.children}C)</div>
              <div><strong>Assigned Agent:</strong> {detail.lead.agent_name} ({detail.lead.agent_phone})</div>
              <div><strong>Duplicate Merges:</strong> {detail.lead.duplicate_hits}</div>
            </div>

            <div>
              <h4 style={{ fontSize: '0.82rem', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                <MessageSquare size={14} /> WhatsApp Thread
              </h4>
              <div style={{ display: 'grid', gap: '0.5rem', maxHeight: 220, overflowY: 'auto', marginBottom: '0.6rem' }}>
                {detail.messages.map((m) => (
                  <div key={m.id} style={{ background: m.direction === 'outbound' ? '#ecfdf5' : '#f3f4f6', padding: '0.6rem 0.75rem', borderRadius: 8, fontSize: '0.82rem', whiteSpace: 'pre-wrap' }}>
                    <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--muted)', marginBottom: 2 }}>{m.direction.toUpperCase()} · {m.template_name}</div>
                    {m.body}
                  </div>
                ))}
              </div>
              <form onSubmit={sendManualWhatsApp} style={{ display: 'flex', gap: '0.45rem' }}>
                <input
                  value={manualMsg}
                  onChange={(e) => setManualMsg(e.target.value)}
                  aria-label="WhatsApp reply message"
                  placeholder="Reply on WhatsApp…"
                  style={{ flex: 1, padding: '0.5rem 0.7rem', borderRadius: 7, border: '1px solid #d1d5db' }}
                />
                <button type="submit" className="crm-btn crm-btn-teal"><Send size={13} /> Send</button>
              </form>
            </div>

            <div>
              <h4 style={{ fontSize: '0.82rem', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.4rem' }}>Activity Timeline</h4>
              <div style={{ display: 'grid', gap: '0.45rem' }}>
                {detail.activities.map((a) => (
                  <div key={a.id} style={{ fontSize: '0.8rem', borderLeft: '2px solid var(--gold)', paddingLeft: '0.65rem' }}>
                    <strong>{a.actor}:</strong> {a.note}
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Mandatory Loss Reason Modal */}
      {lossPrompt && (
        <div className="crm-modal-bg" onClick={() => setLossPrompt(null)}>
          <div
            className="crm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="loss-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 id="loss-modal-title">Mandatory Loss Reason</h3>
              <button type="button" className="crm-btn" aria-label="Close modal" onClick={() => setLossPrompt(null)}>
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>Select or describe why this lead is being marked as Lost before saving.</p>
            <label htmlFor="loss-reason-input" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Loss Reason</label>
            <input
              id="loss-reason-input"
              aria-label="Loss reason"
              value={lossPrompt.reason}
              onChange={(e) => setLossPrompt({ ...lossPrompt, reason: e.target.value })}
              placeholder="e.g. Budget mismatch / Trip postponed / Booked elsewhere"
              style={{ padding: '0.6rem 0.75rem', borderRadius: 8, border: '1px solid #d1d5db' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="crm-btn" onClick={() => setLossPrompt(null)}>Cancel</button>
              <button
                type="button"
                className="crm-btn crm-btn-dark"
                disabled={lossPrompt.reason.trim().length < 3}
                onClick={() => changeStage(lossPrompt.leadId, 'Lost', lossPrompt.reason.trim())}
              >
                Confirm Lost
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
