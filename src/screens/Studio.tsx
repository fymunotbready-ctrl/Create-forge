import { useMemo, useRef, useState } from 'react';
import { ASSETS, SEED_CREATIONS } from '../data/seed';
import { CATEGORIES, SCENES, type AssetDef, type Creation, type Rule, type RuleAction, type SceneItem } from '../types';
import { money, playTone, uid } from '../lib/format';
import { blankCreation } from '../lib/factory';
import { useStore } from '../lib/store';
import { useToast } from '../lib/toast';
import { Icon } from '../components/Icons';
import { Sheet } from '../components/Sheet';

interface Props {
  projectId: string | null;
  onOpenProject: (id: string | null) => void;
  onPlay: (id: string) => void;
  onGoMarket: () => void;
}

const SCENE_COVER: Record<string, string> = {
  dusk: '/images/hero.jpg',
  forest: '/images/lantern.jpg',
  lagoon: '/images/garden.jpg',
  ember: '/images/race.jpg',
  night: '/images/neon.jpg',
  candy: '/images/comic.jpg',
  paper: '/images/pottery.jpg',
};

const TEMPLATES: { key: string; title: string; blurb: string; cover: string; scene: string; category: string }[] = [
  { key: 'lanterns', title: 'Lantern Story', blurb: 'A wanderer, a fox and a glowing lantern.', cover: '/images/lantern.jpg', scene: 'forest', category: 'Story' },
  { key: 'neon', title: 'Mini Game', blurb: 'A rocket, some gems and points to collect.', cover: '/images/neon.jpg', scene: 'night', category: 'Game' },
  { key: 'bloomway', title: 'Calm Scene', blurb: 'Flowers to tap and a friendly guide.', cover: '/images/garden.jpg', scene: 'lagoon', category: 'Experience' },
];

function cloneFromTemplate(tplId: string): Creation {
  const tpl = SEED_CREATIONS.find((c) => c.id === tplId)!;
  const base = blankCreation(tpl.title, tpl.scene);
  const map = new Map<string, string>();
  const items: SceneItem[] = tpl.items.map((i) => {
    const id = uid('i');
    map.set(i.id, id);
    return { ...i, id };
  });
  const rules: Rule[] = tpl.rules.map((r) => ({ ...r, id: uid('r'), itemId: map.get(r.itemId) ?? r.itemId }));
  return {
    ...base,
    title: `My ${tpl.title}`,
    tagline: tpl.tagline,
    category: tpl.category,
    cover: '',
    items,
    rules,
  };
}

const SIGNALS = ['Say something', 'Give points', 'Make it move'];

