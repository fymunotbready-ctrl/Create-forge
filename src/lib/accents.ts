// Accent choices for Settings. Values are Apple UIKit system colors only:
// light / dark base, plus the accessible light variant used for text and the
// wordmark on white so every accent stays readable.
export const ACCENTS = [
  { id: 'pink', label: 'Pink', light: '#ff2d55', dark: '#ff375f', lightInk: '#ff2d55' },
  { id: 'red', label: 'Red', light: '#ff3b30', dark: '#ff453a', lightInk: '#d70015' },
  { id: 'orange', label: 'Orange', light: '#ff9500', dark: '#ff9f0a', lightInk: '#c93400' },
  { id: 'green', label: 'Green', light: '#34c759', dark: '#30d158', lightInk: '#248a3d' },
  { id: 'teal', label: 'Teal', light: '#30b0c7', dark: '#40c8e0', lightInk: '#008299' },
  { id: 'blue', label: 'Blue', light: '#007aff', dark: '#0a84ff', lightInk: '#0040dd' },
  { id: 'purple', label: 'Purple', light: '#af52de', dark: '#bf5af2', lightInk: '#8944ab' },
] as const;

export type AccentId = (typeof ACCENTS)[number]['id'];

export const ACCENT_KEY = 'cf_accent';

export function isAccentId(value: unknown): value is AccentId {
  return ACCENTS.some((a) => a.id === value);
}

export function loadAccent(): AccentId {
  try {
    const saved = localStorage.getItem(ACCENT_KEY);
    if (isAccentId(saved)) return saved;
  } catch {
    /* ignore */
  }
  return 'pink';
}
