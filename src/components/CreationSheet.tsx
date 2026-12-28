import { useEffect, useState } from 'react';
import { CATEGORIES, KIND_LABEL, coverFor, type Creation, type CreatorProfile } from '../types';
import { avatarBg, compact, initials } from '../lib/format';
import { useStore } from '../lib/store';
import { useToast } from '../lib/toast';
import { api } from '../lib/api';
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
  const { toast } = useToast();
  const [profile, setProfile] = useState<CreatorProfile | null>(null);
  const [works, setWorks] = useState<Creation[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const isMe = store.user?.sub === authorId;
  const following = store.following.includes(authorId);

  useEffect(() => {
    let alive = true;
    api<{ profile: CreatorProfile; works: Creation[] }>(`/api/creators/${encodeURIComponent(authorId)}`)
      .then((r) => {
        if (!alive) return;
        setProfile(r.profile);
        setWorks(r.works);
      })
      .catch((e) => alive && setErr(e instanceof Error ? e.message : 'Could not load this creator.'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [authorId]);

  async function follow() {
    if (!store.user) {
      store.promptAuth('Follow this creator', () => store.toggleFollow(authorId));
      return;
    }
    try {
      await store.toggleFollow(authorId);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not follow right now');
    }
  }

  if (loading) {
    return (
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        <div className="caption center" style={{ padding: 24 }}>Loading creator…</div>
      </div>
    );
  }

  if (err || !profile) {
    return (
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        <div className="empty"><strong>Creator not found</strong><p>{err || 'This profile is not available.'}</p></div>
      </div>
    );
  }

  const name = profile.name || 'Creator';
  const followers = profile.followers;

  return (
    <div className="sheet" onClick={(e) => e.stopPropagation()}>
      <div className="sheet-grip" />
      <div className="sheet-head">
        <div className="row">
          <div className="avatar lg" style={{ background: avatarBg(profile.color) }}>
            {initials(name)}
          </div>
          <div>
            <div className="h2">{name}</div>
            {profile.username && <div className="caption" style={{ marginTop: 2 }}>@{profile.username}</div>}
            <div className="caption" style={{ marginTop: 3 }}>
              {compact(Math.max(0, followers))} {followers === 1 ? 'follower' : 'followers'} · {works.length} {works.length === 1 ? 'work' : 'works'}
            </div>
          </div>
        </div>
        <button className="icon-btn sm plain" onClick={onClose} aria-label="Close">
          <Icon name="close" size={19} />
        </button>
      </div>
      {profile.bio && <p className="muted" style={{ fontSize: 14, lineHeight: 1.45, marginBottom: 12 }}>{profile.bio}</p>}
      {!isMe && (
        <button className={`btn sm block ${following ? 'soft' : 'primary'}`} onClick={follow}>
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
      {works.length === 0 && <div className="empty"><strong>Nothing published yet</strong><p>This creator has no public work now.</p></div>}
      <div className="stack-sm">
        {works.map((c) => (
          <button key={c.id} className="feed-card" onClick={() => onOpen(c.id)}>
            {c.cover ? (
              <img className="feed-thumb" src={c.cover} alt="" />
            ) : (
              <div className="feed-thumb grad" style={{ background: coverFor(c) }}>
                <Icon name="layers" size={22} />
              </div>
            )}
            <div className="feed-body">
              <strong>{c.title}</strong>
              <p>{c.tagline || KIND_LABEL[c.kind]}</p>
              <div className="meta-line">
                <span>{c.category}</span>
                <span>{compact(c.likes)} likes</span>
                <span>{compact(c.views)} views</span>
              </div>
            </div>
            <span
              className="icon-btn sm"
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onPlay(c.id);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.stopPropagation();
                  onPlay(c.id);
                }
              }}
              aria-label={`Open ${c.title}`}
            >
              <Icon name="play" size={16} />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function creationSearch(creations: Creation[], q: string, category: string): Creation[] {
  const needle = q.trim().toLowerCase();
  return creations.filter((c) => {
    if (c.status !== 'published') return false;
    if (category !== 'All' && c.category !== category) return false;
    if (!needle) return true;
    return (
      c.title.toLowerCase().includes(needle) ||
      c.tagline.toLowerCase().includes(needle) ||
      c.authorName.toLowerCase().includes(needle) ||
      c.category.toLowerCase().includes(needle) ||
      KIND_LABEL[c.kind].toLowerCase().includes(needle)
    );
  });
}

export const ALL_CATEGORIES = CATEGORIES;
