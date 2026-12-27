import { SIGN_IN_URL } from '../lib/api';
import { Icon } from '../components/Icons';

interface Props {
  mode: 'login' | 'signup';
  onGuest: () => void;
}

const POINTS = [
  {
    icon: 'layers' as const,
    title: 'Share anything you made',
    text: 'Art, stories, games, music, comics, video. Any file, up to 40 MB.',
  },
  {
    icon: 'heart' as const,
    title: 'People, not prompts',
    text: 'Every work is declared human-made. AI-generated uploads are removed.',
  },
  {
    icon: 'folder' as const,
    title: 'You keep your work',
    text: 'Upload, edit or remove your work at any time. Your files stay yours.',
  },
];

export function Welcome({ mode, onGuest }: Props) {
  const signIn = SIGN_IN_URL(mode === 'signup' ? '/?welcome=1' : '/');

  return (
    <div className="welcome">
      <div className="welcome-top">
        <div className="wordmark">CreateForge</div>
        <a className="link" href="/?guest=1" onClick={(e) => { e.preventDefault(); onGuest(); }}>
          Browse without an account
        </a>
      </div>

      <div className="welcome-hero">
        <div className="label">{mode === 'signup' ? 'Create your account' : 'Welcome back'}</div>
        <h1 className="display">
          Made by <em>people</em>.
          <br />
          Not by prompts.
        </h1>
        <p className="intro-sub">
          {mode === 'signup'
            ? 'One account to upload your work, follow creators and keep everything you share in one place.'
            : 'Sign in to upload your work, like what you love and follow the people behind it.'}
        </p>
      </div>

      <div className="welcome-points">
        {POINTS.map((p) => (
          <div key={p.title} className="welcome-point">
            <span className="ico"><Icon name={p.icon} size={19} /></span>
            <span>
              <strong>{p.title}</strong>
              <small>{p.text}</small>
            </span>
          </div>
        ))}
      </div>

      <div className="welcome-cta">
        <a className="btn primary block" href={signIn}>
          <Icon name="user" size={18} /> Sign in with Freebuff
        </a>
        <p className="caption center" style={{ marginTop: 10 }}>
          {mode === 'signup'
            ? 'New accounts are created in one step with your Freebuff, Google, GitHub or Apple account. No new password.'
            : 'No account yet? Signing in creates one in one step.'}
        </p>
        <button type="button" className="btn ghost block" style={{ marginTop: 10 }} onClick={onGuest}>
          Browse as guest
        </button>
        {mode === 'login' ? (
          <p className="caption center" style={{ marginTop: 14 }}>
            New to CreateForge?{' '}
            <a href="/signup" style={{ color: 'var(--accent-text)', fontWeight: 650 }}>Create an account</a>
          </p>
        ) : (
          <p className="caption center" style={{ marginTop: 14 }}>
            Already have an account?{' '}
            <a href="/login" style={{ color: 'var(--accent-text)', fontWeight: 650 }}>Log in</a>
          </p>
        )}
        <p className="caption center welcome-legal">
          By continuing you agree to the{' '}
          <a href="/terms" target="_blank" rel="noreferrer">Terms</a> and{' '}
          <a href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a>.
        </p>
      </div>
    </div>
  );
}
