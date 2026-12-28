import { useState } from 'react';
import { api } from '../lib/api';
import { Icon } from '../components/Icons';

interface Props {
  mode: 'login' | 'signup';
  onGuest: () => void;
  onAuthed: () => void;
}

export function Welcome({ mode, onGuest, onAuthed }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const pwOk = password.length >= 8;
  const canSubmit = emailOk && pwOk && !busy;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) {
      setError(!emailOk ? 'Enter a valid email address.' : 'Your password needs at least 8 characters.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const path = mode === 'signup' ? '/api/auth/signup' : '/api/auth/signin';
      const body: Record<string, string> = { email: email.trim(), password };
      if (mode === 'signup') body.name = name.trim() || email.split('@')[0];
      await api(path, { method: 'POST', body: JSON.stringify(body) });
      onAuthed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="welcome">
      <div className="welcome-top">
        <div className="wordmark">CreateForge</div>
        <button type="button" className="link" onClick={onGuest}>
          Skip for now
        </button>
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
            ? 'Share art, stories, games and music. Your account keeps your work and your likes.'
            : 'Sign in to upload, like and follow creators.'}
        </p>
      </div>

      <form className="welcome-form" onSubmit={submit} noValidate>
        {mode === 'signup' && (
          <label className="field">
            <span>Name</span>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              autoComplete="name"
              maxLength={32}
              disabled={busy}
            />
          </label>
        )}
        <label className="field">
          <span>Email</span>
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            inputMode="email"
            required
            disabled={busy}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <div className="pw-wrap">
            <input
              className="input"
              type={showPw ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              required
              minLength={8}
              disabled={busy}
            />
            <button
              type="button"
              className="pw-toggle"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? 'Hide password' : 'Show password'}
            >
              <Icon name="eye" size={18} />
            </button>
          </div>
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn primary block" disabled={!canSubmit}>
          <Icon name="user" size={18} /> {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}
        </button>
      </form>

      <div className="welcome-cta">
        {mode === 'login' ? (
          <p className="caption center" style={{ marginTop: 14 }}>
            New to CreateForge?{' '}
            <a href="/signup" style={{ fontWeight: 650 }}>
              Create an account
            </a>
          </p>
        ) : (
          <p className="caption center" style={{ marginTop: 14 }}>
            Already have an account?{' '}
            <a href="/login" style={{ fontWeight: 650 }}>
              Log in
            </a>
          </p>
        )}
        <p className="caption center welcome-legal">
          By continuing you agree to the{' '}
          <a href="/terms" target="_blank" rel="noreferrer">
            Terms
          </a>{' '}
          and{' '}
          <a href="/privacy" target="_blank" rel="noreferrer">
            Privacy Policy
          </a>
          .
        </p>
      </div>
    </div>
  );
}
