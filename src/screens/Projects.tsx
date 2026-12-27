import { useMemo, useState } from 'react';
import { SCENES } from '../types';
import { compact, money, timeAgo } from '../lib/format';
import { blankCreation } from '../lib/factory';
import { useStore } from '../lib/store';
import { useToast } from '../lib/toast';
import { Icon } from '../components/Icons';
import { Sheet } from '../components/Sheet';

interface Props {
  onEdit: (id: string) => void;
  onPlay: (id: string) => void;
}

export function Projects({ onEdit, onPlay }: Props) {
  const store = useStore();
  const { toast } = useToast();
  const [tab, setTab] = useState<'drafts' | 'published'>('drafts');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const mine = useMemo(
    () => store.creations.filter((c) => c.authorId === 'me').sort((a, b) => b.updatedAt - a.updatedAt),
    [store.creations],
  );
  const list = mine.filter((c) => (tab === 'drafts' ? !c.published : c.published));
  const deleting = deleteId ? mine.find((c) => c.id === deleteId) : null;

  function createNew() {
    const p = blankCreation('Untitled Idea', 'dusk');
    store.saveCreation(p);
    onEdit(p.id);
  }

  return (
    <>
      <div className="scroll">
        <header className="topbar topbar-center">
          <span />
          <div className="wordmark">Projects</div>
          <button className="icon-btn accent" onClick={createNew} aria-label="New project">
            <Icon name="plus" size={21} />
          </button>
        </header>
        <div className="intro">
          <div className="label">Your workspace</div>
          <h1 className="display sm">My projects</h1>
        </div>

        <div className="segment" style={{ marginBottom: 18 }}>
          <button className={tab === 'drafts' ? 'active' : ''} onClick={() => setTab('drafts')}>
            Drafts ({mine.filter((c) => !c.published).length})
          </button>
          <button className={tab === 'published' ? 'active' : ''} onClick={() => setTab('published')}>
            Published ({mine.filter((c) => c.published).length})
          </button>
        </div>

        {list.length === 0 ? (
          <div className="empty">
            <div className="big">{tab === 'drafts' ? '🎨' : '🚀'}</div>
            <strong>{tab === 'drafts' ? 'No drafts yet' : 'Nothing published yet'}</strong>
            <p>
              {tab === 'drafts'
                ? 'Start with a blank scene or a template in Create Studio.'
                : 'Publish a project from the studio and it will show up here.'}
            </p>
            <button className="btn sm primary" onClick={createNew}>
              <Icon name="plus" size={16} /> New project
            </button>
          </div>
        ) : (
          <div className="stack">
            {list.map((c) => (
              <div key={c.id} className="project-card">
                <div className="project-thumb">
                  {c.cover ? <img src={c.cover} alt="" /> : <span style={{ background: (SCENES[c.scene] ?? SCENES.dusk).css, width: '100%', height: '100%', display: 'grid', placeItems: 'center' }}>{c.items[0]?.emoji ?? '✨'}</span>}
                </div>
                <div className="project-info">
                  <strong>{c.title}</strong>
                  <div className="caption">
                    <span>{timeAgo(c.updatedAt)}</span>
                    <span>· {c.items.length} items</span>
                    {c.published && <span>· {compact(c.views)} views</span>}
                  </div>
                  <div style={{ marginTop: 8 }}>
                    {c.published ? (
                      <span className="pill accent" style={{ height: 26, fontSize: 11 }}>
                        Live · {c.price > 0 ? money(c.price) : 'Free'}
                      </span>
                    ) : (
                      <span className="pill" style={{ height: 26, fontSize: 11 }}>Draft</span>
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
                    {c.items.length > 0 && (
                      <button className="icon-btn sm" onClick={() => onPlay(c.id)} aria-label={`Preview ${c.title}`}>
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
        )}

        <div className="section">
          <div className="card" style={{ display: 'flex', gap: 13, alignItems: 'center', padding: 16 }}>
            <div style={{ width: 42, height: 42, borderRadius: 14, background: 'var(--chip)', display: 'grid', placeItems: 'center', flex: 'none' }}>
              <Icon name="sparkle" size={20} />
            </div>
            <div style={{ flex: 1 }}>
              <div className="h3" style={{ fontSize: 14.5 }}>Drafts save automatically</div>
              <div className="caption" style={{ marginTop: 2 }}>Every change is stored on this device as you work.</div>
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
              This removes the project and its scene from this device. This cannot be undone.
            </p>
            <div className="row">
              <button className="btn soft" onClick={() => setDeleteId(null)}>Cancel</button>
              <button
                className="btn danger"
                onClick={() => {
                  store.deleteCreation(deleting.id);
                  setDeleteId(null);
                  toast('Project deleted');
                }}
              >
                Delete project
              </button>
            </div>
          </div>
        </Sheet>
      )}
    </>
  );
}
