import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, KIND_LABEL, type CreationKind } from '../types';
import { avatarBg, initials } from '../lib/format';
import { apiUpload } from '../lib/api';
import { useStore } from '../lib/store';
import { useToast } from '../lib/toast';
import { Icon } from '../components/Icons';

interface Props {
  projectId: string | null;
  onOpenProject: (id: string | null) => void;
  onView: (id: string) => void;
  onGoProjects: () => void;
}

const COVER_TYPES = 'image/png,image/jpeg,image/webp,image/gif,image/avif';
const MAX_FILE = 40 * 1024 * 1024;
const MAX_COVER = 8 * 1024 * 1024;
const CATS = CATEGORIES.filter((c) => c !== 'All');

function kindFromFile(f: File): CreationKind {
  const ext = f.name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'html' || ext === 'htm') return 'html';
  if (ext === 'pdf') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg'].includes(ext)) return 'image';
  if (['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac'].includes(ext)) return 'audio';
  if (['mp4', 'webm', 'mov', 'm4v'].includes(ext)) return 'video';
  if (['txt', 'md'].includes(ext)) return 'text';
  const t = f.type.toLowerCase();
  if (t === 'text/html') return 'html';
  if (t === 'application/pdf') return 'pdf';
  if (t.startsWith('image/') && t !== 'image/x-icon') return 'image';
  if (t.startsWith('audio/')) return 'audio';
  if (t.startsWith('video/')) return 'video';
  if (t.startsWith('text/') && t !== 'text/csv') return 'text';
  return 'file';
}