export function Studio({ projectId, onOpenProject, onPlay, onGoMarket }: Props) {
  const store = useStore();
  const { toast } = useToast();

  const project = useMemo(
    () => (projectId ? store.creations.find((c) => c.id === projectId && c.authorId === 'me') ?? null : null),
    [projectId, store.creations],
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [trayKind, setTrayKind] = useState<'character' | 'prop'>('character');
  const [sheet, setSheet] = useState<'rule' | 'publish' | 'library' | 'live' | null>(null);
  const [rulesVersion, setRulesVersion] = useState(0);
  void rulesVersion;

  // rule builder
  const [ruleItem, setRuleItem] = useState<string | null>(null);
  const [ruleAction, setRuleAction] = useState<RuleAction>('say');
  const [ruleText, setRuleText] = useState('');
  const [rulePoints, setRulePoints] = useState(10);
  const [ruleMove, setRuleMove] = useState<'up' | 'right' | 'left' | 'down'>('up');

  // publish builder
  const [price, setPrice] = useState(0);
  const [customPrice, setCustomPrice] = useState('');
  const [pubTagline, setPubTagline] = useState('');
  const [pubCategory, setPubCategory] = useState('Story');

  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; startX: number; startY: number; ox: number; oy: number; w: number; h: number } | null>(null);

  const myDrafts = useMemo(
    () => store.creations.filter((c) => c.authorId === 'me' && !c.published).sort((a, b) => b.updatedAt - a.updatedAt),
    [store.creations],
  );

  if (!project) {
    return (
      <StudioPicker
        drafts={myDrafts}
        onOpenProject={onOpenProject}
        onStart={(title, scene, templateId) => {
          const fresh = templateId ? cloneFromTemplate(templateId) : blankCreation(title, scene);
          if (templateId) fresh.title = `My ${title}`;
          store.saveCreation(fresh);
          onOpenProject(fresh.id);
        }}
      />
    );
  }

  const active: Creation = project;
  const items = active.items;
  const rules = active.rules;
  const selected = items.find((i) => i.id === selectedId) ?? null;
  const scene = SCENES[active.scene] ?? SCENES.dusk;
  const usedAssetIds = new Set(items.map((i) => i.assetId));

  function update(patch: Partial<Creation>) {
    store.saveCreation({ ...active, ...patch });
  }

  function addItem(asset: AssetDef) {
    if (!project) return;
    if (items.length >= 14) {
      toast('Scene is full — 14 items max');
      return;
    }
    const n = items.length;
    const item: SceneItem = {
      id: uid('i'),
      assetId: asset.id,
      label: asset.name,
      emoji: asset.emoji,
      color: asset.color,
      x: 26 + ((n * 19) % 48),
      y: 30 + ((n * 27) % 40),
      size: 56,
    };
    update({ items: [...items, item] });
    setSelectedId(item.id);
  }

  function resizeSelected(delta: number) {
    if (!selected) return;
    const size = Math.min(116, Math.max(34, selected.size + delta));
    update({ items: items.map((i) => (i.id === selected.id ? { ...i, size } : i)) });
  }

  function removeSelected() {
    if (!selected) return;
    update({
      items: items.filter((i) => i.id !== selected.id),
      rules: rules.filter((r) => r.itemId !== selected.id),
    });
    setSelectedId(null);
  }

  function onItemDown(e: React.PointerEvent<HTMLButtonElement>, item: SceneItem) {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = stageRef.current!.getBoundingClientRect();
    drag.current = { id: item.id, startX: e.clientX, startY: e.clientY, ox: item.x, oy: item.y, w: rect.width, h: rect.height };
    setSelectedId(item.id);
  }

  function onItemMove(e: React.PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d) return;
    const dx = ((e.clientX - d.startX) / d.w) * 100;
    const dy = ((e.clientY - d.startY) / d.h) * 100;
    const x = Math.min(92, Math.max(8, Math.round((d.ox + dx) * 10) / 10));
    const y = Math.min(86, Math.max(10, Math.round((d.oy + dy) * 10) / 10));
    update({ items: items.map((i) => (i.id === d.id ? { ...i, x, y } : i)) });
  }

  function onItemUp() {
    drag.current = null;
  }

  function openRuleSheet() {
    setRuleItem(selectedId ?? items[0]?.id ?? null);
    setRuleAction('say');
    setRuleText('');
    setRulePoints(10);
    setRuleMove('up');
    setSheet('rule');
  }

  function saveRule() {
    if (!ruleItem) return;
    let rule: Rule;
    if (ruleAction === 'say') {
      if (!ruleText.trim()) {
        toast('Write a line for the character to say');
        return;
      }
      rule = { id: uid('r'), itemId: ruleItem, action: 'say', text: ruleText.trim().slice(0, 120) };
    } else if (ruleAction === 'score') {
      rule = { id: uid('r'), itemId: ruleItem, action: 'score', points: rulePoints };
    } else {
      const moves = { up: [0, -10], down: [0, 10], left: [-12, 0], right: [12, 0] } as const;
      rule = { id: uid('r'), itemId: ruleItem, action: 'move', dx: moves[ruleMove][0], dy: moves[ruleMove][1] };
    }
    update({ rules: [...rules, rule] });
    setRulesVersion((v) => v + 1);
    setSheet(null);
    toast('Interaction added');
  }

  function openPublishSheet() {
    if (items.length === 0) {
      toast('Add a character or prop first');
      return;
    }
    setPrice(active.price || 0);
    setCustomPrice('');
    setPubTagline(active.tagline);
    setPubCategory(active.category);
    setSheet('publish');
  }

  function confirmPublish() {
    const finalPrice = customPrice.trim() !== '' ? Math.max(0, Math.min(99, Number(customPrice) || 0)) : price;
    const cover = active.cover || SCENE_COVER[active.scene] || '';
    store.saveCreation({ ...active, cover, tagline: pubTagline.trim() });
    store.publish(active.id, { price: Number(finalPrice.toFixed(2)), tagline: pubTagline.trim(), category: pubCategory });
    setSheet('live');
  }

  function preview() {
    if (items.length === 0) {
      toast('Add a character or prop first');
      return;
    }
    onPlay(active.id);
  }

  return (
    <>
      <div className="scroll">
        <header className="topbar topbar-center">
          <button className="icon-btn" onClick={() => onOpenProject(null)} aria-label="Back to studio home">
            <Icon name="back" size={19} />
          </button>
          <div className="wordmark">Studio</div>
          <button className="btn sm soft" onClick={preview}>
            <Icon name="play" size={13} /> Preview
          </button>
        </header>

        <div className="label" style={{ marginTop: 6 }}>
          {project.published ? 'Live on the marketplace' : 'Draft · autosaved'}
        </div>
        <input
          className="studio-title"
          value={project.title}
          onChange={(e) => update({ title: e.target.value || '' })}
          placeholder="Name your creation"
          maxLength={40}
          aria-label="Project title"
        />
        <div className="caption" style={{ marginTop: 4, marginBottom: 14 }}>
          {items.length} scene items · {rules.length} interactions
        </div>

        <div className="stage-wrap">
          <div
            ref={stageRef}
            className="stage"
            style={{ background: scene.css }}
            onPointerDown={() => setSelectedId(null)}
          >
            <span className="stage-badge">
              <span className={`pill ${project.published ? 'accent' : 'glass'}`}>{project.published ? '● Live' : 'Draft'}</span>
            </span>
            {items.map((item) => (
              <button
                key={item.id}
                className={`stage-item ${selectedId === item.id ? 'selected' : ''}`}
                style={{
                  left: `${item.x}%`,
                  top: `${item.y}%`,
                  width: item.size,
                  height: item.size,
                  fontSize: item.size * 0.56,
                }}
                onPointerDown={(e) => onItemDown(e, item)}
                onPointerMove={onItemMove}
                onPointerUp={onItemUp}
                onPointerCancel={onItemUp}
                aria-label={`${item.label} — drag to move`}
              >
                <span aria-hidden="true">{item.emoji}</span>
                <span className="tag">{item.label}</span>
              </button>
            ))}
            {items.length === 0 && <div className="stage-hint">Pick a character or prop below to place it</div>}
          </div>
        </div>

        <div className="tool-row" style={{ minHeight: 46 }}>
          {selected ? (
            <>
              <span className="pill" style={{ height: 38, maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'inline-block', lineHeight: '38px' }}>
                {selected.emoji} {selected.label}
              </span>
              <span style={{ flex: 1 }} />
              <button className="icon-btn sm" onClick={() => resizeSelected(-8)} aria-label="Make smaller">
                <Icon name="minus" size={17} />
              </button>
              <button className="icon-btn sm" onClick={() => resizeSelected(8)} aria-label="Make bigger">
                <Icon name="plus" size={17} />
              </button>
              <button className="icon-btn sm" style={{ color: 'var(--danger)' }} onClick={removeSelected} aria-label="Remove from scene">
                <Icon name="trash" size={16} />
              </button>
            </>
          ) : (
            <span className="caption">
              {items.length ? 'Tap an item to select it. Drag to move it around the stage.' : 'Empty stage — add an item below to begin.'}
            </span>
          )}
        </div>

        <div className="tool-row" style={{ marginTop: 4 }}>
          <span className="caption" style={{ marginRight: 4, flex: 'none' }}>Scene</span>
          <div className="chips" style={{ margin: 0, padding: 0, gap: 8 }}>
            {Object.entries(SCENES).map(([key, s]) => (
              <button
                key={key}
                className={`swatch ${project.scene === key ? 'active' : ''}`}
                style={{ background: s.css }}
                onClick={() => update({ scene: key })}
                aria-label={`${s.name} background`}
                title={s.name}
              />
            ))}
          </div>
        </div>

        <div className="section" style={{ marginTop: 20 }}>
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h2 className="h2" style={{ fontSize: 18 }}>Add to scene</h2>
            <button className="link" onClick={() => setSheet('library')}>
              <Icon name="layers" size={14} /> Asset library
            </button>
          </div>
          <div className="tray">
            <div className="row" style={{ gap: 6 }}>
              <button className={`chip ${trayKind === 'character' ? 'active' : ''}`} style={{ height: 34, padding: '0 14px', fontSize: 12.5 }} onClick={() => setTrayKind('character')}>
                Characters
              </button>
              <button className={`chip ${trayKind === 'prop' ? 'active' : ''}`} style={{ height: 34, padding: '0 14px', fontSize: 12.5 }} onClick={() => setTrayKind('prop')}>
                Props
              </button>
            </div>
            <div className="tray-items">
              {ASSETS.filter((a) => a.kind === trayKind).map((a) => (
                <button
                  key={a.id}
                  className={`tray-item ${usedAssetIds.has(a.id) ? 'used' : ''}`}
                  onClick={() => addItem(a)}
                  aria-label={`Add ${a.name}`}
                  title={a.name}
                >
                  <span aria-hidden="true">{a.emoji}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="section" style={{ marginTop: 20 }}>
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h2 className="h2" style={{ fontSize: 18 }}>Interactions</h2>
            <button className="link" onClick={openRuleSheet} style={{ color: 'var(--text)' }}>
              <Icon name="plus" size={15} /> Add rule
            </button>
          </div>
          {rules.length === 0 ? (
            <button className="card" style={{ width: '100%', textAlign: 'left', display: 'flex', gap: 12, alignItems: 'center', padding: 15 }} onClick={openRuleSheet}>
              <span style={{ width: 40, height: 40, borderRadius: 13, background: 'var(--accent-soft)', color: 'var(--accent)', display: 'grid', placeItems: 'center', flex: 'none' }}>
                <Icon name="bolt" size={19} />
              </span>
              <span style={{ flex: 1 }}>
                <span className="h3" style={{ display: 'block', fontSize: 14.5 }}>Bring the scene to life</span>
                <span className="caption">Add a tap rule: dialogue, points, or movement.</span>
              </span>
              <Icon name="chevron" size={17} />
            </button>
          ) : (
            <div className="stack-sm">
              {rules.map((r) => {
                const item = items.find((i) => i.id === r.itemId);
                return (
                  <div key={r.id} className="rule-row">
                    <span className="rule-ico" style={{ background: item?.color ? `${item.color}55` : undefined }}>{item?.emoji ?? '❔'}</span>
                    <div className="rule-text">
                      <b>{item ? item.label : 'Removed item'}</b>
                      <span>
                        {r.action === 'say'
                          ? `Tapped → says “${r.text}”`
                          : r.action === 'score'
                            ? `Tapped → adds ${r.points} points`
                            : 'Tapped → hops to a new spot'}
                      </span>
                    </div>
                    <button
                      className="icon-btn sm plain"
                      onClick={() => {
                        update({ rules: rules.filter((x) => x.id !== r.id) });
                        setRulesVersion((v) => v + 1);
                      }}
                      aria-label="Delete interaction"
                    >
                      <Icon name="trash" size={15} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="section" style={{ marginTop: 24 }}>
          {project.published ? (
            <div className="row">
              <button className="btn soft" onClick={() => onGoMarket()}>
                <Icon name="store" size={17} /> View listing
              </button>
              <button className="btn primary" onClick={openPublishSheet}>
                <Icon name="share" size={17} /> Update listing
              </button>
            </div>
          ) : (
            <div className="row">
              <button className="btn ghost" onClick={preview} style={{ flex: 'none', padding: '0 20px' }}>
                <Icon name="play" size={16} /> Preview
              </button>
              <button className="btn primary" onClick={openPublishSheet}>
                <Icon name="share" size={17} /> Publish
              </button>
            </div>
          )}
          <p className="caption" style={{ textAlign: 'center', marginTop: 12, color: 'var(--faint)' }}>
            {project.published ? 'Changes save straight to your live listing.' : 'Publishing puts it on the marketplace for people to play and buy.'}
          </p>
        </div>
      </div>

      {sheet === 'rule' && (
        <Sheet onClose={() => setSheet(null)}>
          <div className="sheet-head">
            <h2 className="h2">New interaction</h2>
            <button className="icon-btn sm plain" onClick={() => setSheet(null)} aria-label="Close">
              <Icon name="close" size={19} />
            </button>
          </div>
          <div className="field">
            <span>1 · When this item is tapped</span>
            <div className="chips" style={{ margin: 0, padding: 0 }}>
              {items.map((i) => (
                <button key={i.id} className={`chip ${ruleItem === i.id ? 'active' : ''}`} onClick={() => setRuleItem(i.id)}>
                  {i.emoji} {i.label.length > 14 ? `${i.label.slice(0, 13)}…` : i.label}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span>2 · Do this</span>
            <div className="opt-row">
              {(['say', 'score', 'move'] as RuleAction[]).map((a, idx) => (
                <button key={a} className={`opt ${ruleAction === a ? 'active' : ''}`} onClick={() => setRuleAction(a)}>
                  {SIGNALS[idx].split(' ')[0]}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span>3 · {ruleAction === 'say' ? 'Say this line' : ruleAction === 'score' ? 'Points to give' : 'Move where'}</span>
            {ruleAction === 'say' && (
              <textarea
                className="input"
                placeholder="“The pines remember every name…”"
                value={ruleText}
                onChange={(e) => setRuleText(e.target.value)}
                maxLength={120}
              />
            )}
            {ruleAction === 'score' && (
              <div className="opt-grid">
                {[5, 10, 15, 25].map((p) => (
                  <button key={p} className={`opt ${rulePoints === p ? 'active' : ''}`} onClick={() => setRulePoints(p)}>
                    +{p}
                  </button>
                ))}
              </div>
            )}
            {ruleAction === 'move' && (
              <div className="opt-grid">
                {(['up', 'right', 'left', 'down'] as const).map((d) => (
                  <button key={d} className={`opt ${ruleMove === d ? 'active' : ''}`} onClick={() => setRuleMove(d)}>
                    {d === 'up' ? '↑' : d === 'down' ? '↓' : d === 'left' ? '←' : '→'} {d}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button className="btn primary block" onClick={saveRule} disabled={!ruleItem}>
            <Icon name="check" size={18} /> Add interaction
          </button>
        </Sheet>
      )}

      {sheet === 'publish' && (
        <Sheet onClose={() => setSheet(null)}>
          <div className="sheet-head">
            <h2 className="h2">{project.published ? 'Update listing' : 'Publish to marketplace'}</h2>
            <button className="icon-btn sm plain" onClick={() => setSheet(null)} aria-label="Close">
              <Icon name="close" size={19} />
            </button>
          </div>
          <div className="card" style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 16 }}>
            <span style={{ width: 58, height: 58, borderRadius: 16, overflow: 'hidden', flex: 'none', background: scene.css, display: 'grid', placeItems: 'center', fontSize: 26 }}>
              {project.cover ? <img src={project.cover} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span>{items[0]?.emoji ?? '✨'}</span>}
            </span>
            <div style={{ minWidth: 0 }}>
              <div className="h3" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{project.title || 'Untitled'}</div>
              <div className="caption" style={{ marginTop: 2 }}>{items.length} items · {rules.length} interactions</div>
            </div>
          </div>
          <label className="field">
            <span>Short pitch</span>
            <textarea
              className="input"
              placeholder="What will people feel when they play it?"
              value={pubTagline}
              onChange={(e) => setPubTagline(e.target.value)}
              maxLength={120}
            />
          </label>
          <div className="field">
            <span>Category</span>
            <div className="chips" style={{ margin: 0, padding: 0 }}>
              {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                <button key={c} className={`chip ${pubCategory === c ? 'active' : ''}`} onClick={() => setPubCategory(c)}>
                  {c}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span>Price</span>
            <div className="opt-grid">
              {[0, 1.99, 2.99, 4.99].map((p) => (
                <button
                  key={p}
                  className={`opt ${customPrice === '' && price === p ? 'active' : ''}`}
                  onClick={() => {
                    setPrice(p);
                    setCustomPrice('');
                  }}
                >
                  {p === 0 ? 'Free' : money(p)}
                </button>
              ))}
            </div>
            <input
              className="input"
              style={{ marginTop: 10 }}
              type="number"
              min={0}
              max={99}
              step="0.5"
              inputMode="decimal"
              placeholder="Or set your own price (USD)"
              value={customPrice}
              onChange={(e) => setCustomPrice(e.target.value)}
            />
          </div>
          <button className="btn primary block" onClick={confirmPublish}>
            <Icon name="share" size={18} /> {project.published ? 'Save changes' : 'Publish now'}
          </button>
          {project.published && (
            <button
              className="btn ghost block"
              style={{ marginTop: 10 }}
              onClick={() => {
                store.unpublish(project.id);
                setSheet(null);
                toast('Moved back to drafts');
              }}
            >
              Unpublish
            </button>
          )}
        </Sheet>
      )}

      {sheet === 'live' && (
        <Sheet onClose={() => setSheet(null)}>
          <div style={{ textAlign: 'center', padding: '2px 4px 0' }}>
            <div className="success-ring">
              <Icon name="check" size={34} />
            </div>
            <h2 className="h2">You're live!</h2>
            <p className="muted" style={{ fontSize: 14, margin: '8px 0 20px' }}>
              “{project.title}” is now on the marketplace {project.price > 0 ? `at ${money(project.price)}` : 'for free'}. Players can find it in {project.category}.
            </p>
            <div className="row">
              <button className="btn soft" onClick={() => setSheet(null)}>
                Keep editing
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  setSheet(null);
                  onGoMarket();
                }}
              >
                <Icon name="store" size={17} /> View in Market
              </button>
            </div>
          </div>
        </Sheet>
      )}

      {sheet === 'library' && (
        <Sheet onClose={() => setSheet(null)}>
          <div className="sheet-head">
            <div>
              <h2 className="h2">Asset library</h2>
              <div className="caption" style={{ marginTop: 2 }}>Free, human-made art shared by the community</div>
            </div>
            <button className="icon-btn sm plain" onClick={() => setSheet(null)} aria-label="Close">
              <Icon name="close" size={19} />
            </button>
          </div>
          {(['character', 'prop', 'sound'] as const).map((kind) => (
            <div key={kind} style={{ marginBottom: 8 }}>
              <div className="eyebrow" style={{ margin: '8px 0 6px' }}>
                {kind === 'character' ? 'Characters' : kind === 'prop' ? 'Props' : 'Sounds'}
              </div>
              {ASSETS.filter((a) => a.kind === kind).map((a) => (
                <button
                  key={a.id}
                  className="asset-sheet-item"
                  onClick={() => {
                    if (a.kind === 'sound') {
                      playTone(a.tone ?? 440);
                      toast(`Playing “${a.name}”`);
                    } else {
                      addItem(a);
                      setSheet(null);
                      toast(`${a.name} added to the scene`);
                    }
                  }}
                >
                  <span className="asset-emoji" style={{ background: `${a.color}33` }}>{a.emoji}</span>
                  <span className="grow">
                    <strong>{a.name}</strong>
                    <small>
                      {kind === 'sound' ? 'Tap to preview' : usedAssetIds.has(a.id) ? 'In your scene · tap to add again' : 'Tap to add'} · by {a.by}
                    </small>
                  </span>
                  <span className="icon-btn sm" aria-hidden="true">
                    <Icon name={a.kind === 'sound' ? 'play' : 'plus'} size={15} />
                  </span>
                </button>
              ))}
            </div>
          ))}
        </Sheet>
      )}
    </>
  );
}

function StudioPicker({
  drafts,
  onOpenProject,
  onStart,
}: {
  drafts: Creation[];
  onOpenProject: (id: string | null) => void;
  onStart: (title: string, scene: string, templateId?: string) => void;
}) {
  const { toast } = useToast();
  return (
    <div className="scroll">
      <header className="topbar topbar-center">
        <span />
        <div className="wordmark">Studio</div>
        <span className="pill accent"><Icon name="sparkle" size={13} /> New</span>
      </header>
      <div className="intro">
        <div className="label">No code · pure imagination</div>
        <h1 className="display sm">Create <em>Studio</em></h1>
        <p className="intro-sub">Build scenes, add characters, set simple tap rules. Then publish and sell your work.</p>
      </div>

      <button
        className="tpl-card"
        style={{ background: 'linear-gradient(140deg,#4b2ea8 0%,#8b5cf6 52%,#f0a35e 100%)', minHeight: 150, textAlign: 'left' }}
        onClick={() => onStart('Untitled Idea', 'dusk')}
      >
        <span style={{ width: 44, height: 44, borderRadius: 15, background: 'var(--accent)', color: 'var(--accent-ink)', display: 'grid', placeItems: 'center', marginBottom: 12 }}>
          <Icon name="plus" size={24} />
        </span>
        <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', display: 'block' }}>Start something new</span>
        <span style={{ fontSize: 13, opacity: 0.82 }}>A blank stage and your imagination.</span>
      </button>

      <div className="section">
        <div className="section-head">
          <h2 className="h2">Start from a template</h2>
          <span className="caption">Editable</span>
        </div>
        <div className="stack">
          {TEMPLATES.map((t) => (
            <button key={t.key} className="tpl-card" onClick={() => onStart(t.title, t.scene, t.key)}>
              <img src={t.cover} alt="" />
              <span className="pill glass" style={{ alignSelf: 'flex-start', marginBottom: 8 }}>
                <Icon name="layers" size={13} /> {t.category}
              </span>
              <span style={{ fontSize: 18, fontWeight: 750, letterSpacing: '-0.02em', display: 'block' }}>{t.title}</span>
              <span style={{ fontSize: 12.5, opacity: 0.82 }}>{t.blurb}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h2 className="h2">Continue a draft</h2>
          <span className="caption">{drafts.length}</span>
        </div>
        {drafts.length === 0 ? (
          <div className="empty">
            <div className="big">✏️</div>
            <strong>No drafts right now</strong>
            <p>Your unfinished scenes will wait here.</p>
          </div>
        ) : (
          <div className="stack-sm">
            {drafts.map((c) => (
              <button key={c.id} className="feed-card" onClick={() => onOpenProject(c.id)}>
                <span className="project-thumb" style={{ width: 62, height: 62, borderRadius: 16, flex: 'none', display: 'grid', placeItems: 'center', overflow: 'hidden', background: (SCENES[c.scene] ?? SCENES.dusk).css }}>
                  {c.items[0]?.emoji ?? '✨'}
                </span>
                <span className="feed-body">
                  <strong>{c.title || 'Untitled'}</strong>
                  <span className="meta-line">
                    <span>{c.items.length} items</span>
                    <span>· {c.rules.length} rules</span>
                  </span>
                </span>
                <span className="icon-btn sm" aria-hidden="true" onClick={(e) => { e.stopPropagation(); toast('Open the draft to edit it'); }}>
                  <Icon name="pencil" size={15} />
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
