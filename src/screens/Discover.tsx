import { useMemo, useState } from 'react';
import { CATEGORIES, KIND_LABEL, coverFor, type Creation } from '../types';
import { avatarBg, compact, initials, timeAgo } from '../lib/format';
import { useStore } from '../lib/store';
import { useToast } from '../lib/toast';
import { Icon } from '../components/Icons';

interface Props {
  onPlay: (id: string) => void;
  onOpenCreator: (authorId: string) => void;
  onGoMarket: (category: string) => void;
  onGoProfile: () => void;
  onGoUpload: () => void;
}

export function Discover({ onPlay, onOpenCreator, onGoMarket, onGoProfile, onGoUpload }: Props) {
  const store = useStore();
  const { toast } = useToast();
  const [category, setCategory] = useState('All');
  const [deckIdx, setDeckIdx] = useState(0);

  const published = useMemo(() => store.creations.filter((c) => c.status === 'published'), [store.creations]);
  const hero = useMemo(() => published.find((c) => c.cover) ?? published[0], [published]);
  const deck = useMemo(
    () => [...published].sort((a, b) => b.likes - a.likes).slice(0, 5),
    [published],
  );
  const deckActive = Math.min(deckIdx, Math.max(0, deck.length - 1));
  const deckCard = deck[deckActive];
  const fresh = useMemo(
    () =>
      published
        .filter((c) => (category === 'All' ? true : c.category === category))
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 10),
    [published, category],
  );
  const creators = useMemo(() => {
    const map = new Map<string, { id: string; name: string; color: string; likes: number }>();
    published.forEach((c) => {
      const cur = map.get(c.authorId);
      if (cur) cur.likes += c.likes;
      else map.set(c.authorId, { id: c.authorId, name: c.authorName, color: c.authorColor, likes: c.likes });
    });
    return [...map.values()].sort((a, b) => b.likes - a.likes).slice(0, 10);
  }, [published]);

  const hour = new Date().getHours();
  const greeting = hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const me = store.profile;
  const firstName = me?.name ? me.name.split(' ')[0] : 'there';

  async function like(c: Creation) {
    if (!store.user) {
      store.promptAuth('Like this work', () => store.toggleLike(c.id));
      return;
    }
    try {
      await store.toggleLike(c.id);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not like this yet');
    }
  }

  return (
    <div className="scroll">
      <header className="topbar topbar-center">
        {store.user && me ? (
          <button className="avatar-btn" style={{ background: avatarBg(me.color) }} onClick={onGoProfile} aria-label="Your profile">
            {initials(me.name)}
          </button>
        ) : (
          <div className="row" style={{ gap: 6 }}>
            <a className="pill accent" href="/login" style={{ height: 38, padding: '0 14px' }}>Log in</a>
            <a className="btn primary sm" href="/signup" style={{ height: 38, padding: '0 14px', flex: 'none' }}>Join</a>
          </div>
        )}
        <div className="wordmark">CreateForge</div>
        <button className="icon-btn accent" onClick={onGoUpload} aria-label="Upload work">
          <Icon name="plus" size={21} />
        </button>
      </header>

      <div className="intro">
        <div className="label">
          {greeting}, {firstName}
        </div>
        <h1 className="display">
          What did you <em style={{ color: 'var(--pink)' }}>make</em> today?
        </h1>
      </div>

      {store.error && (
        <div className="empty" style={{ marginTop: 12, padding: '16px 22px' }}>
          <strong>Could not load the feed</strong>
          <p>{store.error}</p>
          <button className="btn primary sm" onClick={() => store.refresh()}>
            Try again
          </button>
        </div>
      )}

      {!hero && (
        <div className="empty" style={{ padding: '34px 22px' }}>
          <div className="big"><Icon name="layers" size={34} /></div>
          <strong>The first work goes here</strong>
          <p>Be the first to share something you made. Art, writing, music, games — anything human-made.</p>
          <button className="btn primary sm" onClick={onGoUpload}>
            <Icon name="plus" size={16} /> Upload your work
          </button>
        </div>
      )}

      {hero && (
        <article className="hero-card" role="button" tabIndex={0} onClick={() => onPlay(hero.id)} onKeyDown={(e) => e.key === 'Enter' && onPlay(hero.id)}>
          {hero.cover ? (
            <img src={hero.cover} alt={hero.title} />
          ) : (
            <div className="hero-fallback" style={{ background: coverFor(hero) }}>
              <Icon name="layers" size={64} />
            </div>
          )}
          <div className="hero-shade" />
          <div className="hero-top">
            <span className="pill glass">
              <Icon name="layers" size={13} /> New · {hero.category}
            </span>
            <button
              className="glass-icon"
              style={{ color: store.liked.includes(hero.id) ? '#FF5C7A' : '#fff' }}
              onClick={(e) => {
                e.stopPropagation();
                like(hero);
              }}
              aria-label="Like"
            >
              <Icon name={store.liked.includes(hero.id) ? 'heartFill' : 'heart'} size={18} />
            </button>
          </div>
          <div className="hero-info">
            <button className="hero-by" onClick={(e) => { e.stopPropagation(); onOpenCreator(hero.authorId); }}>
              <span className="avatar sm" style={{ background: avatarBg(hero.authorColor) }}>
                {initials(hero.authorName)}
              </span>
              {hero.authorId === store.user?.sub ? 'You' : hero.authorName}
              <span className="dim">· {timeAgo(hero.updatedAt)}</span>
            </button>
            <h2 className="hero-title">{hero.title}</h2>
            <p className="hero-tag">{hero.tagline || `${KIND_LABEL[hero.kind]} · human-made`}</p>
            <div className="hero-foot">
              <div className="hero-stats">
                <span className="pill glass">{KIND_LABEL[hero.kind]}</span>
                <span className="pill glass">
                  <Icon name="heartFill" size={12} /> {compact(hero.likes)}
                </span>
                <span className="pill glass">
                  <Icon name="eye" size={13} /> {compact(hero.views)}
                </span>
              </div>
              <button className="play-fab" onClick={(e) => { e.stopPropagation(); onPlay(hero.id); }} aria-label={`Open ${hero.title}`}>
                <Icon name="play" size={20} />
              </button>
            </div>
          </div>
        </article>
      )}

      <div className="chips" style={{ marginTop: 18 }}>
        {CATEGORIES.map((c) => (
          <button key={c} className={`chip ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>
            {c}
          </button>
        ))}
      </div>

      {deckCard && (
        <section className="section">
          <div className="section-head">
            <div>
              <div className="label">Loved by people</div>
              <h2 className="h2">Most liked this week</h2>
            </div>
            <span className="caption">
              {deckActive + 1} / {deck.length}
            </span>
          </div>
          <div className="deck">
            {deck.map((c, i) => {
              const n = deck.length;
              const rel = (i - deckActive + n) % n;
              const k = rel <= n / 2 ? rel : rel - n;
              const active = rel === 0;
              return (
                <button
                  key={c.id}
                  className={`deck-card ${active ? 'active' : ''}`}
                  style={{
                    transform: `translate(${k * 56}px, ${Math.abs(k) * 10}px) rotate(${k * 6}deg) scale(${1 - Math.abs(k) * 0.05})`,
                    zIndex: 10 - Math.abs(k),
                  }}
                  onClick={() => setDeckIdx(i)}
                  aria-label={active ? c.title : `Show ${c.title}`}
                >
                  {c.cover ? (
                    <img src={c.cover} alt="" />
                  ) : (
                    <span className="deck-fallback" style={{ background: coverFor(c) }}>
                      <Icon name="layers" size={52} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="deck-info">
            <div className="h3">{deckCard.title}</div>
            <div className="caption">
              {deckCard.category} · by {deckCard.authorId === store.user?.sub ? 'You' : deckCard.authorName} · {KIND_LABEL[deckCard.kind]}
            </div>
            <div className="deck-actions">
              <button
                className="icon-btn"
                style={{ color: store.liked.includes(deckCard.id) ? '#FF5C7A' : undefined }}
                onClick={() => like(deckCard)}
                aria-label="Like"
              >
                <Icon name={store.liked.includes(deckCard.id) ? 'heartFill' : 'heart'} size={18} />
              </button>
              <button className="btn primary sm" onClick={() => onPlay(deckCard.id)}>
                <Icon name="play" size={15} /> Open
              </button>
              <button className="icon-btn" onClick={() => onOpenCreator(deckCard.authorId)} aria-label="View creator">
                <Icon name="user" size={18} />
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <div>
            <div className="label">Just added</div>
            <h2 className="h2">Fresh from the forge</h2>
          </div>
          <button className="link" onClick={() => onGoMarket('All')}>
            Explore <Icon name="chevron" size={13} />
          </button>
        </div>
        {fresh.length === 0 ? (
          <div className="empty">
            <strong>Nothing here yet</strong>
            <p>{category === 'All' ? 'Publish the first work.' : `No ${category} work yet. Pick another mood.`}</p>
          </div>
        ) : (
          <div className="hscroll">
            {fresh.map((c) => (
              <button key={c.id} className="poster" onClick={() => onPlay(c.id)}>
                <span className="poster-img">
                  {c.cover ? (
                    <img src={c.cover} alt="" loading="lazy" />
                  ) : (
                    <span className="poster-fallback" style={{ background: coverFor(c) }}>
                      <Icon name="layers" size={44} />
                    </span>
                  )}
                  <span className="pill glass poster-price">{KIND_LABEL[c.kind]}</span>
                </span>
                <span className="poster-title">{c.title}</span>
                <span className="poster-sub">
                  {c.category} · {c.authorId === store.user?.sub ? 'You' : c.authorName.split(' ')[0]}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {creators.length > 0 && (
        <section className="section">
          <div className="section-head">
            <div>
              <div className="label">People behind the work</div>
              <h2 className="h2">Creators to follow</h2>
            </div>
          </div>
          <div className="creator-row">
            {creators.map((cr) => (
              <button key={cr.id} className="creator-pill" onClick={() => onOpenCreator(cr.id)}>
                <span className="avatar" style={{ background: avatarBg(cr.color) }}>
                  {initials(cr.name)}
                </span>
                <span>{cr.id === store.user?.sub ? 'You' : cr.name.split(' ')[0]}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="section">
        <div className="banner" style={{ background: 'var(--card)', border: '1px solid var(--line)' }}>
          <div className="banner-ico" style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}>
            <Icon name="plus" size={20} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="h3">Share what you make</div>
            <div className="caption" style={{ marginTop: 3 }}>
              Upload art, stories, games, music and more. Every work is declared human-made.
            </div>
          </div>
          <button className="btn primary sm" onClick={onGoUpload} style={{ flex: 'none' }}>
            Upload
          </button>
        </div>
      </div>
    </div>
  );
}
