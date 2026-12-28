import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type HTMLAttributes,
  type PointerEvent as ReactPointerEvent,
} from 'react';

/**
 * Liquid Glass for the web, modeled on @callstack/liquid-glass (effect="clear" | "regular",
 * interactive, tintColor, colorScheme). The lens is real: a capsule SDF normal map is drawn
 * to a canvas and fed into an SVG <feDisplacementMap> that bends the live backdrop at the
 * bezel, while the center stays crisp.
 */

export type LiquidGlassEffect = 'clear' | 'regular';

export interface LiquidGlassProps extends Omit<HTMLAttributes<HTMLElement>, 'color'> {
  effect?: LiquidGlassEffect;
  interactive?: boolean;
  tintColor?: string;
  colorScheme?: 'light' | 'dark';
  radius?: number;
  as?: ElementType;
  /** Bezel thickness as a fraction of the glass height (edge refraction band). Default 0.34. */
  bezel?: number;
  /** Refraction strength as a fraction of height. Default 0.85. */
  strength?: number;
  /** Sample the content behind the glass and adapt ink/scrim (iOS HIG adaptive legibility). */
  adaptive?: boolean;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const mapCache = new Map<string, string>();
let hostSvg: SVGSVGElement | null = null;

function getHost(): SVGSVGElement {
  if (hostSvg && hostSvg.isConnected) return hostSvg;
  hostSvg = document.createElementNS(SVG_NS, 'svg');
  hostSvg.setAttribute('aria-hidden', 'true');
  hostSvg.setAttribute('data-liquid-glass', '');
  hostSvg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  document.body.appendChild(hostSvg);
  return hostSvg;
}

let lensSupport: boolean | null = null;

/**
 * True only on Chromium, where an SVG filter inside backdrop-filter bends the backdrop.
 * Safari and Firefox answer yes to CSS.supports('backdrop-filter', 'url(#a)') and then
 * drop the whole declaration, blur included (WebKit bug 245510). Every browser on iPhone
 * and iPad is WebKit, so it must never get the lens value. Those engines get a clean
 * plain-blur glass, and the lens stays an enhancement on top.
 */
export function supportsLens(): boolean {
  if (lensSupport !== null) return lensSupport;
  lensSupport = false;
  if (typeof window === 'undefined' || typeof CSS === 'undefined' || !CSS.supports) {
    return lensSupport;
  }
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const ios =
    /iPad|iPhone|iPod/.test(ua) ||
    /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) ||
    (/Macintosh/.test(ua) && 'ontouchend' in document);
  const firefox = /Firefox\//.test(ua);
  const chromium = /Chrome\/|Chromium\/|HeadlessChrome\/|Edg\/|OPR\//.test(ua);
  if (ios || firefox || !chromium) return lensSupport;
  try {
    lensSupport =
      CSS.supports('backdrop-filter', 'url("#a")') || CSS.supports('-webkit-backdrop-filter', 'url("#a")');
  } catch {
    lensSupport = false;
  }
  return lensSupport;
}

/** Signed-distance-field map of a rounded capsule. R/G store the inward bend direction. */
function lensMap(w: number, h: number, r: number, bezel: number): string {
  const key = `${w}x${h}:${r}:${bezel}`;
  const cached = mapCache.get(key);
  if (cached) return cached;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(w, h);
  const hx = w / 2 - r;
  const hy = h / 2 - r;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const qx = Math.abs(px - w / 2) - hx;
      const qy = Math.abs(py - h / 2) - hy;
      const ax = Math.max(qx, 0);
      const ay = Math.max(qy, 0);
      const dist = Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - r;
      let nx = 0;
      let ny = 0;
      if (ax > 0 || ay > 0) {
        const l = Math.hypot(ax, ay) || 1;
        nx = Math.sign(px - w / 2) * (ax / l);
        ny = Math.sign(py - h / 2) * (ay / l);
      } else if (qx > qy) {
        nx = Math.sign(px - w / 2);
      } else {
        ny = Math.sign(py - h / 2);
      }
      const depth = Math.max(0, Math.min(1, -dist / bezel));
      const bend = Math.pow(1 - depth, 2.2); // 1 at the rim, 0 inside the bezel
      const i = (y * w + x) * 4;
      img.data[i] = 128 - nx * bend * 120;
      img.data[i + 1] = 128 - ny * bend * 120;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const url = cv.toDataURL('image/png');
  mapCache.set(key, url);
  return url;
}

