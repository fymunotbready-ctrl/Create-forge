import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ME, MY_COLOR, MY_NAME, SEED_CREATIONS } from '../data/seed';
import type { Creation, ReportEntry } from '../types';

const KEY = 'createforge_state_v1';

interface Persist {
  theme: 'dark' | 'light';
  creations: Creation[];
  owned: string[];
  liked: string[];
  following: string[];
  reports: ReportEntry[];
  name: string;
  bio: string;
}

function defaultState(): Persist {
  return {
    theme: 'light',
    creations: SEED_CREATIONS,
    owned: [],
    liked: [],
    following: ['mila', 'priya'],
    reports: [],
    name: MY_NAME,
    bio: 'I build small worlds out of paper, light and stubborn ideas.',
  };
}

function loadState(): Persist {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<Persist>;
    const base = defaultState();
    return {
      ...base,
      ...parsed,
      creations: Array.isArray(parsed.creations) && parsed.creations.length ? parsed.creations : base.creations,
    };
  } catch {
    return defaultState();
  }
}

export interface StoreValue extends Persist {
  toggleLike: (id: string) => void;
  toggleFollow: (authorId: string) => void;
  purchase: (id: string) => void;
  owns: (c: Creation) => boolean;
  saveCreation: (c: Creation) => void;
  deleteCreation: (id: string) => void;
  publish: (id: string, patch: { price: number; tagline: string; category: string }) => void;
  unpublish: (id: string) => void;
  addView: (id: string) => void;
  submitReport: (target: string, reason: string, details: string) => void;
  toggleTheme: () => void;
  updateMe: (patch: { name?: string; bio?: string }) => void;
  resetDemo: () => void;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Persist>(loadState);
  const first = useRef(true);

  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', state.theme === 'dark' ? '#000000' : '#F5F5F7');
  }, [state.theme]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* storage full or blocked: keep working in memory */
    }
  }, [state]);

  const owns = useCallback(
    (c: Creation) => c.authorId === ME || c.price === 0 || state.owned.includes(c.id),
    [state.owned],
  );

  const value = useMemo<StoreValue>(
    () => ({
      ...state,
      owns,
      toggleLike: (id) =>
        setState((s) => {
          const wasLiked = s.liked.includes(id);
          return {
            ...s,
            liked: wasLiked ? s.liked.filter((x) => x !== id) : [...s.liked, id],
            creations: s.creations.map((c) =>
              c.id === id ? { ...c, likes: Math.max(0, c.likes + (wasLiked ? -1 : 1)) } : c,
            ),
          };
        }),
      toggleFollow: (authorId) =>
        setState((s) => ({
          ...s,
          following: s.following.includes(authorId)
            ? s.following.filter((x) => x !== authorId)
            : [...s.following, authorId],
        })),
      purchase: (id) =>
        setState((s) => {
          if (s.owned.includes(id)) return s;
          return {
            ...s,
            owned: [...s.owned, id],
            creations: s.creations.map((c) => (c.id === id ? { ...c, sales: c.sales + 1 } : c)),
          };
        }),
      saveCreation: (c) =>
        setState((s) => {
          const stamped = { ...c, updatedAt: Date.now(), authorName: s.name, authorColor: MY_COLOR };
          const exists = s.creations.some((x) => x.id === c.id);
          return {
            ...s,
            creations: exists
              ? s.creations.map((x) => (x.id === c.id ? stamped : x))
              : [stamped, ...s.creations],
          };
        }),
      deleteCreation: (id) =>
        setState((s) => ({
          ...s,
          creations: s.creations.filter((c) => c.id !== id || c.authorId !== ME),
        })),
      publish: (id, patch) =>
        setState((s) => ({
          ...s,
          creations: s.creations.map((c) =>
            c.id === id
              ? {
                  ...c,
                  published: true,
                  price: patch.price,
                  tagline: patch.tagline || c.tagline,
                  category: patch.category,
                  updatedAt: Date.now(),
                }
              : c,
          ),
        })),
      unpublish: (id) =>
        setState((s) => ({
          ...s,
          creations: s.creations.map((c) => (c.id === id ? { ...c, published: false, price: 0 } : c)),
        })),
      addView: (id) =>
        setState((s) => ({
          ...s,
          creations: s.creations.map((c) => (c.id === id ? { ...c, views: c.views + 1 } : c)),
        })),
      submitReport: (target, reason, details) =>
        setState((s) => ({
          ...s,
          reports: [
            { id: `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, target, reason, details, at: Date.now() },
            ...s.reports,
          ],
        })),
      toggleTheme: () =>
        setState((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' })),
      updateMe: (patch) =>
        setState((s) => {
          const name = patch.name?.trim() || s.name;
          const bio = patch.bio ?? s.bio;
          return {
            ...s,
            name,
            bio,
            creations: s.creations.map((c) => (c.authorId === ME ? { ...c, authorName: name } : c)),
          };
        }),
      resetDemo: () => {
        try {
          localStorage.removeItem(KEY);
        } catch {
          /* ignore */
        }
        setState(defaultState());
      },
    }),
    [state, owns],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
