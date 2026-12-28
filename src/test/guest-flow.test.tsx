import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { StoreProvider } from '../lib/store';
import { ToastProvider } from '../lib/toast';
import type { Creation } from '../types';

const work: Creation = {
  id: 'w1',
  title: 'Paper Lanterns',
  tagline: 'A short story',
  category: 'Story',
  kind: 'text',
  cover: '',
  hasFile: true,
  fileName: 'lanterns.txt',
  fileType: 'text/plain',
  fileSize: 120,
  priceCents: 0,
  authorId: 'author-1',
  authorName: 'Mina Park',
  authorColor: '#3b5bdb',
  status: 'published',
  likes: 2,
  views: 5,
  createdAt: 1,
  updatedAt: 2,
};

function json(data: unknown) {
  return { ok: true, status: 200, json: async () => data };
}

function renderApp() {
  return render(
    <StoreProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </StoreProvider>,
  );
}

describe('guest-first flow', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    sessionStorage.clear();
    vi.mocked(fetch).mockReset();
  });

  it('lets a visitor browse the real feed without signing up', async () => {
    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/auth/session') return json({ user: null }) as Response;
      if (url === '/api/works') return json({ works: [work] }) as Response;
      return json({}) as Response;
    });

    renderApp();

    expect(await screen.findByText(/What did you/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Join' })).toBeInTheDocument();
    expect(screen.queryByText(/Create your account/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Paper Lanterns' })).toBeInTheDocument();
  });

  it('opens the auth gate on like and runs the like after sign-up', async () => {
    const calls: string[] = [];
    let signedIn = false;

    vi.mocked(fetch).mockImplementation(async (input, init) => {
      const url = String(input);
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url === '/api/auth/session') {
        return json({ user: signedIn ? { sub: 'u1', name: 'Guest Tester', email: 'g@example.com', picture: '' } : null }) as Response;
      }
      if (url === '/api/works') return json({ works: [work] }) as Response;
      if (url === '/api/auth/signup') {
        signedIn = true;
        return json({ ok: true }) as Response;
      }
      if (url === '/api/me') {
        return json({
          user: { sub: 'u1', name: 'Guest Tester', email: 'g@example.com', picture: '' },
          profile: { id: 'u1', name: 'Guest Tester', bio: '', color: '#3b5bdb', followers: 0, following: 0 },
          works: [],
          liked: [],
          following: [],
        }) as Response;
      }
      if (url === '/api/works/w1/like') return json({ liked: true, likes: 3 }) as Response;
      return json({}) as Response;
    });

    const user = userEvent.setup();
    renderApp();

    await screen.findByRole('heading', { name: 'Paper Lanterns' });
    await user.click(screen.getAllByRole('button', { name: 'Like' })[0]);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Like this work' })).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Name'), 'Guest Tester');
    await user.type(within(dialog).getByLabelText('Email'), 'g@example.com');
    await user.type(within(dialog).getByLabelText('Password'), 'GuestPass123!');
    await user.click(within(dialog).getByRole('button', { name: 'Create account' }));

    await waitFor(() => {
      expect(calls).toContain('POST /api/auth/signup');
      expect(calls).toContain('POST /api/works/w1/like');
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('welcome screen', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.mocked(fetch).mockReset();
  });

  it('shows sign-up on /signup and lets the visitor skip into the app', async () => {
    window.history.replaceState(null, '', '/signup');
    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/auth/session') return json({ user: null }) as Response;
      if (url === '/api/works') return json({ works: [] }) as Response;
      return json({}) as Response;
    });

    const user = userEvent.setup();
    renderApp();

    expect(await screen.findByText(/Create your account/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create account' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Skip for now' }));

    expect(await screen.findByText(/What did you/i)).toBeInTheDocument();
  });
});