let lumCanvas: HTMLCanvasElement | null = null;

function imageLum(img: HTMLImageElement): number | null {
  try {
    if (!lumCanvas) {
      lumCanvas = document.createElement('canvas');
      lumCanvas.width = 4;
      lumCanvas.height = 4;
    }
    const ctx = lumCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.clearRect(0, 0, 4, 4);
    ctx.drawImage(img, 0, 0, 4, 4);
    const d = ctx.getImageData(0, 0, 4, 4).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) {
      sum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
    }
    return sum / (d.length / 4);
  } catch {
    return null;
  }
}

/** Average relative luminance (0..1) of what sits behind the given points. */
function sampleLuminance(el: HTMLElement): number | null {
  const r = el.getBoundingClientRect();
  if (r.width < 8 || r.height < 8) return null;
  const pts: [number, number][] = [
    [r.left + r.width * 0.12, r.top + r.height / 2],
    [r.left + r.width * 0.38, r.top + r.height / 2],
    [r.left + r.width * 0.62, r.top + r.height / 2],
    [r.left + r.width * 0.88, r.top + r.height / 2],
  ];
  let total = 0;
  let n = 0;
  for (const [x, y] of pts) {
    const stack = document
      .elementsFromPoint(x, y)
      .filter((node) => node !== el && !el.contains(node))
      .slice(0, 8);
    let done = false;
    for (const node of stack) {
      if (done) break;
      if (node instanceof HTMLImageElement) {
        if (node.complete && node.naturalWidth) {
          const lum = imageLum(node);
          if (lum !== null) {
            total += lum;
            n++;
            done = true;
          }
        }
        continue;
      }
      if (node instanceof HTMLElement) {
        const bg = getComputedStyle(node).backgroundColor;
        const m = bg.match(/rgba?\(([^)]+)\)/);
        if (m) {
          const parts = m[1].split(',').map((v) => parseFloat(v));
          const alpha = parts.length > 3 ? parts[3] : 1;
          if (alpha > 0.5) {
            total +=
              (0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2]) / 255;
            n++;
            done = true;
          }
        }
      }
    }
  }
  if (!n) return null;
  return total / n;
}

