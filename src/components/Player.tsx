import { useEffect, useRef, useState } from 'react';
import { SCENES, type Creation } from '../types';
import { Icon } from './Icons';

interface Props {
  creation: Creation;
  onClose: () => void;
}

interface Moved {
  dx: number;
  dy: number;
}

export function Player({ creation, onClose }: Props) {
  const [bubble, setBubble] = useState<{ itemId: string; text: string } | null>(null);
  const [moved, setMoved] = useState<Record<string, Moved>>({});
  const [score, setScore] = useState(0);
  const [pops, setPops] = useState<Record<string, number>>({});
  const [collected, setCollected] = useState<string[]>([]);
  const timers = useRef<number[]>([]);
  const bubbleTimer = useRef<number | null>(null);

  useEffect(() => {
    const t = timers.current;
    return () => {
      t.forEach((id) => window.clearTimeout(id));
      if (bubbleTimer.current) window.clearTimeout(bubbleTimer.current);
    };
  }, []);

  const scene = SCENES[creation.scene] ?? SCENES.dusk;
  const hasScore = creation.rules.some((r) => r.action === 'score');

  function tap(itemId: string) {
    const itemRules = creation.rules.filter((r) => r.itemId === itemId);
    if (!itemRules.length) return;
    itemRules.forEach((r, idx) => {
      if (r.action === 'say' && r.text) {
        if (idx === 0) {
          setBubble({ itemId, text: r.text });
          if (bubbleTimer.current) window.clearTimeout(bubbleTimer.current);
          bubbleTimer.current = window.setTimeout(() => setBubble(null), 2800);
        }
      } else if (r.action === 'score') {
        const pts = r.points ?? 5;
        if (collected.includes(itemId)) return;
        setCollected((c) => [...c, itemId]);
        setScore((s) => s + pts);
        const id = window.setTimeout(() => {
          setPops((p) => {
            const next = { ...p };
            delete next[itemId];
            return next;
          });
        }, 380);
        timers.current.push(id);
        setPops((p) => ({ ...p, [itemId]: (p[itemId] ?? 0) + 1 }));
      } else if (r.action === 'move') {
        setMoved((m) => {
          const cur = m[itemId];
          if (cur) {
            const next = { ...m };
            delete next[itemId];
            return next;
          }
          return { ...m, [itemId]: { dx: r.dx ?? 0, dy: r.dy ?? 0 } };
        });
      }
    });
  }

  return (
    <div className="player" style={{ background: scene.css }} role="dialog" aria-label={creation.title}>
      <div className="player-stage">
        {/* soft decorative stars so empty scenes still feel alive */}
        {creation.items.length === 0 && (
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', padding: 32 }}>
            <div>
              <div style={{ fontSize: 46, marginBottom: 10 }}>✨</div>
              <strong style={{ display: 'block', fontSize: 20, fontWeight: 800 }}>Nothing here yet</strong>
              <span style={{ fontSize: 13.5, opacity: 0.78 }}>This creation has no scene items.</span>
            </div>
          </div>
        )}
        {creation.items.map((item, i) => {
          const mv = moved[item.id];
          const x = item.x + (mv?.dx ?? 0);
          const y = item.y + (mv?.dy ?? 0);
          const showBubble = bubble?.itemId === item.id;
          const bubbleLeft = Math.min(80, Math.max(20, x));
          return (
            <div key={item.id}>
              <button
                className={`player-item ${pops[item.id] ? 'pop' : ''}`}
                style={{
                  left: `${Math.min(94, Math.max(6, x))}%`,
                  top: `${Math.min(92, Math.max(8, y))}%`,
                  width: item.size,
                  height: item.size,
                  fontSize: item.size * 0.56,
                  zIndex: 2 + i,
                }}
                onClick={() => tap(item.id)}
                aria-label={item.label}
              >
                <span aria-hidden="true">{item.emoji}</span>
              </button>
              {showBubble && (
                <div
                  className="bubble"
                  style={{ left: `${bubbleLeft}%`, top: `calc(${Math.max(20, y - 4)}% - ${item.size / 2 + 8}px)` }}
                >
                  {bubble!.text}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="player-top">
        <button className="icon-btn sm dark" onClick={onClose} aria-label="Close player">
          <Icon name="close" size={18} />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15.5, fontWeight: 750, letterSpacing: '-0.015em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {creation.title}
          </div>
          <div style={{ fontSize: 11.5, fontWeight: 600, opacity: 0.75 }}>by {creation.authorName}</div>
        </div>
        {hasScore && (
          <div className="score-pill" aria-live="polite">
            <Icon name="sparkle" size={17} />
            {score}
          </div>
        )}
      </div>

      {creation.rules.length > 0 && !bubble && creation.items.length > 0 && (
        <div className="hint-pill">Tap the characters and props</div>
      )}

      <div className="player-bottom">
        <div className="player-card">
          <strong>{creation.tagline || 'A human-made experience'}</strong>
          <span>{creation.rules.length} interactions · {creation.items.length} scene items</span>
        </div>
      </div>
    </div>
  );
}
