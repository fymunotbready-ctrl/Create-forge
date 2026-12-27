import { useMemo, useState } from 'react';
import { CATEGORIES, SCENES, type Creation } from '../types';
import { avatarBg, compact, initials, money, timeAgo } from '../lib/format';
import { useStore } from '../lib/store';
import { useToast } from '../lib/toast';
import { Icon } from '../components/Icons';

interface Props {
  onPlay: (id: string) => void;
  onOpenCreator: (authorId: string) => void;
  onGoMarket: (category: string) => void;
  onGoProfile: () => void;
}

export function Discover({ onPlay, onOpenCreator, onGoMarket, onGoProfile }: Props) {
  const store = useStore();
  const { toast } = useToast();
  const [category, setCategory] = useState('All');
  const [deckIdx, setDeckIdx] = useState(0);

  const published = useMemo(() => store.creations.filter((c) => c.published), [store.creations]);
  const hero = useMemo(
    () => published.find((c) => c.featured) ?? [...published].sort((a, b) => b.likes - a.likes)[0],
    [published],
  );
  const deck = useMemo(() => [...published].sort((a, b) => b.likes - a.likes).slice(0, 5), [published]);
  const deckActive = Math.min(deckIdx, Math.max(0, deck.length - 1));
  const deckCard = deck[deckActive];
  const fresh = useMemo(
    () =>
      published
        .filter((c) => (category === 'All' ? true : c.category === category))
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 8),
    [published, category],
  );
  const creators = useMemo(() => {
    const map = new Map<string, { id: string; name: string; color: string; likes: number }>();
    published.forEach((c) => {
      const cur = map.get(c.authorId);
      if (cur) cur.likes += c.likes;
      else map.set(c.authorId, { id: c.authorId, name: c.authorName, color: c.authorColor, likes: c.likes });
    });
    return [...map.values()].sort((a, b) => b.likes - a.likes).slice(0, 8);
  }, [published]);

  const hour = new Date().getHours();
  const greeting = hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = store.name.split(' ')[0];

  function openCreation(c: Creation) {
    if (store.owns(c)) onPlay(c.id);
    else store.purchase(c.id);
  }

  function cta(c: Creation) {
    if (store.owns(c)) return 'Play now';
    return c.price > 0 ? `Unlock ${money(c.price)}` : 'Play free';
  }

  return (
    <div className="scroll">
      <header className="topbar topbar-center">
        <button className="avatar-btn" style={{ background: avatarBg('#7C5CFF') }} onClick={onGoProfile} aria-label="Your profile">
          {initials(store.name)}
        </button>
        <div className="wordmark">CreateForge</div>
        <button className="icon-btn badge-dot" onClick={() => toast("You're all caught up")} aria-label="Notifications">
          <Icon name="bell" size={19} />
        </button>
      </header>

      <div className="intro">
        <div className="label">
          {greeting}, {firstName}
        </div>
        <h1 className="display">
          What will you <em>forge</em> today?
        </h1>
      </div>

      {hero && (
        <article className="hero-card">
          {hero.cover ? (
            <img src={hero.cover} alt={hero.title} />
          ) : (
            <div className="hero-fallback" style={{ background: (SCENES[hero.scene] ?? SCENES.dusk).css }} />
          )}
          <div className="hero-shade" />
          <div className="hero-top">
            <span className="pill glass">
              <Icon name="sparkle" size={13} /> Featured · {hero.category}
            </span>
            <button
              className="glass-icon"
              style={{ color: store.liked.includes(hero.id) ? '#FF5C7A' : '#fff' }}
              onClick={(e) => {
                e.stopPropagation();
                store.toggleLike(hero.id);
              }}
              aria-label="Like"
            >
              <Icon name={store.liked.includes(hero.id) ? 'heartFill' : 'heart'} size={18} />
            </button>
          </div>
          <div className="hero-info">
            <button className="hero-by" onClick={() => onOpenCreator(hero.authorId)}>
              <span className="avatar sm" style={{ background: avatarBg(hero.authorColor) }}>
                {initials(hero.authorName)}
              </span>
              {hero.authorName}
              <span className="dim">· {timeAgo(hero.updatedAt)}</span>
            </button>
            <h2 className="hero-title">{hero.title}</h2>
            <p className="hero-tag">{hero.tagline}</p>
            <div className="hero-foot">
              <div className="hero-stats">
                <span className="pill glass">{hero.price > 0 ? money(hero.price) : 'Free'}</span>
                <span className="pill glass">
                  <Icon name="heartFill" size={12} /> {compact(hero.likes)}
                </span>
                <span className="pill glass">
                  <Icon name="eye" size={13} /> {compact(hero.views)}
                </span>
              </div>
              <button className="play-fab" onClick={() => openCreation(hero)} aria-label={cta(hero)}>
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
              <div className="label">Spotlight</div>
              <h2 className="h2">This week’s stack</h2>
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
                    <span className="deck-fallback" style={{ background: (SCENES[c.scene] ?? SCENES.dusk).css }}>
                      {c.items[0]?.emoji ?? '✨'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="deck-info">
            <div className="h3">{deckCard.title}</div>
            <div className="caption">
              {deckCard.category} · by {deckCard.authorId === 'me' ? 'You' : deckCard.authorName} ·{' '}
              {deckCard.price > 0 ? money(deckCard.price) : 'Free'}
            </div>
            <div className="deck-actions">
              <button
                className="icon-btn"
                style={{ color: store.liked.includes(deckCard.id) ? '#FF5C7A' : undefined }}
                onClick={() => store.toggleLike(deckCard.id)}
                aria-label="Like"
              >
                <Icon name={store.liked.includes(deckCard.id) ? 'heartFill' : 'heart'} size={18} />
              </button>
              <button className="btn primary sm" onClick={() => openCreation(deckCard)}>
                <Icon name={store.owns(deckCard) ? 'play' : 'bolt'} size={15} /> {cta(deckCard)}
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
            Market <Icon name="chevron" size={13} />
          </button>
        </div>
        {fresh.length === 0 ? (
          <div className="empty">
            <strong>Nothing here yet</strong>
            <p>Pick another mood, or publish the first one.</p>
          </div>
        ) : (
          <div className="hscroll">
            {fresh.map((c) => (
              <button key={c.id} className="poster" onClick={() => (store.owns(c) ? onPlay(c.id) : onGoMarket(c.category))}>
                <span className="poster-img">
                  {c.cover ? (
                    <img src={c.cover} alt="" loading="lazy" />
                  ) : (
                    <span className="poster-fallback" style={{ background: (SCENES[c.scene] ?? SCENES.dusk).css }}>
                      {c.items[0]?.emoji ?? '✨'}
                    </span>
                  )}
                  <span className="pill glass poster-price">{c.price > 0 ? money(c.price) : 'Free'}</span>
                </span>
                <span className="poster-title">{c.title}</span>
                <span className="poster-sub">
                  {c.category} · {c.authorId === 'me' ? 'You' : c.authorName.split(' ')[0]}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <div className="label">People behind the work</div>
            <h2 className="h2">Handpicked creators</h2>
          </div>
        </div>
        <div className="creator-row">
          {creators.map((cr) => (
            <button key={cr.id} className="creator-pill" onClick={() => onOpenCreator(cr.id)}>
              <span className="avatar" style={{ background: avatarBg(cr.color) }}>
                {initials(cr.name)}
              </span>
              <span>{cr.id === 'me' ? 'You' : cr.name.split(' ')[0]}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="section">
        <div className="banner">
          <div className="banner-ico">
            <Icon name="studio" size={22} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="h3">Made by people, not prompts</div>
            <div className="caption" style={{ marginTop: 3 }}>
              Every creation here is hand-built. Open the studio and make yours.
            </div>
          </div>
          <button className="icon-btn sm" onClick={() => onGoProfile()} aria-label="Your studio">
            <Icon name="chevron" size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