export function LiquidGlass({
  effect = 'clear',
  interactive = false,
  tintColor,
  colorScheme = 'dark',
  radius = 34,
  as: Tag = 'div',
  bezel = 0.34,
  strength = 0.85,
  adaptive = false,
  className = '',
  style,
  children,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onPointerLeave,
  ...rest
}: LiquidGlassProps) {
  const rawId = useId();
  const filterId = `lg-lens-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const ref = useRef<HTMLElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [lensOn, setLensOn] = useState(false);
  const [pressed, setPressed] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const w = Math.round(r.width);
      const h = Math.round(r.height);
      if (w > 8 && h > 8) setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setLensOn(supportsLens());
  }, []);

  // Adaptive luminosity: switch ink and scrim by the brightness behind the glass.
  useEffect(() => {
    if (!adaptive) return;
    const el = ref.current;
    if (!el) return;
    let timer = 0;
    const run = () => {
      timer = 0;
      const lum = sampleLuminance(el);
      if (lum === null) return;
      const mode = lum > 0.52 ? 'light' : 'dark';
      if (el.dataset.lum !== mode) el.dataset.lum = mode;
    };
    const schedule = () => {
      if (timer) return;
      timer = window.setTimeout(run, 160);
    };
    schedule();
    const onScroll = () => schedule();
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    const iv = window.setInterval(schedule, 900);
    return () => {
      if (timer) window.clearTimeout(timer);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
      ro.disconnect();
      window.clearInterval(iv);
    };
  }, [adaptive]);

  // Build / update the SVG displacement filter for this glass element.
  useEffect(() => {
    if (!lensOn || !size) return;
    const host = getHost();
    let filter = document.getElementById(filterId) as SVGFilterElement | null;
    if (!filter) {
      filter = document.createElementNS(SVG_NS, 'filter');
      filter.id = filterId;
      host.appendChild(filter);
    }
    filter.setAttribute('x', '0');
    filter.setAttribute('y', '0');
    filter.setAttribute('width', '100%');
    filter.setAttribute('height', '100%');
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    filter.replaceChildren();

    const r = Math.min(radius, size.h / 2);
    const map = lensMap(size.w, size.h, r, Math.max(6, Math.round(size.h * bezel)));
    const feImage = document.createElementNS(SVG_NS, 'feImage');
    feImage.setAttribute('href', map);
    feImage.setAttribute('x', '0');
    feImage.setAttribute('y', '0');
    feImage.setAttribute('width', String(size.w));
    feImage.setAttribute('height', String(size.h));
    feImage.setAttribute('preserveAspectRatio', 'none');
    feImage.setAttribute('result', 'map');
    filter.appendChild(feImage);

    const disp = document.createElementNS(SVG_NS, 'feDisplacementMap');
    disp.setAttribute('in', 'SourceGraphic');
    disp.setAttribute('in2', 'map');
    disp.setAttribute('scale', String(Math.max(22, Math.round(size.h * strength))));
    disp.setAttribute('xChannelSelector', 'R');
    disp.setAttribute('yChannelSelector', 'G');
    filter.appendChild(disp);

    return () => {
      filter?.remove();
    };
  }, [lensOn, size, filterId, radius, bezel, strength]);

  const lensReady = lensOn && !!size;
  const baseBlur = effect === 'regular' ? 9 : 1.6;
  // Clean frosted material for engines without the lens (iPhone Safari, Firefox).
  // No url() here: Safari drops the whole value when it sees one.
  const fallbackBackdrop =
    effect === 'regular'
      ? 'blur(26px) saturate(170%) brightness(1.02)'
      : 'blur(22px) saturate(180%) brightness(1.02)';
  const backdrop = lensReady
    ? `url(#${filterId}) blur(${baseBlur}px) saturate(1.35)`
    : fallbackBackdrop;

  const rootStyle = {
    borderRadius: radius,
    ...(tintColor ? { '--lg-tint': tintColor } : null),
    ...style,
  } as CSSProperties;

  const handleDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (interactive) setPressed(true);
    onPointerDown?.(e);
  };
  const handleUp = (e: ReactPointerEvent<HTMLElement>) => {
    if (interactive) setPressed(false);
    onPointerUp?.(e);
  };
  const handleCancel = (e: ReactPointerEvent<HTMLElement>) => {
    if (interactive) setPressed(false);
    onPointerCancel?.(e);
  };
  const handleLeave = (e: ReactPointerEvent<HTMLElement>) => {
    if (interactive) setPressed(false);
    onPointerLeave?.(e);
  };

  const Comp = Tag as ElementType;

  return (
    <Comp
      ref={ref as never}
      className={`lg lg-${effect} lg-${colorScheme}${interactive ? ' lg-interactive' : ''}${lensReady ? ' lg-has-lens' : ' lg-fallback'} ${className}`.trim()}
      style={rootStyle}
      data-pressed={pressed ? '' : undefined}
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleCancel}
      onPointerLeave={handleLeave}
      {...rest}
    >
      <span
        className="lg-lens"
        aria-hidden="true"
        style={{ backdropFilter: backdrop, WebkitBackdropFilter: backdrop }}
      />
      <span
        className="lg-scrim"
        aria-hidden="true"
        style={tintColor ? { background: tintColor } : undefined}
      />
      <span className="lg-rim" aria-hidden="true" />
      {children}
    </Comp>
  );
}
