import { useEffect, useState } from 'react';
import { KIND_LABEL, contentUrl, type Creation } from '../types';
import { avatarBg, compact, initials, usd } from '../lib/format';
import { api } from '../lib/api';
import { useStore } from '../lib/store';
import { useToast } from '../lib/toast';
import { Icon } from './Icons';

interface Props {
  creation: Creation;
  onClose: () => void;
}

function fileSize(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function Player({ creation, onClose }: Props) {
  const store = useStore();
  const { toast } = useToast();
  const [text, setText] = useState<string | null>(null);
  const [textErr, setTextErr] = useState(false);
  const [buying, setBuying] = useState(false);
  const src = contentUrl(creation.id, creation.updatedAt);
  const liked = store.liked.includes(creation.id);
  const isMine = store.user?.sub === creation.authorId;
  const locked = creation.priceCents > 0 && !isMine && !store.purchased.includes(creation.id);

  async function buy() {
    if (!store.user) {
      store.promptAuth('Buy this work', () => buy());
      return;
    }
    if (buying) return;
    setBuying(true);
    try {
      const r = await api<{ url: string }>('/api/payments/checkout', { method: 'POST', body: JSON.stringify({ workId: creation.id }) });
      if (!r.url) throw new Error('Could not start checkout.');
      window.location.href = r.url;
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not start checkout. Try again.');
      setBuying(false);
    }
  }

  useEffect(() => {
    if (creation.kind !== 'text' || locked) return;
    let alive = true;
    setText(null);
    setTextErr(false);
    fetch(src, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error('load'))))
      .then((t) => alive && setText(t.slice(0, 200000)))
      .catch(() => alive && setTextErr(true));
    return () => {
      alive = false;
    };
  }, [creation.kind, src, locked]);

  async function like() {
    if (!store.user) {
      store.promptAuth('Like this work', () => store.toggleLike(creation.id));
      return;
    }
    try {
      await store.toggleLike(creation.id);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not like this yet');
    }
  }

  async function share() {
    const link = `${location.origin}/?work=${creation.id}`;
    try {
      if (navigator.share) await navigator.share({ title: creation.title, url: link });
      else {
        await navigator.clipboard.writeText(link);
        toast('Link copied');
      }
    } catch {
      /* user closed share sheet */
    }
  }

  const inline = creation.kind === 'image' || creation.kind === 'html' || creation.kind === 'audio' || creation.kind === 'video' || creation.kind === 'pdf' || creation.kind === 'text';

  return (
    <div className="viewer" role="dialog" aria-label={creation.title}>
      <div className="viewer-stage">
        {locked && (
          <div className="viewer-file">
            <span className="viewer-file-ico"><Icon name="dollar" size={32} /></span>
            <strong>{usd(creation.priceCents)}</strong>
            <span className="caption">Buy this work to open and download it. Secure checkout by Stripe.</span>
            <button className="btn primary sm" onClick={buy} disabled={buying}>
              <Icon name="dollar" size={15} /> {buying ? 'Opening checkout…' : `Buy · ${usd(creation.priceCents)}`}
            </button>
          </div>
        )}

        {!locked && creation.kind === 'image' && <img className="viewer-media" src={src} alt={creation.title} />}

        {!locked && creation.kind === 'html' && (
          <iframe
            className="viewer-frame"
            src={src}
            title={creation.title}
            sandbox="allow-scripts allow-forms allow-modals allow-popups allow-downloads allow-pointer-lock"
            allow="fullscreen; autoplay; gamepad"
          />
        )}

        {!locked && creation.kind === 'video' && <video className="viewer-media" src={src} controls playsInline preload="metadata" />}

        {!locked && creation.kind === 'audio' && (
          <div className="viewer-audio">
            {creation.cover ? <img src={creation.cover} alt="" /> : <div className="viewer-audio-art" style={{ background: 'var(--card)' }}><Icon name="bolt" size={40} /></div>}
            <div className="h3" style={{ textAlign: 'center' }}>{creation.title}</div>
            <audio src={src} controls preload="metadata" />
          </div>
        )}

        {!locked && creation.kind === 'pdf' && <iframe className="viewer-frame" src={src} title={creation.title} />}

        {!locked && creation.kind === 'text' && (
          <div className="viewer-text-wrap">
            {textErr ? (
              <div className="empty"><strong>Could not load this text</strong><p>Try the download button below.</p></div>
            ) : text === null ? (
              <div className="caption center">Loading…</div>
            ) : (
              <pre className="viewer-text">{text}</pre>
            )}
          </div>
        )}

        {!locked && creation.kind === 'file' && (
          <div className="viewer-file">
            <span className="viewer-file-ico"><Icon name="folder" size={34} /></span>
            <strong>{creation.fileName || creation.title}</strong>
            <span className="caption">{KIND_LABEL[creation.kind]} · {fileSize(creation.fileSize)}</span>
            <a className="btn primary sm" href={src} download={creation.fileName || 'file'}>
              <Icon name="share" size={15} /> Download file
            </a>
          </div>
        )}
      </div>

      <header className="viewer-top">
        <button className="icon-btn sm dark" onClick={onClose} aria-label="Close">
          <Icon name="close" size={18} />
        </button>
        <div className="viewer-heading">
          <strong>{creation.title}</strong>
          <span>{KIND_LABEL[creation.kind]} · by {isMine ? 'You' : creation.authorName}</span>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <button className="icon-btn sm dark" onClick={like} aria-label={liked ? 'Unlike' : 'Like'} style={{ color: liked ? 'var(--pink)' : undefined }}>
            <Icon name={liked ? 'heartFill' : 'heart'} size={17} />
          </button>
          <button className="icon-btn sm dark" onClick={share} aria-label="Share">
            <Icon name="share" size={16} />
          </button>
        </div>
      </header>

      <footer className="viewer-bottom">
        <div className="viewer-card">
          <span className="avatar sm" style={{ background: avatarBg(creation.authorColor) }}>
            {initials(creation.authorName)}
          </span>
          <div className="grow">
            <strong>{creation.tagline || 'A human-made work.'}</strong>
            <span>
              {creation.authorName} · {compact(creation.likes)} likes · {compact(creation.views)} views
            </span>
          </div>
          {!locked && inline && creation.hasFile && (
            <a className="viewer-dl" href={src} download={creation.fileName || 'file'} aria-label="Download original">
              <Icon name="share" size={15} /> Save
            </a>
          )}
        </div>
      </footer>
    </div>
  );
}
