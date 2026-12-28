import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { KIND_LABEL, coverFor } from '../types';
import { ACCENTS } from '../lib/accents';
import { avatarBg, compact, initials, usd } from '../lib/format';
import { api, signOutEverywhere } from '../lib/api';
import { useStore } from '../lib/store';
import { useToast } from '../lib/toast';
import { Icon } from '../components/Icons';
import { Sheet } from '../components/Sheet';
import { ReportSheet } from '../components/ReportSheet';
import { ChatSheet } from '../components/ChatSheet';

interface Props {
  onPlay: (id: string) => void;
  onEdit: (id: string) => void;
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button
      onClick={onChange}
      role="switch"
      aria-checked={on}
      aria-label={label}
      style={{
        width: 50,
        height: 30,
        borderRadius: 999,
        background: on ? 'var(--accent)' : 'var(--line2)',
        position: 'relative',
        flex: 'none',
        transition: 'background .2s ease',
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 3,
          left: on ? 23 : 3,
          width: 24,
          height: 24,
          borderRadius: '50%',
          background: on ? 'var(--accent-ink)' : '#fff',
          transition: 'left .2s ease',
          boxShadow: '0 2px 6px rgba(0,0,0,.25)',
        }}
      />
    </button>
  );
}

interface PayStatus {
  configured: boolean;
  connected: boolean;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  sales: number;
  earnedCents: number;
  feeBps: number;
  error: string | null;
}

