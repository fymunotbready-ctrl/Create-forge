import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { ScreenName } from '../types';
import { Icon, type IconName } from './Icons';
import { LiquidGlass } from './LiquidGlass';
import { useStore } from '../lib/store';

interface Props {
  screen: ScreenName;
  onNavigate: (s: ScreenName) => void;
}

const TABS: { key: ScreenName; label: string; icon: IconName }[] = [
  { key: 'discover', label: 'Discover', icon: 'home' },
  { key: 'projects', label: 'Projects', icon: 'folder' },
  { key: 'studio', label: 'Create', icon: 'plus' },
  { key: 'market', label: 'Explore', icon: 'grid' },
  { key: 'profile', label: 'Profile', icon: 'user' },
];

const PAD = 6;

export function BottomNav({ screen, onNavigate }: Props) {
  const store = useStore();
  const activeIndex = Math.max(
    0,
    TABS.findIndex((t) => t.key === screen),
  );
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const dragging = useRef(false);
  const suppressClick = useRef(false);
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const navigateRef = useRef(onNavigate);
  navigateRef.current = onNavigate;

  function indexFromX(clientX: number, nav: HTMLElement): number {
    const r = nav.getBoundingClientRect();
    const slot = (r.width - PAD * 2) / TABS.length;
    const i = Math.floor((clientX - r.left - PAD) / slot);
    return Math.min(TABS.length - 1, Math.max(0, i));
  }

  // Drag across the dock: the droplet follows the finger and the tab switches on release.
  // Window listeners are used instead of pointer capture so plain taps still reach the buttons.
  function handlePointerDown(e: ReactPointerEvent<HTMLElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const nav = e.currentTarget;
    const id = e.pointerId;
    const startX = e.clientX;
    let moved = false;
    dragging.current = true;
    suppressClick.current = false;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      if (!moved && Math.abs(ev.clientX - startX) > 6) moved = true;
      if (!moved) return;
      const i = indexFromX(ev.clientX, nav);
      setDragIndex((prev) => (prev === i ? prev : i));
    };

    const onEnd = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      dragging.current = false;
      if (moved) {
        suppressClick.current = true;
        window.setTimeout(() => {
          suppressClick.current = false;
        }, 90);
        if (ev.type !== 'pointercancel') {
          const target = TABS[indexFromX(ev.clientX, nav)];
          if (target.key !== screenRef.current) navigateRef.current(target.key);
        }
      }
      setDragIndex(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  }

  const dropIndex = dragIndex ?? activeIndex;

  return (
    <LiquidGlass
      as="nav"
      effect="clear"
      interactive
      adaptive
      colorScheme={store.theme}
      radius={34}
      className="nav"
      aria-label="Main"
      style={{ '--dock-i': dropIndex } as React.CSSProperties}
      onPointerDown={handlePointerDown}
    >
      <span className="dock-drop" aria-hidden="true" />
      {TABS.map((t, i) => (
        <button
          key={t.key}
          type="button"
          className={`nav-item${screen === t.key ? ' active' : ''}${dragIndex === i && dragging.current ? ' hover' : ''}${
            t.key === 'studio' ? ' nav-create' : ''
          }`}
          onClick={() => {
            if (suppressClick.current) return;
            onNavigate(t.key);
          }}
          aria-current={screen === t.key ? 'page' : undefined}
          aria-label={t.label}
          title={t.label}
        >
          <span className="dock-icon">
            <Icon name={t.icon} size={t.key === 'studio' ? 23 : 22} />
          </span>
          <span className="dock-label">{t.label}</span>
        </button>
      ))}
    </LiquidGlass>
  );
}
