import { useMemo, useRef, useState } from 'react';
import { useInfinite } from '../lib/useInfinite';
import { CATEGORIES, KIND_LABEL, coverFor, type Creation } from '../types';
import { avatarBg, compact, initials, usd } from '../lib/format';
import { api } from '../lib/api';
import { useStore } from '../lib/store';
import { useToast } from '../lib/toast';
import { Icon } from '../components/Icons';
import { Sheet } from '../components/Sheet';
import { ReportSheet } from '../components/ReportSheet';
import { ChatSheet } from '../components/ChatSheet';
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
  const [reportId, setReportId] = useState<string | null>(null);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [chatConvId, setChatConvId] = useState<string | null>(null);
  const [chatOrderId, setChatOrderId] = useState<string | null>(null);
  const [chatIsSeller, setChatIsSeller] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const base = creationSearch(store.creations, query, category);
    return [...base].sort((a, b) => b.likes - a.likes);
  }, [store.creations, query, category]);

  const { visible: visibleResults, hasMore, sentinelRef } = useInfinite(results, 12);

  const detail = detailId ? store.creations.find((c) => c.id === detailId && c.status === 'published') ?? null : null;
  const isMine = !!detail && detail.authorId === store.user?.sub;
  const bought = !!detail && store.purchased.includes(detail.id);

  async function messageSeller(work: Creation) {
    if (!store.user) {
      store.promptAuth('Message the seller', () => messageSeller(work));
      return;
    }
    try {
      const r = await api<{ conversation: { id: string } }>('/api/conversations', {
        method: 'POST',
        body: JSON.stringify({ workId: work.id }),
      });
      if (!r.conversation?.id) throw new Error('Could not open chat.');
      setChatConvId(r.conversation.id);
      setChatOrderId(null);
      setChatIsSeller(false);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not open chat. Try again.');
    }
  }

  async function buy(work: Creation) {
    if (!store.user) {
      store.promptAuth('Buy this work', () => buy(work));
      return;
    }
    if (buyingId) return;
    setBuyingId(work.id);
    try {
      const r = await api<{ order: { id: string }; conversationId: string }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({ workId: work.id }),
      });
      if (!r.conversationId) throw new Error('Could not start order.');
      setChatConvId(r.conversationId);
      setChatOrderId(r.order?.id || null);
      setChatIsSeller(false);
      toast('Order started. Chat with the seller to arrange payment.');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not start order. Try again.');
    } finally {
      setBuyingId(null);
    }
  }

  async function like(id: string) {
    if (!store.user) {
      store.promptAuth('Like this work', () => store.toggleLike(id));
      return;
    }
    try {
      await store.toggleLike(id);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not like this yet');
    }
  }

  async function share(id: string) {
    const link = `${location.origin}/?work=${id}`;
    try {
      if (navigator.share) await navigator.share({ title: detail?.title || 'CreateForge', url: link });
      else {
        await navigator.clipboard.writeText(link);
        toast('Link copied');
      }
    } catch {
      /* closed */
    }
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
          <div className="wordmark">Explore</div>
          <button className="icon-btn" onClick={() => searchRef.current?.focus()} aria-label="Search">
            <Icon name="search" size={18} />
          </button>
        </header>
        <div className="intro">
          <div className="label">Explore</div>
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
            placeholder="Search works, creators, categories"
            aria-label="Search works"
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
            <div className="label">Art, stories, games, music and more</div>
            <h2 className="h2">{category === 'All' ? 'Latest' : category}</h2>
          </div>
          <span className="caption">{results.length} found</span>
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

        {results.length === 0 ? (
          <div className="empty">
            <div className="big"><Icon name="search" size={32} /></div>
            <strong>No works match</strong>
            <p>{store.creations.some((c) => c.status === 'published') ? 'Try another word or clear the filters.' : 'Nothing has been published yet.'}</p>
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
            {visibleResults.map((c) => {
              const liked = store.liked.includes(c.id);
              return (
                <div key={c.id} className="market-card" role="button" tabIndex={0} onClick={() => setDetailId(c.id)} onKeyDown={(e) => e.key === 'Enter' && setDetailId(c.id)}>
                  <div className="market-cover">
                    {c.cover ? (
                      <img src={c.cover} alt={c.title} loading="lazy" />
                    ) : (
                      <div style={{ width: '100%', height: '100%', background: coverFor(c), display: 'grid', placeItems: 'center', color: 'rgba(255,255,255,0.5)' }}>
                        <Icon name="layers" size={44} />
                      </div>
                    )}
                    <div className="cover-top">
                      <CategoryPill category={c.category} className="pill glass" />
                    </div>
                    <button
                      className={`heart-btn ${liked ? 'liked' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        like(c.id);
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
                      <span className="author-row">
                        <span className="avatar sm" style={{ width: 22, height: 22, fontSize: 9, background: avatarBg(c.authorColor) }}>
                          {initials(c.authorName)}
                        </span>
                        {c.authorId === store.user?.sub ? 'You' : c.authorName.split(' ')[0]}
                      </span>
                      <span className="price">{c.priceCents > 0 ? usd(c.priceCents) : KIND_LABEL[c.kind]}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {results.length > 0 && hasMore && <div ref={sentinelRef} className="load-more" aria-hidden="true" />}
      </div>

      {detail && !creatorId && (
        <Sheet onClose={() => setDetailId(null)}>
          <div className="detail-hero">
            {detail.cover ? (
              <img src={detail.cover} alt={detail.title} />
            ) : (
              <div className="hero-fallback" style={{ background: coverFor(detail), color: 'rgba(255,255,255,0.55)' }}>
                <Icon name="layers" size={72} />
              </div>
            )}
            <div className="hero-shade" />
            <div className="detail-hero-top">
              <button className="glass-icon" onClick={() => setDetailId(null)} aria-label="Back">
                <Icon name="back" size={19} />
              </button>
              <div className="row" style={{ gap: 6 }}>
                <span className="pill glass">{detail.category}</span>
                <span className="pill glass">{KIND_LABEL[detail.kind]}</span>
              </div>
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <div className="label">{isMine ? 'Your work' : `By ${detail.authorName}`}</div>
            <h2 className="display sm" style={{ marginTop: 4 }}>
              {detail.title}
            </h2>
            <p className="detail-desc">{detail.tagline || 'A human-made work.'}</p>
          </div>

          <div className="meta-row">
            <span>
              <Icon name="heart" size={14} /> {compact(detail.likes)} likes
            </span>
            <span>
              <Icon name="eye" size={15} /> {compact(detail.views)} views
            </span>
            {detail.fileSize > 0 && (
              <span>
                <Icon name="layers" size={14} /> {(detail.fileSize / (1024 * 1024)).toFixed(1)} MB
              </span>
            )}
          </div>

          <div className="detail-card">
            <button className="author-btn" onClick={() => setCreatorId(detail.authorId)}>
              <span className="avatar" style={{ background: avatarBg(detail.authorColor) }}>
                {initials(detail.authorName)}
              </span>
              <span style={{ minWidth: 0, textAlign: 'left' }}>
                <strong>{detail.authorName}</strong>
                <span className="caption" style={{ display: 'block' }}>
                  {isMine ? 'You' : 'View creator'}
                </span>
              </span>
            </button>
            <span className="trail">
              <Icon name="chevron" size={16} />
            </span>
          </div>

          <div className="detail-cta">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="h3">{detail.priceCents > 0 ? usd(detail.priceCents) : KIND_LABEL[detail.kind]}</div>
              <div className="caption">
                {detail.priceCents > 0
                  ? bought
                    ? 'Purchased · yours to open and download'
                    : isMine
                      ? 'Your price · buyers pay you directly'
                      : 'Buy from the creator · pay directly (eSewa, Khalti, bank)'
                  : 'Free to open · made by a person'}
              </div>
            </div>
            {detail.priceCents > 0 && !isMine && !bought ? (
              <button className="btn primary sm" onClick={() => buy(detail)} disabled={buyingId === detail.id}>
                <Icon name="dollar" size={15} /> {buyingId === detail.id ? 'Opening…' : `Buy · ${usd(detail.priceCents)}`}
              </button>
            ) : (
              <button className="btn primary sm" onClick={() => onPlay(detail.id)}>
                <Icon name="play" size={15} /> Open
              </button>
            )}
            {!isMine && (
              <button className="btn soft sm" onClick={() => messageSeller(detail)}>
                Message
              </button>
            )}
          </div>

          <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
            <button
              className={`btn soft sm ${store.liked.includes(detail.id) ? 'active' : ''}`}
              onClick={() => like(detail.id)}
              style={{ flex: 'none', color: store.liked.includes(detail.id) ? 'var(--pink)' : 'var(--text)' }}
            >
              <Icon name={store.liked.includes(detail.id) ? 'heartFill' : 'heart'} size={17} />
              {compact(detail.likes)}
            </button>
            <button className="btn ghost sm" onClick={() => share(detail.id)}>
              <Icon name="share" size={16} /> Share
            </button>
            {!isMine && (
              <button className="btn ghost sm" onClick={() => setReportId(detail.id)}>
                <Icon name="bolt" size={16} /> Report
              </button>
            )}
          </div>
          <p className="caption center" style={{ marginTop: 16, color: 'var(--faint)' }}>
            Human-made only · no AI-generated content
          </p>
        </Sheet>
      )}

      {reportId && <ReportSheet target={`creation:${reportId}`} title="Report this work" onClose={() => setReportId(null)} />}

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
