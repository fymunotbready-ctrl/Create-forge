import type { ScreenName } from '../types';
import { Icon, type IconName } from './Icons';

interface Props {
  screen: ScreenName;
  onNavigate: (s: ScreenName) => void;
}

const TABS: { key: Exclude<ScreenName, 'studio'>; label: string; icon: IconName }[] = [
  { key: 'discover', label: 'Discover', icon: 'home' },
  { key: 'projects', label: 'Projects', icon: 'folder' },
  { key: 'market', label: 'Market', icon: 'store' },
  { key: 'profile', label: 'Profile', icon: 'user' },
];

export function BottomNav({ screen, onNavigate }: Props) {
  const left = TABS.slice(0, 2);
  const right = TABS.slice(2);
  return (
    <nav className="nav" aria-label="Main">
      {left.map((t) => (
        <button
          key={t.key}
          className={`nav-item ${screen === t.key ? 'active' : ''}`}
          onClick={() => onNavigate(t.key)}
          aria-current={screen === t.key ? 'page' : undefined}
          aria-label={t.label}
          title={t.label}
        >
          <Icon name={t.icon} size={21} />
        </button>
      ))}
      <button
        className={`nav-center ${screen === 'studio' ? 'active' : ''}`}
        onClick={() => onNavigate('studio')}
        aria-label="Create Studio"
        title="Create Studio"
        aria-current={screen === 'studio' ? 'page' : undefined}
      >
        <Icon name="plus" size={24} />
      </button>
      {right.map((t) => (
        <button
          key={t.key}
          className={`nav-item ${screen === t.key ? 'active' : ''}`}
          onClick={() => onNavigate(t.key)}
          aria-current={screen === t.key ? 'page' : undefined}
          aria-label={t.label}
          title={t.label}
        >
          <Icon name={t.icon} size={21} />
        </button>
      ))}
    </nav>
  );
}
