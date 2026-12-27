import { useMemo, useState } from 'react';
import { SCENES } from '../types';
import { avatarBg, compact, initials, money } from '../lib/format';
import { useStore } from '../lib/store';
import { useToast } from '../lib/toast';
import { PHOTO_CREDITS } from '../data/credits';
import { Icon } from '../components/Icons';
import { Sheet } from '../components/Sheet';
import { ReportSheet } from '../components/ReportSheet';

interface Props {
  onPlay: (id: string) => void;
  onEdit: (id: string) => void;
}

const MONTHS = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SHAPE = [0.32, 0.48, 0.4, 0.66, 0.84, 1];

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

export function Profile({ onPlay, onEdit }: Props) {
  const store = useStore();
  const { toast } = useToast();
  const [sheet, setSheet] = useState<'settings' | 'edit' | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [draftName, setDraftName] = useState(store.name);
  const [draftBio, setDraftBio] = useState(store.bio);
  const [notify, setNotify] = useState(true);

  const mine = useMemo(() => store.creations.filter((c) => c.authorId === 'me'), [store.creations]);
  const published = useMemo(() => mine.filter((c) => c.published).sort((a, b) => b.sales * b.price - a.sales * a.price), [mine]);
  const gross = published.reduce((sum, c) => sum + c.sales * c.price, 0);
  const payout = gross * 0.85;
  const views = mine.reduce((sum, c) => sum + c.views, 0);
  const sales = mine.reduce((sum, c) => sum + c.sales, 0);
  const likes = mine.reduce((sum, c) => sum + c.likes, 0);
  const followers = 1284 + store.following.length * 7;
  const thisMonth = published.reduce((sum, c) => sum + c.sales * c.price, 0) * 0.24;

  function openEdit() {
    setDraftName(store.name);
    setDraftBio(store.bio);
    setSheet('edit');
  }

  return (
    <>
      <div className="scroll">
        <header className="topbar topbar-center">
          <span />
          <div className="wordmark">Profile</div>
          <button className="icon-btn" onClick={() => setSheet('settings')} aria-label="Settings">
            <Icon name="settings" size={18} />
          </button>
        </header>
        <div className="intro">
          <div className="label">Creator profile</div>
          <h1 className="display sm">Your studio</h1>
        </div>

        <div className="profile-head">
          <div className="avatar lg" style={{ background: avatarBg('#7C5CFF') }}>
            {initials(store.name)}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="h2">{store.name}</div>
            <div className="caption" style={{ marginTop: 2 }}>@alexmakes · Human-made worlds</div>
            <div className="meta-line" style={{ marginTop: 8 }}>
              <span><b style={{ color: 'var(--text)' }}>{compact(followers)}</b> followers</span>
              <span><b style={{ color: 'var(--text)' }}>{compact(likes)}</b> likes</span>
            </div>
          </div>
          <button className="icon-btn sm" onClick={openEdit} aria-label="Edit profile">
            <Icon name="pencil" size={16} />
          </button>
        </div>
        <p className="muted" style={{ margin: '14px 0 0', fontSize: 14 }}>{store.bio}</p>

        <div className="stats">
          <div className="stat violet">
            <b>{money(payout)}</b>
            <span>Earnings</span>
          </div>
          <div className="stat blue">
            <b>{compact(views)}</b>
            <span>Views</span>
          </div>
          <div className="stat teal">
            <b>{compact(sales)}</b>
            <span>Sales</span>
          </div>
        </div>

        <div className="section">
          <div className="earn-card">
            <div className="between">
              <div>
                <div className="caption">Available balance</div>
                <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.035em', marginTop: 4 }}>{money(payout)}</div>
              </div>
              <button className="btn sm dark" onClick={() => toast(payout > 0 ? 'Payout requested' : 'No balance to pay out yet')}>
                Pay out
              </button>
            </div>
            <div className="between" style={{ marginTop: 12 }}>
              <span className="caption">+{money(thisMonth)} this month</span>
              <span className="caption">85% creator share</span>
            </div>
            <div className="chart" aria-hidden="true">
              {SHAPE.map((f, i) => (
                <div key={i} className={`bar ${i >= 3 ? 'on' : ''}`} style={{ height: `${Math.max(8, f * 100)}%` }} />
              ))}
            </div>
            <div className="chart-labels">
              {MONTHS.map((m) => (
                <span key={m}>{m}</span>
              ))}
            </div>
          </div>
        </div>

        <div className="section">
          <div className="section-head">
            <h2 className="h2">Published creations</h2>
            <span className="caption">{published.length} live</span>
          </div>
          {published.length === 0 ? (
            <div className="empty">
              <div className="big">🛍️</div>
              <strong>Nothing published yet</strong>
              <p>Open a project in the studio and publish it to start earning.</p>
            </div>
          ) : (
            <div className="stack-sm">
              {published.map((c) => (
                <div key={c.id} className="feed-card" style={{ padding: 10 }}>
                  <button
                    onClick={() => onPlay(c.id)}
                    style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}
                    aria-label={`Play ${c.title}`}
                  >
                    <span className="project-thumb" style={{ width: 62, height: 62, borderRadius: 16, overflow: 'hidden', display: 'grid', placeItems: 'center', flex: 'none' }}>
                      {c.cover ? <img src={c.cover} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ background: (SCENES[c.scene] ?? SCENES.dusk).css, width: '100%', height: '100%', display: 'grid', placeItems: 'center' }}>{c.items[0]?.emoji ?? '✨'}</span>}
                    </span>
                    <span className="feed-body">
                      <strong>{c.title}</strong>
                      <span className="meta-line">
                        <span>{c.sales} sales</span>
                        <span>· {compact(c.views)} views</span>
                      </span>
                      <span className="meta-line" style={{ marginTop: 4 }}>
                        <span className="price">{money(c.sales * c.price)}</span>
                        <span>· {c.price > 0 ? money(c.price) : 'Free'}</span>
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
            <h2 className="h2">Account</h2>
          </div>
          <div className="list">
            <button className="list-row" onClick={openEdit}>
              <span className="ico"><Icon name="user" size={18} /></span>
              <span className="grow">Edit profile<small>Name and bio</small></span>
              <span className="trail"><Icon name="chevron" size={16} /></span>
            </button>
            <button className="list-row" onClick={() => setSheet('settings')}>
              <span className="ico"><Icon name="settings" size={18} /></span>
              <span className="grow">Settings<small>{store.theme === 'dark' ? 'Dark' : 'Light'} mode · notifications</small></span>
              <span className="trail"><Icon name="chevron" size={16} /></span>
            </button>
            <button className="list-row" onClick={() => toast('You are on CreateForge 1.0')}>
              <span className="ico"><Icon name="globe" size={18} /></span>
              <span className="grow">About CreateForge<small>Version 1.0 · human-made only</small></span>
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
          <div className="list" style={{ marginBottom: 14 }}>
            <div className="list-row">
              <span className="ico"><Icon name={store.theme === 'dark' ? 'moon' : 'sun'} size={18} /></span>
              <span className="grow">Dark mode<small>{store.theme === 'dark' ? 'On — plum night' : 'Off — white glass'}</small></span>
              <Toggle on={store.theme === 'dark'} onChange={store.toggleTheme} label="Dark mode" />
            </div>
            <div className="list-row">
              <span className="ico"><Icon name="bell" size={18} /></span>
              <span className="grow">Notifications<small>Sales and new followers</small></span>
              <Toggle on={notify} onChange={() => setNotify((n) => !n)} label="Notifications" />
            </div>
            <div className="list-row">
              <span className="ico"><Icon name="dollar" size={18} /></span>
              <span className="grow">Currency<small>Prices shown in USD</small></span>
              <span className="trail">USD</span>
            </div>
          </div>
          <div className="caption" style={{ marginBottom: 16, textAlign: 'center' }}>
            Settings apply instantly and are saved on this device.
          </div>
          <div className="list" style={{ marginBottom: 16 }}>
            <button className="list-row" onClick={() => setReportOpen(true)}>
              <span className="ico"><Icon name="bolt" size={18} /></span>
              <span className="grow">Report a problem<small>AI content, safety, bugs or anything else</small></span>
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
          </div>
          <div className="credits">
            <div className="caption" style={{ fontWeight: 700, marginBottom: 8 }}>Photo credits</div>
            {PHOTO_CREDITS.map((p) => (
              <p key={p.file} className="caption" style={{ margin: '0 0 4px' }}>
                <a href={p.source} target="_blank" rel="noreferrer" style={{ color: 'var(--text)' }}>
                  {p.title}
                </a>{' '}
                by {p.author} ·{' '}
                <a href={p.licenseUrl} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>
                  {p.license}
                </a>
              </p>
            ))}
          </div>
          <button
            className="btn danger block"
            onClick={() => {
              store.resetDemo();
              setSheet(null);
              toast('Demo data restored');
            }}
          >
            <Icon name="trash" size={17} /> Reset demo data
          </button>
        </Sheet>
      )}

      {reportOpen && <ReportSheet target="app" title="Report a problem" onClose={() => setReportOpen(false)} />}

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
            <input className="input" value={draftName} onChange={(e) => setDraftName(e.target.value)} maxLength={32} placeholder="Your name" />
          </label>
          <label className="field">
            <span>Bio</span>
            <textarea className="input" value={draftBio} onChange={(e) => setDraftBio(e.target.value)} maxLength={140} placeholder="Tell people what you make" />
          </label>
          <button
            className="btn primary block"
            disabled={!draftName.trim()}
            onClick={() => {
              store.updateMe({ name: draftName, bio: draftBio });
              setSheet(null);
              toast('Profile updated');
            }}
          >
            Save profile
          </button>
        </Sheet>
      )}
    </>
  );
}
