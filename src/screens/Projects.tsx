import { useMemo, useState } from 'react';
import { useInfinite } from '../lib/useInfinite';
import { KIND_LABEL, coverFor } from '../types';
import { compact, timeAgo } from '../lib/format';
import { api } from '../lib/api';
import { useStore } from '../lib/store';
import { useToast } from '../lib/toast';
import { Icon } from '../components/Icons';
import { Sheet } from '../components/Sheet';

interface Props {
  onEdit: (id: string) => void;
  onPlay: (id: string) => void;
  onNew: () => void;
}

export function Projects({ onEdit, onPlay, onNew }: Props) {
  const store = useStore();
  const { toast } = useToast();
  const [tab, setTab] = useState<'drafts' | 'published'>('published');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const mine = useMemo(
    () =>
      store.creations
        .filter((c) => c.authorId === store.user?.sub)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [store.creations, store.user],
  );
  const list = mine.filter((c) => (tab === 'drafts' ? c.status !== 'published' : c.status === 'published'));
  const { visible: visibleList, hasMore: hasMoreProjects, sentinelRef: projectsSentinelRef } = useInfinite(list, 8);
  const deleting = deleteId ? mine.find((c) => c.id === deleteId) : null;

  if (!store.user) {
    return (
      <div className="scroll">
        <header className="topbar topbar-center">
          <span />
          <div className="wordmark">Projects</div>
          <span />
        </header>
        <div className="intro">
          <div className="label">Your workspace</div>
          <h1 className="display sm">My projects</h1>
        </div>
        <div className="empty">
          <div className="big"><Icon name="folder" size={34} /></div>
          <strong>Sign in to see your work</strong>
          <p>Your uploads, drafts and published works live in your account.</p>
          <a className="btn primary sm" href="/login">Sign in</a>
        </div>
      </div>
    );
  }

  async function remove() {
    if (!deleting || busy) return;
    setBusy(true);
    try {
      await api(`/api/works/${deleting.id}`, { method: 'DELETE' });
      setDeleteId(null);
      await store.refresh();
      toast('Work deleted');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not delete this work');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="scroll">
        <header className="topbar topbar-center">
          <span />
          <div className="wordmark">Projects</div>
          <button className="icon-btn accent" onClick={onNew} aria-label="Upload new work">
            <Icon name="plus" size={21} />
          </button>
        </header>
        <div className="intro">
          <div className="label">Your workspace</div>
          <h1 className="display sm">My projects</h1>
        </div>

        <div className="segment" style={{ marginBottom: 18 }}>
          <button className={tab === 'published' ? 'active' : ''} onClick={() => setTab('published')}>
            Published ({mine.filter((c) => c.status === 'published').length})
          </button>
          <button className={tab === 'drafts' ? 'active' : ''} onClick={() => setTab('drafts')}>
            Drafts ({mine.filter((c) => c.status !== 'published').length})
          </button>
        </div>

        {list.length === 0 ? (
          <div className="empty">
            <div className="big"><Icon name={tab === 'drafts' ? 'pencil' : 'layers'} size={32} /></div>
            <strong>{tab === 'drafts' ? 'No drafts' : 'Nothing published yet'}</strong>
            <p>
              {tab === 'drafts'
                ? 'Saved drafts stay private until you publish them.'
                : 'Upload your work and publish it to show it on CreateForge.'}
            </p>
            <button className="btn sm primary" onClick={onNew}>
              <Icon name="plus" size={16} /> Upload work
            </button>
          </div>
        ) : (
          <>
          <div className="stack">
            {visibleList.map((c) => (
              <div key={c.id} className="project-card">
                <div className="project-thumb">
                  {c.cover ? (
                    <img src={c.cover} alt="" />
                  ) : (
                    <span style={{ background: coverFor(c), width: '100%', height: '100%', display: 'grid', placeItems: 'center' }}>
                      <Icon name="layers" size={26} />
                    </span>
                  )}
                </div>
                <div className="project-info">
                  <strong>{c.title}</strong>
                  <div className="caption">
                    <span>{timeAgo(c.updatedAt)}</span>
                    <span>· {KIND_LABEL[c.kind]}</span>
                    {c.status === 'published' && <span>· {compact(c.views)} views</span>}
                  </div>
                  <div style={{ marginTop: 8 }}>
                    {c.status === 'published' ? (
                      <span className="pill accent" style={{ height: 26, fontSize: 11 }}>Live · {compact(c.likes)} likes</span>
                    ) : (
                      <span className="pill" style={{ height: 26, fontSize: 11 }}>Draft · private</span>
                    )}
                  </div>
                </div>
                <div className="project-actions" style={{ flexDirection: 'column' }}>
                  <button
                    className="icon-btn sm"
                    style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}
                    onClick={() => onEdit(c.id)}
                    aria-label={`Edit ${c.title}`}
                  >
                    <Icon name="pencil" size={16} />
                  </button>
                  <div className="row" style={{ gap: 4 }}>
                    {c.hasFile && (
                      <button className="icon-btn sm" onClick={() => onPlay(c.id)} aria-label={`Open ${c.title}`}>
                        <Icon name="play" size={14} />
                      </button>
                    )}
                    <button className="icon-btn sm" onClick={() => setDeleteId(c.id)} aria-label={`Delete ${c.title}`}>
                      <Icon name="trash" size={15} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {hasMoreProjects && <div ref={projectsSentinelRef} className="load-more" aria-hidden="true" />}
          </>
        )}

        <div className="section">
          <div className="card" style={{ display: 'flex', gap: 13, alignItems: 'center', padding: 16 }}>
            <div style={{ width: 42, height: 42, borderRadius: 14, background: 'var(--chip)', display: 'grid', placeItems: 'center', flex: 'none' }}>
              <Icon name="globe" size={20} />
            </div>
            <div style={{ flex: 1 }}>
              <div className="h3" style={{ fontSize: 14.5 }}>Your files stay yours</div>
              <div className="caption" style={{ marginTop: 2 }}>Remove a work any time and its files are deleted from storage.</div>
            </div>
          </div>
        </div>
      </div>

      {deleting && (
        <Sheet onClose={() => setDeleteId(null)}>
          <div style={{ textAlign: 'center', padding: '4px 4px 0' }}>
            <div className="success-ring" style={{ background: 'rgba(255,107,94,.13)', color: 'var(--danger)', boxShadow: '0 0 0 8px rgba(255,107,94,.06)' }}>
              <Icon name="trash" size={30} />
            </div>
            <h2 className="h2">Delete “{deleting.title}”?</h2>
            <p className="muted" style={{ fontSize: 14, margin: '8px 0 20px' }}>
              This removes the work and its files for everyone. This cannot be undone.
            </p>
            <div className="row">
              <button className="btn soft" disabled={busy} onClick={() => setDeleteId(null)}>Cancel</button>
              <button className="btn danger" disabled={busy} onClick={remove}>
                {busy ? 'Deleting…' : 'Delete work'}
              </button>
            </div>
          </div>
        </Sheet>
      )}
    </>
  );
}
