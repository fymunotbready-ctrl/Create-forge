import { CATEGORIES, SCENES, type Creation } from '../types';
import { avatarBg, compact, initials, money } from '../lib/format';
import { useStore } from '../lib/store';
import { Icon } from './Icons';

export function CategoryPill({ category, className = 'pill accent' }: { category: string; className?: string }) {
  return <span className={className}>{category}</span>;
}

interface CreatorSheetProps {
  authorId: string;
  onClose: () => void;
  onOpen: (creationId: string) => void;
  onPlay: (creationId: string) => void;
}

export function CreatorSheet({ authorId, onClose, onOpen, onPlay }: CreatorSheetProps) {
  const store = useStore();
  const works = store.creations.filter((c) => c.authorId === authorId && c.published);
  const first = works[0] ?? store.creations.find((c) => c.authorId === authorId);
  const name = first?.authorName ?? 'Creator';
  const color = first?.authorColor ?? '#7C5CFF';
  const isMe = authorId === 'me';
  const following = store.following.includes(authorId);

  return (
    <div className="sheet" onClick={(e) => e.stopPropagation()}>
      <div className="sheet-grip" />
      <div className="sheet-head">
        <div className="row">
          <div className="avatar lg" style={{ background: avatarBg(color) }}>
            {initials(name)}
          </div>
          <div>
            <div className="h2">{name}</div>
            <div className="caption" style={{ marginTop: 3 }}>
              {works.length} published {works.length === 1 ? 'creation' : 'creations'}
            </div>
          </div>
        </div>
        <button className="icon-btn sm plain" onClick={onClose} aria-label="Close">
          <Icon name="close" size={19} />
        </button>
      </div>
      {!isMe && (
        <button className={`btn sm block ${following ? 'soft' : 'primary'}`} onClick={() => store.toggleFollow(authorId)}>
          {following ? (
            <>
              <Icon name="check" size={16} /> Following
            </>
          ) : (
            <>
              <Icon name="plus" size={16} /> Follow creator
            </>
          )}
        </button>
      )}
      <div className="caption" style={{ margin: '18px 0 10px' }}>
        WORKS
      </div>
      {works.length === 0 && <div className="empty">No published creations yet.</div>}
      <div className="stack-sm">
        {works.map((c) => (
          <button key={c.id} className="feed-card" onClick={() => onOpen(c.id)}>
            {c.cover ? (
              <img className="feed-thumb" src={c.cover} alt="" />
            ) : (
              <div className="feed-thumb grad" style={{ background: (SCENES[c.scene] ?? SCENES.dusk).css }}>
                {c.items[0]?.emoji ?? '✨'}
              </div>
            )}
            <div className="feed-body">
              <strong>{c.title}</strong>
              <p>{c.tagline}</p>
              <div className="meta-line">
                <span>{c.category}</span>
                <span>{compact(c.likes)} likes</span>
                <span className={c.price > 0 ? 'price' : 'price free'}>{c.price > 0 ? money(c.price) : 'Free'}</span>
              </div>
            </div>
            {store.owns(c) && (
              <span
                className="icon-btn sm"
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  onPlay(c.id);
                }}
              >
                <Icon name="play" size={16} />
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

export function creationSearch(creations: Creation[], q: string, category: string): Creation[] {
  const needle = q.trim().toLowerCase();
  return creations.filter((c) => {
    if (!c.published) return false;
    if (category !== 'All' && c.category !== category) return false;
    if (!needle) return true;
    return (
      c.title.toLowerCase().includes(needle) ||
      c.tagline.toLowerCase().includes(needle) ||
      c.authorName.toLowerCase().includes(needle) ||
      c.category.toLowerCase().includes(needle)
    );
  });
}

export const ALL_CATEGORIES = CATEGORIES;
