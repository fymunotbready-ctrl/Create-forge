import { useState } from 'react';
import { useStore } from '../lib/store';
import { Icon } from './Icons';
import { Sheet } from './Sheet';

/**
 * Guest gate shown when a visitor taps like, follow or upload without an account.
 * The action they wanted runs right after they finish, so nothing is lost.
 */
export function AuthSheet() {
  const store = useStore();
  const gate = store.authGate;
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!gate) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === 'signup') await store.signUp(name, email.trim(), password);
      else await store.signIn(email.trim(), password);
      // Read the pending action after auth succeeds, so a failed attempt above
      // never drops it and a retry keeps the intent.
      const after = store.authGate?.after ?? gate?.after ?? null;
      store.closeAuthGate();
      if (after) {
        try {
          after();
        } catch {
          /* the action is optional; the account is ready either way */
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet onClose={store.closeAuthGate}>
      <div className="sheet-head">
        <div>
          <div className="label">{mode === 'signup' ? 'Free account' : 'Welcome back'}</div>
          <h2 className="h2" style={{ marginTop: 3 }}>
            {mode === 'signup' ? gate.reason : 'Sign in to continue'}
          </h2>
        </div>
        <button className="icon-btn sm plain" onClick={store.closeAuthGate} aria-label="Close">
          <Icon name="close" size={19} />
        </button>
      </div>

      <form onSubmit={submit}>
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
            required
            disabled={busy}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            required
            minLength={8}
            disabled={busy}
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn primary block" disabled={busy || !email || password.length < 8}>
          {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}
        </button>
      </form>

      <p className="caption center" style={{ marginTop: 14 }}>
        {mode === 'signup' ? 'Already have an account?' : 'New to CreateForge?'}{' '}
        <button
          type="button"
          style={{ fontWeight: 650, textDecoration: 'underline' }}
          onClick={() => {
            setMode((m) => (m === 'signup' ? 'login' : 'signup'));
            setError(null);
          }}
        >
          {mode === 'signup' ? 'Sign in' : 'Create an account'}
        </button>
      </p>
    </Sheet>
  );
}
