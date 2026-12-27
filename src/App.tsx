import { useState } from 'react';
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

export default function App() {
  const store = useStore();
  const [screen, setScreen] = useState<ScreenName>('discover');
  const [studioId, setStudioId] = useState<string | null>(null);
  const [marketCategory, setMarketCategory] = useState('All');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [creatorId, setCreatorId] = useState<string | null>(null);
  const [pendingDetail, setPendingDetail] = useState<string | null>(null);

  const playing = playingId ? store.creations.find((c) => c.id === playingId) ?? null : null;

  function openPlay(id: string) {
    const c = store.creations.find((x) => x.id === id);
    if (!c) return;
    if (c.authorId !== 'me') store.addView(id);
    setPlayingId(id);
  }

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
    setScreen(next);
    if (next === 'market') {
      setPendingDetail(null);
      setMarketCategory('All');
    }
  }

  return (
    <>
      <div className="screen" key={`${screen}`}>
        {screen === 'discover' && (
          <Discover
            onPlay={openPlay}
            onOpenCreator={setCreatorId}
            onGoMarket={goMarket}
            onGoProfile={() => setScreen('profile')}
          />
        )}
        {screen === 'studio' && (
          <Studio
            key={studioId ?? 'picker'}
            projectId={studioId}
            onOpenProject={setStudioId}
            onPlay={openPlay}
            onGoMarket={() => goMarket('All')}
          />
        )}
        {screen === 'market' && (
          <Marketplace
            key={`${marketCategory}-${pendingDetail ?? ''}`}
            initialCategory={marketCategory}
            initialDetail={pendingDetail}
            onPlay={openPlay}
          />
        )}
        {screen === 'projects' && <Projects onEdit={openEdit} onPlay={openPlay} />}
        {screen === 'profile' && <Profile onPlay={openPlay} onEdit={openEdit} />}
      </div>

      {!playing && <BottomNav screen={screen} onNavigate={navigate} />}

      {playing && <Player creation={playing} onClose={() => setPlayingId(null)} />}

      {creatorId && (
        <Sheet onClose={() => setCreatorId(null)}>
          <CreatorSheet
            authorId={creatorId}
            onClose={() => setCreatorId(null)}
            onOpen={(id) => {
              setCreatorId(null);
              setPendingDetail(id);
              setMarketCategory('All');
              setScreen('market');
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
