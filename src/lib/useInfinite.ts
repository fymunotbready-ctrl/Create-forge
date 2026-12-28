import { useEffect, useRef, useState } from 'react';

/**
 * Render a list in batches as the user scrolls, like X/Instagram feeds.
 * `items` is the full (already-filtered) list. Returns the visible slice
 * and a ref to attach to a sentinel element placed after the list.
 */
export function useInfinite<T>(items: T[], batchSize = 12) {
  const [count, setCount] = useState(() => Math.min(batchSize, items.length));
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Reset the visible window whenever the underlying list changes
  // (filter, search, category, etc.).
  useEffect(() => {
    setCount(Math.min(batchSize, items.length));
  }, [items, batchSize]);

  // Watch the sentinel and load the next batch when it scrolls into view.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setCount((c) => {
            const next = Math.min(items.length, c + batchSize);
            return next === c ? c : next;
          });
        }
      },
      { rootMargin: '400px 0px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [items, batchSize]);

  return {
    visible: items.slice(0, count),
    hasMore: count < items.length,
    sentinelRef,
  };
}
