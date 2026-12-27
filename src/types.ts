export type ScreenName = 'discover' | 'studio' | 'market' | 'projects' | 'profile';

export type AssetKind = 'character' | 'prop' | 'sound';

export interface AssetDef {
  id: string;
  name: string;
  kind: AssetKind;
  emoji: string;
  color: string;
  by: string;
  tone?: number;
}

export interface SceneItem {
  id: string;
  assetId: string;
  label: string;
  emoji: string;
  color: string;
  /** center position in percent of the stage */
  x: number;
  y: number;
  /** tile size in pixels */
  size: number;
}

export type RuleAction = 'say' | 'score' | 'move';

export interface Rule {
  id: string;
  itemId: string;
  action: RuleAction;
  text?: string;
  points?: number;
  dx?: number;
  dy?: number;
}

export interface Creation {
  id: string;
  title: string;
  tagline: string;
  category: string;
  cover: string;
  scene: string;
  authorId: string;
  authorName: string;
  authorColor: string;
  price: number;
  published: boolean;
  featured?: boolean;
  items: SceneItem[];
  rules: Rule[];
  likes: number;
  views: number;
  sales: number;
  updatedAt: number;
}

export interface ReportEntry {
  id: string;
  target: string;
  reason: string;
  details: string;
  at: number;
}

export interface SceneDef {
  name: string;
  css: string;
}

export const SCENES: Record<string, SceneDef> = {
  dusk: { name: 'Dusk', css: 'linear-gradient(165deg,#2b1e4a 0%,#6b3fa0 48%,#f0a35e 100%)' },
  forest: { name: 'Forest', css: 'linear-gradient(165deg,#0f2e24 0%,#1f5c3f 55%,#8fbf6a 100%)' },
  lagoon: { name: 'Lagoon', css: 'linear-gradient(165deg,#0b2a3c 0%,#1b6c86 55%,#7fd6c2 100%)' },
  ember: { name: 'Ember', css: 'linear-gradient(165deg,#3a0d12 0%,#a2321f 55%,#ffb347 100%)' },
  night: { name: 'Night', css: 'linear-gradient(165deg,#0a0f1f 0%,#1b2550 55%,#4d6bff 100%)' },
  candy: { name: 'Candy', css: 'linear-gradient(165deg,#3b1240 0%,#c2447e 55%,#ffd1a9 100%)' },
  paper: { name: 'Paper', css: 'linear-gradient(165deg,#e8dfcf 0%,#f7f1e6 55%,#d2bfa2 100%)' },
};

export const CATEGORIES = ['All', 'Story', 'Game', 'Puzzle', 'Experience', 'Comic'];
