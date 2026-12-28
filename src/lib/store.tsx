import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Creation, CreatorProfile, SessionUser } from '../types';
import { api } from './api';
import { ACCENT_KEY, loadAccent, type AccentId } from './accents';

const THEME_KEY = 'cf_theme';

export interface StoreValue {
  theme: 'dark' | 'light';
  accent: AccentId;
  user: SessionUser | null;
  profile: CreatorProfile | null;
  creations: Creation[];
  liked: string[];
  following: string[];
  /** ids of paid works the signed-in user bought */
  purchased: string[];
  ready: boolean;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  toggleLike: (id: string) => Promise<void>;
  toggleFollow: (authorId: string) => Promise<void>;
  addView: (id: string) => void;
  updateProfile: (patch: { name: string; bio: string; username?: string }) => Promise<void>;
  submitReport: (target: string, reason: string, details: string) => Promise<void>;
  toggleTheme: () => void;
  setAccent: (accent: AccentId) => void;
  /** Guest gate: ask the visitor to sign in, then run the action they wanted. */
  authGate: { reason: string; after: (() => void) | null } | null;
  promptAuth: (reason: string, after?: () => void) => void;
  closeAuthGate: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
}

interface MeResponse {
  user: SessionUser;
  profile: CreatorProfile | null;
  works: Creation[];
  liked: string[];
  following: string[];
  purchased?: string[];
}

const StoreContext = createContext<StoreValue | null>(null);

function loadTheme(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    /* ignore */
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<'dark' | 'light'>(loadTheme);
  const [accent, setAccent] = useState<AccentId>(loadAccent);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [profile, setProfile] = useState<CreatorProfile | null>(null);
  const [works, setWorks] = useState<Creation[]>([]);
  const [liked, setLiked] = useState<string[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [purchased, setPurchased] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authGate, setAuthGate] = useState<{ reason: string; after: (() => void) | null } | null>(null);
  const userRef = useRef<SessionUser | null>(null);
  userRef.current = user;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#000000' : '#F5F5F7');
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.accent = accent;
    try {
      localStorage.setItem(ACCENT_KEY, accent);
    } catch {
      /* ignore */
    }
  }, [accent]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const feed = await api<{ works: Creation[] }>('/api/works');
      const map = new Map<string, Creation>();
      feed.works.forEach((w) => map.set(w.id, w));
      if (userRef.current) {
        const me = await api<MeResponse>('/api/me');
        setProfile(me.profile);
        setLiked(me.liked);
        setFollowing(me.following);
        setPurchased(me.purchased || []);
        me.works.forEach((w) => map.set(w.id, w));
      } else {
        setProfile(null);
        setLiked([]);
        setFollowing([]);
        setPurchased([]);
      }
      setWorks([...map.values()].sort((a, b) => b.updatedAt - a.updatedAt));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the feed.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const s = await api<{ user: SessionUser | null }>('/api/auth/session');
        if (!alive) return;
        setUser(s.user);
        userRef.current = s.user;
      } catch {
        /* treat as signed out */
      }
      if (!alive) return;
      setReady(true);
      await refresh();
    })();
    return () => {
      alive = false;
    };
  }, [refresh]);

  const toggleLike = useCallback(
    async (id: string) => {
      if (!userRef.current) throw new Error('Sign in to like work.');
      const wasLiked = liked.includes(id);
      setLiked((l) => (wasLiked ? l.filter((x) => x !== id) : [...l, id]));
      setWorks((ws) => ws.map((w) => (w.id === id ? { ...w, likes: Math.max(0, w.likes + (wasLiked ? -1 : 1)) } : w)));
      try {
        const r = await api<{ liked: boolean; likes: number }>(`/api/works/${id}/like`, { method: 'POST' });
        setLiked((l) => (r.liked ? (l.includes(id) ? l : [...l, id]) : l.filter((x) => x !== id)));
        setWorks((ws) => ws.map((w) => (w.id === id ? { ...w, likes: r.likes } : w)));
      } catch (e) {
        setLiked((l) => (wasLiked ? (l.includes(id) ? l : [...l, id]) : l.filter((x) => x !== id)));
        setWorks((ws) => ws.map((w) => (w.id === id ? { ...w, likes: Math.max(0, w.likes + (wasLiked ? 1 : -1)) } : w)));
        throw e;
      }
    },
    [liked],
  );

  const toggleFollow = useCallback(
    async (authorId: string) => {
      if (!userRef.current) throw new Error('Sign in to follow creators.');
      const was = following.includes(authorId);
      setFollowing((f) => (was ? f.filter((x) => x !== authorId) : [...f, authorId]));
      try {
        const r = await api<{ following: boolean; followers: number }>(`/api/creators/${encodeURIComponent(authorId)}/follow`, { method: 'POST' });
        setFollowing((f) => (r.following ? (f.includes(authorId) ? f : [...f, authorId]) : f.filter((x) => x !== authorId)));
        if (userRef.current?.sub === authorId) setProfile((p) => (p ? { ...p, followers: r.followers } : p));
      } catch (e) {
        setFollowing((f) => (was ? (f.includes(authorId) ? f : [...f, authorId]) : f.filter((x) => x !== authorId)));
        throw e;
      }
    },
    [following],
  );

  const addView = useCallback((id: string) => {
    setWorks((ws) => ws.map((w) => (w.id === id ? { ...w, views: w.views + 1 } : w)));
    api(`/api/works/${id}/view`, { method: 'POST' }).catch(() => {});
  }, []);

  const updateProfile = useCallback(async (patch: { name: string; bio: string; username?: string }) => {
    const r = await api<{ profile?: CreatorProfile }>('/api/profile', { method: 'POST', body: JSON.stringify(patch) });
    if (r && r.profile) setProfile(r.profile);
    else setProfile((p) => (p ? { ...p, name: patch.name.trim(), bio: patch.bio.trim(), username: patch.username !== undefined ? patch.username.trim().toLowerCase().replace(/^@+/, '') : p.username } : p));
    await refresh();
  }, [refresh]);

  const submitReport = useCallback(async (target: string, reason: string, details: string) => {
    await api('/api/reports', { method: 'POST', body: JSON.stringify({ target, reason, details }) });
  }, []);

  const promptAuth = useCallback((reason: string, after?: () => void) => {
    setAuthGate({ reason, after: after ?? null });
  }, []);

  const closeAuthGate = useCallback(() => setAuthGate(null), []);

  const finishAuth = useCallback(async () => {
    const s = await api<{ user: SessionUser | null }>('/api/auth/session');
    setUser(s.user);
    userRef.current = s.user;
    await refresh();
  }, [refresh]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      await api('/api/auth/signin', { method: 'POST', body: JSON.stringify({ email, password }) });
      await finishAuth();
    },
    [finishAuth],
  );

  const signUp = useCallback(
    async (name: string, email: string, password: string) => {
      await api('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ name: name || email.split('@')[0], email, password }),
      });
      await finishAuth();
    },
    [finishAuth],
  );

  const value = useMemo<StoreValue>(
    () => ({
      theme,
      accent,
      user,
      profile,
      creations: works,
      liked,
      following,
      purchased,
      ready,
      loading,
      error,
      refresh,
      toggleLike,
      toggleFollow,
      addView,
      updateProfile,
      submitReport,
      toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
      setAccent,
      authGate,
      promptAuth,
      closeAuthGate,
      signIn,
      signUp,
    }),
    [theme, accent, user, profile, works, liked, following, purchased, ready, loading, error, refresh, toggleLike, toggleFollow, addView, updateProfile, submitReport, authGate, promptAuth, closeAuthGate, signIn, signUp],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
