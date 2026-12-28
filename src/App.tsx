import { useCallback, useEffect, useRef, useState } from 'react';
import type { ScreenName } from './types';
import { useStore } from './lib/store';
import { BottomNav } from './components/BottomNav';
import { Player } from './components/Player';
import { Sheet } from './components/Sheet';
import { CreatorSheet } from './components/CreationSheet';
import { Discover } from './screens/Discover';
import { Studio } from './screens/Studio';
import { Marketplace } from './screens/Marketplace';
import { Projects } from './screens/Projects';
import { Profile } from './screens/Profile';
import { Welcome } from './screens/Welcome';
import { AuthSheet } from './components/AuthSheet';

export default function App() {
  const store = useStore();
  const path = window.location.pathname.replace(/\/+$/, '');
  const authRoute = path === '/login' || path === '/signup';
  const [guest, setGuest] = useState(() => {
    try {
      if (sessionStorage.getItem('cf_guest') === '1') return true;
      const q = new URLSearchParams(window.location.search);
      if (q.has('guest')) {
        sessionStorage.setItem('cf_guest', '1');
        return true;
      }
      // Visitors browse the real product first, like Duolingo. Sign up only when needed.
      if (!authRoute) {
        sessionStorage.setItem('cf_guest', '1');
        return true;
      }
    } catch {
      /* ignore */
    }
    return !authRoute;
  });
  const [screen, setScreen] = useState<ScreenName>('discover');
  const [studioId, setStudioId] = useState<string | null>(null);
  const [marketCategory, setMarketCategory] = useState('All');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [creatorId, setCreatorId] = useState<string | null>(null);
  const [pendingDetail, setPendingDetail] = useState<string | null>(null);
  const deepLinkDone = useRef(false);

  const playing = playingId ? store.creations.find((c) => c.id === playingId) ?? null : null;

  // Open a shared work link: /?work=<id>
  useEffect(() => {
    if (deepLinkDone.current || !store.ready) return;
    deepLinkDone.current = true;
    const id = new URLSearchParams(window.location.search).get('work');
    if (id) setPlayingId(id);
  }, [store.ready]);

  useEffect(() => {
    if (authRoute && store.user) window.history.replaceState(null, '', '/');
  }, [authRoute, store.user]);

  const openPlay = useCallback(
    (id: string) => {
      const c = store.creations.find((x) => x.id === id);
      if (!c) return;
      if (c.authorId !== store.user?.sub && c.status === 'published') store.addView(id);
      setPlayingId(id);
    },
    [store],
  );

  function openEdit(id: string) {
    setStudioId(id);
    setScreen('studio');
  }

  function goMarket(category = 'All') {
    setPendingDetail(null);
    setMarketCategory(category);
    setScreen('market');
  }

  function navigate(next: ScreenName) {
    if (next === 'studio') setStudioId(null);
    setScreen(next);
    if (next === 'market') {
      setPendingDetail(null);
      setMarketCategory('All');
    }
  }

  if (!store.ready) {
    return (
      <div className="splash">
        <div className="wordmark">CreateForge</div>
        <div className="caption">Loading…</div>
      </div>
    );
  }

  if (!store.user && (authRoute || !guest)) {
    return (
      <Welcome
        mode={path === '/signup' ? 'signup' : 'login'}
        onAuthed={() => { window.location.href = '/'; }}
        onGuest={() => {
          setGuest(true);
          try {
            sessionStorage.setItem('cf_guest', '1');
          } catch {
            /* ignore */
          }
          if (authRoute) window.history.replaceState(null, '', '/');
        }}
      />
    );
  }

  return (
    <>
      <div className="screen" key={`${screen}-${studioId ?? ''}`}>
        {screen === 'discover' && (
          <Discover
            onPlay={openPlay}
            onOpenCreator={setCreatorId}
            onGoMarket={goMarket}
            onGoProfile={() => setScreen(store.user ? 'profile' : 'discover')}
            onGoUpload={() => navigate('studio')}
          />
        )}
        {screen === 'studio' && (
          <Studio
            projectId={studioId}
            onOpenProject={setStudioId}
            onView={openPlay}
            onGoProjects={() => setScreen('projects')}
          />
        )}
        {screen === 'market' && (
          <Marketplace
            initialCategory={marketCategory}
            initialDetail={pendingDetail}
            onPlay={openPlay}
          />
        )}
        {screen === 'projects' && <Projects onEdit={openEdit} onPlay={openPlay} onNew={() => navigate('studio')} />}
        {screen === 'profile' && <Profile onPlay={openPlay} onEdit={openEdit} />}
      </div>

      {!playing && <BottomNav screen={screen} onNavigate={navigate} />}

      {playing && <Player creation={playing} onClose={() => setPlayingId(null)} />}

      {store.authGate && <AuthSheet />}

      {creatorId && (
        <Sheet onClose={() => setCreatorId(null)}>
          <CreatorSheet
            authorId={creatorId}
            onClose={() => setCreatorId(null)}
            onOpen={(id) => {
              setCreatorId(null);
              if (store.creations.some((c) => c.id === id)) {
                openPlay(id);
              } else {
                setPendingDetail(id);
                setMarketCategory('All');
                setScreen('market');
              }
            }}
            onPlay={(id) => {
              setCreatorId(null);
              openPlay(id);
            }}
          />
        </Sheet>
      )}
    </>
  );
}
