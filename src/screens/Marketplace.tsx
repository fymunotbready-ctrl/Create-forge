import { useMemo, useRef, useState } from 'react';
import { CATEGORIES, SCENES } from '../types';
import { avatarBg, compact, initials, money } from '../lib/format';
import { useStore } from '../lib/store';
import { useToast } from '../lib/toast';
import { Icon } from '../components/Icons';
import { Sheet } from '../components/Sheet';
import { ReportSheet } from '../components/ReportSheet';
import { CategoryPill, CreatorSheet, creationSearch } from '../components/CreationSheet';

interface Props {
  initialCategory: string;
  initialDetail?: string | null;
  onPlay: (id: string) => void;
}

export function Marketplace({ initialCategory, initialDetail, onPlay }: Props) {
  const store = useStore();
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(initialCategory || 'All');
  const [detailId, setDetailId] = useState<string | null>(initialDetail ?? null);
  const [creatorId, setCreatorId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [reportId, setReportId] = useState<string | null>(null);

  const results = useMemo(() => {
    const base = creationSearch(store.creations, query, category);
    return [...base].sort((a, b) => b.likes - a.likes);
  }, [store.creations, query, category]);

  const detail = detailId ? store.creations.find((c) => c.id === detailId) ?? null : null;
  const isMine = !!detail && detail.authorId === 'me';

  function unlock() {
    if (!detail) return;
    store.purchase(detail.id);
    toast('Added to your library');
  }

  return (
    <>
      <div className="scroll">
        <header className="topbar topbar-center">
          <button
            className="icon-btn"
            onClick={() => {
              setCategory('All');
              setQuery('');
            }}
            aria-label="Reset filters"
          >
            <Icon name="layers" size={18} />
          </button>
          <div className="wordmark">Market</div>
          <button className="icon-btn" onClick={() => searchRef.current?.focus()} aria-label="Search">
            <Icon name="search" size={18} />
          </button>
        </header>
        <div className="intro">
          <div className="label">Marketplace</div>
          <h1 className="display sm">
            Made by <em>people</em>
          </h1>
        </div>

        <div className="search">
          <Icon name="search" size={18} />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search creations, creators, moods"
            aria-label="Search marketplace"
          />
          {query && (
            <button onClick={() => setQuery('')} aria-label="Clear search">
              <Icon name="close" size={17} />
            </button>
          )}
        </div>

        <div className="chips" style={{ marginTop: 14 }}>
          {CATEGORIES.map((c) => (
            <button key={c} className={`chip ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>
              {c}
            </button>
          ))}
        </div>

        <div className="section-head" style={{ marginTop: 22 }}>
          <div>
            <div className="label">Original stories, games and experiences</div>
            <h2 className="h2">{category === 'All' ? 'Trending now' : category}</h2>
          </div>
          <span className="caption">{results.length} found</span>
        </div>

        {results.length === 0 ? (
          <div className="empty">
            <div className="big">🔍</div>
            <strong>No creations match</strong>
            <p>Try another word or clear the filters.</p>
            <button
              className="btn sm soft"
              onClick={() => {
                setQuery('');
                setCategory('All');
              }}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="grid2">
            {results.map((c) => {
              const liked = store.liked.includes(c.id);
              return (
                <div key={c.id} className="market-card" role="button" tabIndex={0} onClick={() => setDetailId(c.id)} onKeyDown={(e) => e.key === 'Enter' && setDetailId(c.id)}>
                  <div className="market-cover">
                    {c.cover ? (
                      <img src={c.cover} alt={c.title} loading="lazy" />
                    ) : (
                      <div style={{ width: '100%', height: '100%', background: (SCENES[c.scene] ?? SCENES.dusk).css, display: 'grid', placeItems: 'center', fontSize: 46 }}>
                        {c.items[0]?.emoji ?? '✨'}
                      </div>
                    )}
                    <div className="cover-top">
                      <CategoryPill category={c.category} className="pill glass" />
                    </div>
                    <button
                      className={`heart-btn ${liked ? 'liked' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        store.toggleLike(c.id);
                      }}
                      aria-label={liked ? 'Unlike' : 'Like'}
                    >
                      <Icon name={liked ? 'heartFill' : 'heart'} size={17} />
                    </button>
                  </div>
                  <div className="market-body">
                    <strong>{c.title}</strong>
                    <div className="meta-line">
                      <span>
                        <Icon name="heart" size={13} /> {compact(c.likes)}
                      </span>
                      <span>
                        <Icon name="eye" size={14} /> {compact(c.views)}
                      </span>
                    </div>
                    <div className="market-foot">
                      <span className="author-row" style={{ color: 'var(--muted)' }}>
                        <span className="avatar sm" style={{ width: 22, height: 22, fontSize: 9, background: avatarBg(c.authorColor) }}>
                          {initials(c.authorName)}
                        </span>
                        {c.authorId === 'me' ? 'You' : c.authorName.split(' ')[0]}
                      </span>
                      <span className={c.price > 0 ? 'price' : 'price free'}>{c.price > 0 ? money(c.price) : 'Free'}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {detail && !creatorId && (
        <Sheet onClose={() => setDetailId(null)}>
          <div className="detail-hero">
            {detail.cover ? (
              <img src={detail.cover} alt={detail.title} />
            ) : (
              <div className="hero-fallback" style={{ background: (SCENES[detail.scene] ?? SCENES.dusk).css }}>
                {detail.items[0]?.emoji ?? '✨'}
              </div>
            )}
            <div className="hero-shade" />
            <div className="detail-hero-top">
              <button className="glass-icon" onClick={() => setDetailId(null)} aria-label="Back">
                <Icon name="back" size={19} />
              </button>
              <div className="row" style={{ gap: 6 }}>
                <span className="pill glass">{detail.category}</span>
                <span className="pill glass">{detail.price > 0 ? money(detail.price) : 'Free'}</span>
              </div>
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <div className="label">{isMine ? 'Your creation' : `By ${detail.authorName}`}</div>
            <h2 className="display sm" style={{ marginTop: 4 }}>
              {detail.title}
            </h2>
            <p className="detail-desc">{detail.tagline || 'A hand-made creation.'}</p>
          </div>

          <div className="meta-row">
            <span>
              <Icon name="heart" size={14} /> {compact(detail.likes)}
            </span>
            <span>
              <Icon name="eye" size={15} /> {compact(detail.views)}
            </span>
            <span>
              <Icon name="dollar" size={14} /> {detail.sales} sold
            </span>
          </div>

          <div className="detail-card">
            <button className="author-btn" onClick={() => setCreatorId(detail.authorId)}>
              <span className="avatar" style={{ background: avatarBg(detail.authorColor) }}>
                {initials(detail.authorName)}
              </span>
              <span style={{ minWidth: 0, textAlign: 'left' }}>
                <strong>{detail.authorName}</strong>
                <span className="caption" style={{ display: 'block' }}>
                  {detail.authorId === 'me' ? 'You' : 'View creator'}
                </span>
              </span>
            </button>
            <span className="trail">
              <Icon name="chevron" size={16} />
            </span>
          </div>

          {detail.items.length > 0 && (
            <div className="detail-card col">
              <div className="label">Inside the scene · {detail.items.length}</div>
              <div className="cast-row">
                {detail.items.map((i) => (
                  <span key={i.id} className="cast-item">
                    <span className="cast-emoji" style={{ background: `${i.color}33` }}>
                      {i.emoji}
                    </span>
                    <span>{i.label.split(' ')[0]}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="detail-cta">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="h3">{detail.price > 0 ? money(detail.price) : 'Free'}</div>
              <div className="caption">
                {detail.price > 0 ? 'One-time unlock · yours forever' : 'Free to play and remix'}
              </div>
            </div>
            {store.owns(detail) ? (
              <button className="btn primary sm" onClick={() => onPlay(detail.id)}>
                <Icon name="play" size={15} /> Play now
              </button>
            ) : (
              <button className="btn primary sm" onClick={unlock}>
                <Icon name="bolt" size={15} /> Unlock
              </button>
            )}
          </div>

          <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
            <button
              className={`btn soft sm ${store.liked.includes(detail.id) ? 'active' : ''}`}
              onClick={() => store.toggleLike(detail.id)}
              style={{ flex: 'none', color: store.liked.includes(detail.id) ? 'var(--pink)' : 'var(--text)' }}
            >
              <Icon name={store.liked.includes(detail.id) ? 'heartFill' : 'heart'} size={17} />
              {compact(detail.likes)}
            </button>
            <button className="btn ghost sm" onClick={() => toast('Share link copied')}>
              <Icon name="share" size={16} /> Share
            </button>
            {isMine ? (
              <button className="btn ghost sm" onClick={() => { setDetailId(null); toast('Open it from My Projects to edit'); }}>
                <Icon name="pencil" size={16} /> Yours
              </button>
            ) : (
              <button className="btn ghost sm" onClick={() => setReportId(detail.id)}>
                <Icon name="bolt" size={16} /> Report
              </button>
            )}
          </div>
          <p className="caption center" style={{ marginTop: 16, color: 'var(--faint)' }}>
            100% human-made · no AI generated content
          </p>
        </Sheet>
      )}

      {reportId && <ReportSheet target={`creation:${reportId}`} title="Report this creation" onClose={() => setReportId(null)} />}

      {creatorId && (
        <div className="sheet-backdrop" onClick={() => setCreatorId(null)} role="dialog" aria-modal="true">
          <CreatorSheet
            authorId={creatorId}
            onClose={() => setCreatorId(null)}
            onOpen={(id) => {
              setCreatorId(null);
              setDetailId(id);
            }}
            onPlay={(id) => {
              setCreatorId(null);
              setDetailId(null);
              onPlay(id);
            }}
          />
        </div>
      )}
    </>
  );
}