function sizeLabel(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function Studio({ projectId, onOpenProject, onView, onGoProjects }: Props) {
  const store = useStore();
  const { toast } = useToast();
  const editing = useMemo(
    () => (projectId ? store.creations.find((c) => c.id === projectId && c.authorId === store.user?.sub) ?? null : null),
    [projectId, store.creations, store.user],
  );

  const [title, setTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [category, setCategory] = useState('Art');
  const [status, setStatus] = useState<'draft' | 'published'>('draft');
  const [pledge, setPledge] = useState(false);
  const [price, setPrice] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const coverRef = useRef<HTMLInputElement>(null);

  // Fill the form from the work being edited.
  useEffect(() => {
    if (editing) {
      setTitle(editing.title);
      setTagline(editing.tagline);
      setCategory(editing.category);
      setPrice(editing.priceCents > 0 ? String(editing.priceCents / 100) : '');
      setStatus(editing.status);
      setCoverPreview(editing.cover);
      setPledge(editing.status === 'published');
      setFile(null);
      setCover(null);
      setError(null);
    } else if (!projectId) {
      setTitle('');
      setTagline('');
      setCategory('Art');
      setPrice('');
      setStatus('draft');
      setCoverPreview('');
      setPledge(false);
      setFile(null);
      setCover(null);
      setError(null);
    }
  }, [editing, projectId]);

  useEffect(() => {
    if (!cover) return;
    const url = URL.createObjectURL(cover);
    setCoverPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [cover]);

  const detectedKind: CreationKind | null = file ? kindFromFile(file) : editing?.kind ?? null;
  const canPublish = title.trim().length >= 2 && pledge && (!!file || !!editing?.hasFile) && !busy;

  if (!store.user) {
    return (
      <div className="scroll">
        <header className="topbar topbar-center">
          <span />
          <div className="wordmark">Upload</div>
          <span />
        </header>
        <div className="intro">
          <div className="label">Share your work</div>
          <h1 className="display sm">Upload something <em>real</em></h1>
        </div>
        <div className="empty" style={{ padding: '32px 22px' }}>
          <div className="big"><Icon name="user" size={32} /></div>
          <strong>Sign in to upload</strong>
          <p>Your work is saved to your account. It stays yours, and you can edit or remove it any time.</p>
          <a className="btn primary sm" href="/login">Sign in</a>
        </div>
      </div>
    );
  }

  function pickFile(f: File | null) {
    setError(null);
    if (!f) return;
    if (f.size > MAX_FILE) {
      setError(`${f.name} is ${sizeLabel(f.size)}. The limit is 40 MB.`);
      return;
    }
    setFile(f);
  }

  function pickCover(f: File | null) {
    setError(null);
    if (!f) return;
    if (f.size > MAX_COVER) {
      setError('The cover image is larger than 8 MB.');
      return;
    }
    if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(f.type)) {
      setError('Use a PNG, JPG, WebP, GIF or AVIF cover image.');
      return;
    }
    setCover(f);
  }

  async function submit(nextStatus: 'draft' | 'published') {
    if (busy) return;
    setError(null);
    if (title.trim().length < 2) {
      setError('Add a title (at least 2 characters).');
      return;
    }
    if (nextStatus === 'published' && !pledge) {
      setError('Confirm the work is human-made before you publish.');
      return;
    }
    if (nextStatus === 'published' && !file && !editing?.hasFile) {
      setError('Add a file to publish.');
      return;
    }
    const form = new FormData();
    form.append('title', title.trim());
    form.append('tagline', tagline.trim());
    form.append('category', category);
    form.append('status', nextStatus);
    form.append('price', price.trim());
    if (pledge) form.append('pledge', '1');
    if (file) form.append('file', file);
    if (cover) form.append('cover', cover);
    setBusy(true);
    setProgress(0);
    try {
      const res = await apiUpload<{ work: { id: string } }>(
        editing ? `/api/works/${editing.id}` : '/api/works',
        form,
        setProgress,
      );
      await store.refresh();
      onOpenProject(res.work.id);
      setFile(null);
      setCover(null);
      setStatus(nextStatus);
      if (nextStatus === 'published') {
        toast(editing?.status === 'published' ? 'Changes saved' : 'Your work is live');
        onView(res.work.id);
      } else {
        toast(editing?.status === 'published' ? 'Work moved to drafts' : 'Draft saved');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed. Try again.');
    } finally {
      setBusy(false);
      setProgress(0);
    }
  }

  return (
    <div className="scroll">
      <header className="topbar topbar-center">
        <button className="icon-btn" onClick={() => (editing ? onOpenProject(null) : onGoProjects())} aria-label="Back">
          <Icon name="back" size={18} />
        </button>
        <div className="wordmark">{editing ? 'Edit work' : 'Upload'}</div>
        <span />
      </header>

      <div className="intro">
        <div className="label">{editing ? `Editing · ${status === 'published' ? 'Live' : 'Draft'}` : 'Share your work'}</div>
        <h1 className="display sm">
          {editing ? 'Make it <em>shine</em>' : 'Upload something'}
        </h1>
      </div>

      {editing && (
        <div className="detail-card" style={{ marginTop: 0, marginBottom: 16 }}>
          <span className="avatar sm" style={{ background: avatarBg(store.profile?.color || '#8E8E93') }}>
            {initials(store.profile?.name || 'You')}
          </span>
          <div className="grow">
            <strong style={{ fontSize: 14 }}>{editing.title}</strong>
            <div className="caption">{KIND_LABEL[editing.kind]} · {editing.fileName || 'no file'}</div>
          </div>
          {editing.status === 'published' && (
            <button className="btn ghost sm" onClick={() => onView(editing.id)}>
              <Icon name="play" size={14} /> View
            </button>
          )}
        </div>
      )}

      {/* Cover */}
      <input
        ref={coverRef}
        type="file"
        accept={COVER_TYPES}
        hidden
        onChange={(e) => {
          pickCover(e.target.files?.[0] ?? null);
          e.target.value = '';
        }}
      />
      <button type="button" className="cover-pick" onClick={() => coverRef.current?.click()} disabled={busy}>
        {coverPreview ? (
          <img src={coverPreview} alt="Cover preview" />
        ) : (
          <span className="cover-empty">
            <Icon name="layers" size={26} />
            <strong>Add a cover image</strong>
            <small>Optional for drafts. PNG, JPG, WebP, GIF or AVIF, up to 8 MB.</small>
          </span>
        )}
        {coverPreview && <span className="cover-edit"><Icon name="pencil" size={14} /> Change cover</span>}
      </button>
      {detectedKind === 'image' && !coverPreview && (
        <p className="caption" style={{ marginTop: -6, marginBottom: 14 }}>No cover? Your image will be used as the cover.</p>
      )}

      {/* File */}
      <input
        ref={fileRef}
        type="file"
        hidden
        onChange={(e) => {
          pickFile(e.target.files?.[0] ?? null);
          e.target.value = '';
        }}
      />
      <button type="button" className={`file-pick ${file ? 'has' : ''}`} onClick={() => fileRef.current?.click()} disabled={busy}>
        <span className="file-pick-ico"><Icon name={file ? 'check' : 'plus'} size={20} /></span>
        <span className="grow" style={{ textAlign: 'left' }}>
          <strong>{file ? file.name : editing?.hasFile ? 'Replace the file' : 'Choose your file'}</strong>
          <small>
            {file
              ? `${KIND_LABEL[kindFromFile(file)]} · ${sizeLabel(file.size)}`
              : editing?.hasFile
                ? `Now: ${editing.fileName} (${sizeLabel(editing.fileSize)})`
                : 'Image, audio, video, PDF, writing, HTML game, or any other file. Up to 40 MB.'}
          </small>
        </span>
        <Icon name="chevron" size={16} />
      </button>

      <label className="field">
        <span>Title</span>
        <input
          className="input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={80}
          placeholder="Name your work"
          disabled={busy}
        />
      </label>

      <label className="field">
        <span>Short description</span>
        <textarea
          className="input"
          value={tagline}
          onChange={(e) => setTagline(e.target.value)}
          maxLength={200}
          placeholder="Tell people what it is in one or two lines"
          disabled={busy}
        />
      </label>

      <div className="field">
        <span>Category</span>
        <div className="chips" style={{ margin: 0, padding: 0 }}>
          {CATS.map((c) => (
            <button key={c} type="button" className={`chip ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)} disabled={busy}>
              {c}
            </button>
          ))}
        </div>
      </div>

      <label className="field">
        <span>Price in US dollars (optional)</span>
        <input
          className="input"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          inputMode="decimal"
          maxLength={8}
          placeholder="Leave empty for free"
          disabled={busy}
        />
      </label>
      <p className="caption" style={{ marginTop: -8, marginBottom: 14 }}>
        {price.trim() && price.trim() !== '0'
          ? 'Buyers pay this once through Stripe to open and download the work. Set up payouts in Profile → Settings first.'
          : 'Free work opens for everyone. Add a price from $1 to sell the work.'}
      </p>

      <button
        type="button"
        className={`pledge ${pledge ? 'on' : ''}`}
        role="checkbox"
        aria-checked={pledge}
        onClick={() => setPledge((p) => !p)}
        disabled={busy}
      >
        <span className="pledge-box">{pledge && <Icon name="check" size={15} />}</span>
        <span>
          <strong>I made this myself.</strong>
          <small>No AI-generated images, text, music or code. AI-made uploads are removed and repeat accounts are blocked.</small>
        </span>
      </button>

      {error && <p className="form-error" role="alert">{error}</p>}

      {busy && (
        <div className="progress" aria-label="Uploading">
          <div className="progress-bar" style={{ width: `${Math.max(4, progress)}%` }} />
          <span>{progress < 100 ? `Uploading… ${progress}%` : 'Finishing…'}</span>
        </div>
      )}

      <div className="row" style={{ marginTop: 16 }}>
        <button className="btn soft" disabled={busy} onClick={() => submit('draft')}>
          {editing?.status === 'published' ? 'Unpublish' : 'Save draft'}
        </button>
        <button className="btn primary" disabled={!canPublish} onClick={() => submit('published')}>
          <Icon name="check" size={17} /> {editing?.status === 'published' ? 'Save & keep live' : 'Publish'}
        </button>
      </div>

      <p className="caption center" style={{ marginTop: 14 }}>
        {status === 'published'
          ? 'This work is live in Explore and on your profile.'
          : 'Drafts are private. Only you can see them until you publish.'}
      </p>
    </div>
  );
}