export function Profile({ onPlay, onEdit }: Props) {
  const store = useStore();
  const { toast } = useToast();
  const [sheet, setSheet] = useState<'settings' | 'edit' | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [pwSheet, setPwSheet] = useState(false);
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftBio, setDraftBio] = useState('');
  const [draftUsername, setDraftUsername] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [payStatus, setPayStatus] = useState<PayStatus | null>(null);
  const [payBusy, setPayBusy] = useState(false);
  const [conversations, setConversations] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [chatConvId, setChatConvId] = useState<string | null>(null);
  const [chatOrderId, setChatOrderId] = useState<string | null>(null);
  const [chatIsSeller, setChatIsSeller] = useState(false);


  // Refresh Stripe payout status each time Settings opens.
  useEffect(() => {
    if (sheet !== 'settings' || !store.user) return;
    let alive = true;
    setPayStatus(null);
    setPayBusy(false);
    api<PayStatus>('/api/payments/status')
      .then((s) => alive && setPayStatus(s))
      .catch(() => alive && setPayStatus(null));
    return () => {
      alive = false;
    };
  }, [sheet, store.user]);

  useEffect(() => {
    if (!store.user) return;
    let alive = true;
    Promise.all([
      api<{ conversations: any[] }>('/api/conversations').catch(() => ({ conversations: [] })),
      api<{ orders: any[] }>('/api/orders').catch(() => ({ orders: [] })),
    ])
      .then(([c, o]) => {
        if (!alive) return;
        setConversations(c.conversations || []);
        setOrders(o.orders || []);
      })
      .finally(() => {});
    return () => {
      alive = false;
    };
  }, [store.user, store.creations]);

  const me = store.profile;
  const mine = useMemo(
    () => store.creations.filter((c) => c.authorId === store.user?.sub),
    [store.creations, store.user],
  );
  const published = useMemo(
    () => mine.filter((c) => c.status === 'published').sort((a, b) => b.updatedAt - a.updatedAt),
    [mine],
  );
  const views = mine.reduce((sum, c) => sum + c.views, 0);
  const likes = mine.reduce((sum, c) => sum + c.likes, 0);

  if (!store.user || !me) {
    return (
      <div className="scroll">
        <header className="topbar topbar-center">
          <span />
          <div className="wordmark">Profile</div>
          <span />
        </header>
        <div className="intro">
          <div className="label">Creator profile</div>
          <h1 className="display sm">Your studio</h1>
        </div>
        <div className="empty">
          <div className="big"><Icon name="user" size={34} /></div>
          <strong>You are browsing as a guest</strong>
          <p>Sign in to upload work, like, follow creators and keep your own profile.</p>
          <a className="btn primary sm" href="/login">Sign in</a>
        </div>
      </div>
    );
  }

  function openEdit() {
    setDraftName(me?.name ?? '');
    setDraftBio(me?.bio ?? '');
    setDraftUsername(me?.username ?? '');
    setErr(null);
    setSheet('edit');
  }

  async function startPayouts() {
    if (payBusy) return;
    setPayBusy(true);
    try {
      const r = await api<{ url: string }>('/api/payments/connect', { method: 'POST' });
      if (!r.url) throw new Error('Could not open Stripe setup.');
      window.location.href = r.url;
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not open Stripe setup.');
      setPayBusy(false);
    }
  }

  async function saveProfile() {
    if (saving) return;
    if (draftName.trim().length < 2) {
      setErr('Your name needs at least 2 characters.');
      return;
    }
    const u = draftUsername.trim().toLowerCase().replace(/^@+/, '');
    if (u && !/^[a-z0-9_]{3,20}$/.test(u)) {
      setErr('Username: 3 to 20 letters, numbers or underscores.');
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      await store.updateProfile({ name: draftName, bio: draftBio, username: u });
      setSheet(null);
      toast('Profile updated');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="scroll">
        <header className="topbar topbar-center">
          <span />
          <div className="wordmark">Profile</div>
          <button className="icon-btn" onClick={store.toggleTheme} aria-label="Toggle dark mode">
            <Icon name={store.theme === 'dark' ? 'moon' : 'sun'} size={18} />
          </button>
        </header>
        <div className="intro">
          <div className="label">Creator profile</div>
          <h1 className="display sm">Your studio</h1>
        </div>

        <div className="profile-head">
          <div className="avatar lg" style={{ background: avatarBg(me.color) }}>
            {initials(me.name)}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="h2">{me.name}</div>
            {me.username && <div className="caption" style={{ marginTop: 2 }}>@{me.username}</div>}
            <div className="caption" style={{ marginTop: 2 }}>{store.user.email || 'Creator on CreateForge'}</div>
            <div className="meta-line" style={{ marginTop: 8 }}>
              <span><b style={{ color: 'var(--text)' }}>{compact(me.followers)}</b> followers</span>
              <span><b style={{ color: 'var(--text)' }}>{compact(likes)}</b> likes</span>
            </div>
          </div>
          <button className="icon-btn sm" onClick={openEdit} aria-label="Edit profile">
            <Icon name="pencil" size={16} />
          </button>
        </div>
        <p className="muted" style={{ margin: '14px 0 0', fontSize: 14 }}>
          {me.bio || 'Add a short bio so people know what you make.'}
        </p>

        <div className="stats">
          <div className="stat violet">
            <b>{compact(views)}</b>
            <span>Views</span>
          </div>
          <div className="stat blue">
            <b>{compact(likes)}</b>
            <span>Likes</span>
          </div>
          <div className="stat teal">
            <b>{mine.length}</b>
            <span>Works</span>
          </div>
        </div>

        <div className="section">
          <div className="section-head">
            <h2 className="h2">Published works</h2>
            <span className="caption">{published.length} live</span>
          </div>
          {published.length === 0 ? (
            <div className="empty">
              <div className="big"><Icon name="layers" size={32} /></div>
              <strong>Nothing published yet</strong>
              <p>Upload your work and publish it. It will show here and in Explore.</p>
            </div>
          ) : (
            <div className="stack-sm">
              {published.map((c) => (
                <div key={c.id} className="feed-card" style={{ padding: 10 }}>
                  <button
                    onClick={() => onPlay(c.id)}
                    style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}
                    aria-label={`Open ${c.title}`}
                  >
                    <span className="project-thumb" style={{ width: 62, height: 62, borderRadius: 16, overflow: 'hidden', display: 'grid', placeItems: 'center', flex: 'none' }}>
                      {c.cover ? (
                        <img src={c.cover} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <span style={{ background: coverFor(c), width: '100%', height: '100%', display: 'grid', placeItems: 'center' }}>
                          <Icon name="layers" size={22} />
                        </span>
                      )}
                    </span>
                    <span className="feed-body">
                      <strong>{c.title}</strong>
                      <span className="meta-line">
                        <span>{KIND_LABEL[c.kind]}</span>
                        <span>· {c.category}</span>
                      </span>
                      <span className="meta-line" style={{ marginTop: 4 }}>
                        <span>{compact(c.likes)} likes</span>
                        <span>· {compact(c.views)} views</span>
                        <span>· {c.priceCents > 0 ? usd(c.priceCents) : 'Free'}</span>
                      </span>
                    </span>
                  </button>
                  <button className="icon-btn sm" onClick={() => onEdit(c.id)} aria-label={`Edit ${c.title}`}>
                    <Icon name="pencil" size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="section">
          <div className="section-head">
            <h2 className="h2">Messages</h2>
            <span className="caption">{conversations.length}</span>
          </div>
          {conversations.length === 0 ? (
            <p className="caption" style={{ color: 'var(--faint)' }}>No conversations yet. Message a seller from Explore.</p>
          ) : (
            <div className="stack-sm">
              {conversations.map((c) => (
                <button
                  key={c.id}
                  className="feed-card"
                  style={{ padding: 10, width: '100%', textAlign: 'left' }}
                  onClick={() => {
                    setChatConvId(c.id);
                    const o = orders.find((x) => x.workId === c.workId && x.buyerId === (c.isBuyer ? store.user?.sub : c.buyerId) && x.sellerId === (c.isBuyer ? c.sellerId : store.user?.sub));
                    setChatOrderId(o?.id || null);
                    setChatIsSeller(!c.isBuyer);
                  }}
                >
                  <span className="avatar sm" style={{ background: avatarBg(c.otherColor), width: 40, height: 40, flex: 'none' }}>
                    {initials(c.otherName)}
                  </span>
                  <span className="feed-body" style={{ minWidth: 0 }}>
                    <strong>{c.otherName}</strong>
                    <span className="caption" style={{ display: 'block' }}>{c.workTitle}</span>
                    <span className="caption" style={{ display: 'block', color: 'var(--faint)' }}>{c.lastMessage || 'No messages yet'}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="section">
          <div className="section-head">
            <h2 className="h2">Orders</h2>
            <span className="caption">{orders.length}</span>
          </div>
          {orders.length === 0 ? (
            <p className="caption" style={{ color: 'var(--faint)' }}>No orders yet.</p>
          ) : (
            <div className="stack-sm">
              {orders.map((o) => (
                <div key={o.id} className="feed-card" style={{ padding: 10 }}>
                  <span className="feed-body" style={{ minWidth: 0 }}>
                    <strong>{o.workTitle}</strong>
                    <span className="caption" style={{ display: 'block' }}>
                      {o.isBuyer ? 'You bought' : 'You sold'} · {usd(o.amountCents)} · {o.status}
                    </span>
                    <span className="caption" style={{ display: 'block', color: 'var(--faint)' }}>With {o.otherName}</span>
                  </span>
                  {o.isBuyer === false && o.status === 'pending' && (
                    <button
                      className="btn primary sm"
                      onClick={async () => {
                        try {
                          await api(`/api/orders/${o.id}/mark-paid`, { method: 'POST' });
                          toast('Marked as paid.');
                          const r = await api<{ orders: any[] }>('/api/orders');
                          setOrders(r.orders || []);
                          await store.refresh();
                        } catch (e) {
                          toast(e instanceof Error ? e.message : 'Could not mark paid.');
                        }
                      }}
                    >
                      Mark paid
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="section">
          <div className="section-head">
            <h2 className="h2">Account</h2>
          </div>
          <div className="list">
            <button className="list-row" onClick={openEdit}>
              <span className="ico"><Icon name="user" size={18} /></span>
              <span className="grow">Edit profile<small>Name and bio</small></span>
              <span className="trail"><Icon name="chevron" size={16} /></span>
            </button>
            <button className="list-row" onClick={() => { setPwErr(null); setCurPw(''); setNewPw(''); setPwSheet(true); }}>
              <span className="ico"><Icon name="settings" size={18} /></span>
              <span className="grow">Change password<small>Update your sign-in password</small></span>
              <span className="trail"><Icon name="chevron" size={16} /></span>
            </button>
            <button className="list-row" onClick={() => setSheet('settings')}>
              <span className="ico"><Icon name="settings" size={18} /></span>
              <span className="grow">App settings<small>Theme, accent color, payouts, legal</small></span>
              <span className="trail"><Icon name="chevron" size={16} /></span>
            </button>
            <button className="list-row" onClick={signOutEverywhere}>
              <span className="ico"><Icon name="back" size={18} /></span>
              <span className="grow">Sign out<small>End this session on this device</small></span>
              <span className="trail"><Icon name="chevron" size={16} /></span>
            </button>
          </div>
        </div>
      </div>

      {sheet === 'settings' && (
        <Sheet onClose={() => setSheet(null)}>
          <div className="sheet-head">
            <h2 className="h2">Settings</h2>
            <button className="icon-btn sm plain" onClick={() => setSheet(null)} aria-label="Close">
              <Icon name="close" size={19} />
            </button>
          </div>
          <div className="label" style={{ margin: '2px 14px 8px' }}>Appearance</div>
          <div className="list" style={{ marginBottom: 14 }}>
            <div className="list-row">
              <span className="ico"><Icon name={store.theme === 'dark' ? 'moon' : 'sun'} size={18} /></span>
              <span className="grow">Dark mode<small>{store.theme === 'dark' ? 'On — true black' : 'Off — soft white'}</small></span>
              <Toggle on={store.theme === 'dark'} onChange={store.toggleTheme} label="Dark mode" />
            </div>
          </div>
          <div className="label" style={{ margin: '2px 14px 8px' }}>Account</div>
          <div className="list" style={{ marginBottom: 14 }}>
            <div className="list-row">
              <span className="ico"><Icon name="user" size={18} /></span>
              <span className="grow">Signed in as<small>{store.user.email || me.name}</small></span>
              <span className="trail">Email</span>
            </div>
          </div>
          <div className="list" style={{ marginBottom: 14 }}>
            <div className="list-row">
              <span className="ico"><Icon name="sparkle" size={18} /></span>
              <span className="grow">
                Accent color
                <small>{ACCENTS.find((a) => a.id === store.accent)?.label ?? 'Pink'} — logo, likes and dock</small>
              </span>
            </div>
            <div className="acc-swatches" role="radiogroup" aria-label="Accent color">
              {ACCENTS.map((a) => {
                const on = store.accent === a.id;
                const color = store.theme === 'dark' ? a.dark : a.light;
                return (
                  <button
                    key={a.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={a.label}
                    title={a.label}
                    className={`acc-swatch${on ? ' on' : ''}`}
                    style={{ background: color, '--sw': color } as CSSProperties}
                    onClick={() => store.setAccent(a.id)}
                  />
                );
              })}
            </div>
          </div>
          <div className="list" style={{ marginBottom: 14 }}>
            <div className="list-row">
              <span className="ico"><Icon name="dollar" size={18} /></span>
              <span className="grow">
                Payouts
                <small>
                  {!payStatus
                    ? 'Checking Stripe…'
                    : !payStatus.configured
                      ? 'Payments are not switched on yet'
                      : payStatus.payoutsEnabled
                        ? `Stripe ready · ${usd(payStatus.earnedCents)} earned · ${payStatus.sales} ${payStatus.sales === 1 ? 'sale' : 'sales'}`
                        : payStatus.connected
                          ? 'Finish Stripe setup to get paid'
                          : `Set up Stripe to get paid · ${payStatus.feeBps / 100}% fee per sale`}
                </small>
              </span>
              {payStatus?.configured && !payStatus.payoutsEnabled && (
                <button className="btn primary sm" onClick={startPayouts} disabled={payBusy}>
                  {payBusy ? 'Opening…' : payStatus.connected ? 'Continue' : 'Set up'}
                </button>
              )}
            </div>
          </div>
          <div className="list" style={{ marginBottom: 16 }}>
            <button className="list-row" onClick={() => setReportOpen(true)}>
              <span className="ico"><Icon name="bolt" size={18} /></span>
              <span className="grow">Report a problem<small>AI content, stolen work, safety or bugs</small></span>
              <span className="trail"><Icon name="chevron" size={16} /></span>
            </button>
            <a className="list-row" href="/privacy" target="_blank" rel="noopener noreferrer">
              <span className="ico"><Icon name="eye" size={18} /></span>
              <span className="grow">Privacy Policy<small>Opens the public page</small></span>
              <span className="trail"><Icon name="chevron" size={16} /></span>
            </a>
            <a className="list-row" href="/terms" target="_blank" rel="noopener noreferrer">
              <span className="ico"><Icon name="globe" size={18} /></span>
              <span className="grow">Terms of Service<small>Opens the public page</small></span>
              <span className="trail"><Icon name="chevron" size={16} /></span>
            </a>
            <button className="list-row" onClick={signOutEverywhere}>
              <span className="ico"><Icon name="back" size={18} /></span>
              <span className="grow">Sign out<small>End this session on this device</small></span>
              <span className="trail"><Icon name="chevron" size={16} /></span>
            </button>
          </div>
          <p className="caption center" style={{ color: 'var(--faint)' }}>
            CreateForge 1.0 · human-made only
          </p>
        </Sheet>
      )}

      {pwSheet && (
        <Sheet onClose={() => setPwSheet(false)}>
          <div className="sheet-head">
            <h2 className="h2">Change password</h2>
            <button className="icon-btn sm plain" onClick={() => setPwSheet(false)} aria-label="Close">
              <Icon name="close" size={19} />
            </button>
          </div>
          <label className="field">
            <span>Current password</span>
            <input className="input" type="password" value={curPw} onChange={(e) => setCurPw(e.target.value)} disabled={pwSaving} />
          </label>
          <label className="field">
            <span>New password</span>
            <input className="input" type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} disabled={pwSaving} minLength={8} />
          </label>
          {pwErr && <p className="form-error" role="alert">{pwErr}</p>}
          <button
            className="btn primary block"
            disabled={pwSaving || !curPw || newPw.length < 8}
            onClick={async () => {
              setPwSaving(true);
              setPwErr(null);
              try {
                await api('/api/auth/password', { method: 'POST', body: JSON.stringify({ current: curPw, next: newPw }) });
                setPwSheet(false);
                toast('Password updated');
              } catch (e) {
                setPwErr(e instanceof Error ? e.message : 'Could not update password.');
              } finally {
                setPwSaving(false);
              }
            }}
          >
            {pwSaving ? 'Updating…' : 'Update password'}
          </button>
        </Sheet>
      )}

      {reportOpen && <ReportSheet target="app" title="Report a problem" onClose={() => setReportOpen(false)} />}

      {chatConvId && (
        <ChatSheet
          conversationId={chatConvId}
          orderId={chatOrderId}
          isSeller={chatIsSeller}
          onClose={() => {
            setChatConvId(null);
            setChatOrderId(null);
          }}
        />
      )}

      {sheet === 'edit' && (
        <Sheet onClose={() => setSheet(null)}>
          <div className="sheet-head">
            <h2 className="h2">Edit profile</h2>
            <button className="icon-btn sm plain" onClick={() => setSheet(null)} aria-label="Close">
              <Icon name="close" size={19} />
            </button>
          </div>
          <label className="field">
            <span>Display name</span>
            <input
              className="input"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              maxLength={32}
              placeholder="Your name"
              disabled={saving}
            />
          </label>
          <label className="field">
            <span>Username</span>
            <input
              className="input"
              value={draftUsername}
              onChange={(e) => setDraftUsername(e.target.value)}
              maxLength={20}
              placeholder="your_handle"
              disabled={saving}
            />
            <span className="caption" style={{ display: 'block', marginTop: 6 }}>3 to 20 letters, numbers or underscores. Leave empty to skip.</span>
          </label>
          <label className="field">
            <span>Bio</span>
            <textarea
              className="input"
              value={draftBio}
              onChange={(e) => setDraftBio(e.target.value)}
              maxLength={160}
              placeholder="Tell people what you make"
              disabled={saving}
            />
          </label>
          {err && <p className="form-error" role="alert">{err}</p>}
          <button className="btn primary block" disabled={!draftName.trim() || saving} onClick={saveProfile}>
            {saving ? 'Saving…' : 'Save profile'}
          </button>
        </Sheet>
      )}
    </>
  );
}
