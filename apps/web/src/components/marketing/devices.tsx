'use client';

import { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Merge so a caller's `absolute` replaces the frame's default `relative`.
const cx = (...args: Parameters<typeof clsx>) => twMerge(clsx(...args));

/**
 * Renders children on a fixed-size canvas (default 1280×800) and scales it to
 * the container width, so product screens look identical at every breakpoint.
 */
export function ScaledScreen({ width = 1280, height = 800, children }: { width?: number; height?: number; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    const update = () => setScale(node.clientWidth / width);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [width]);
  return (
    <div ref={box} className="relative w-full overflow-hidden" style={{ aspectRatio: `${width} / ${height}` }}>
      <div
        className="absolute left-0 top-0 origin-top-left transition-opacity duration-300"
        style={{ width, height, transform: `scale(${scale})`, opacity: scale ? 1 : 0 }}
      >
        {children}
      </div>
    </div>
  );
}

export function Laptop({ children, className, label }: { children: React.ReactNode; className?: string; label?: string }) {
  // Bezel, radius and base scale with the laptop's width so it stays slim on phones.
  return (
    <figure className={cx('relative', className)} aria-label={label}>
      <div className="rounded-t-[2.2%_3.4%] bg-ink-900 p-[0.9%] pb-[1.3%] shadow-[0_30px_60px_-30px_rgb(29_25_21/0.45)] sm:p-[1.2%] sm:pb-[1.7%]">
        <div className="mx-auto mb-[0.7%] hidden h-1.5 w-1.5 rounded-full bg-ink-700 sm:block" aria-hidden />
        <div className="overflow-hidden rounded-[0.6%/0.95%] bg-white">{children}</div>
      </div>
      <div className="relative mx-[-3%] h-[1.4vw] max-h-4 min-h-[6px] rounded-b-[40%_100%] bg-gradient-to-b from-ink-300 to-ink-400" aria-hidden>
        <div className="absolute left-1/2 top-0 h-1/2 w-[14%] -translate-x-1/2 rounded-b-md bg-ink-500/50" />
      </div>
    </figure>
  );
}

export function Phone({ children, className, label }: { children: React.ReactNode; className?: string; label?: string }) {
  // The wrapper is a size container, so bezel, corners and island are measured
  // in cqw: a share of the phone's own width (CSS % padding would use the
  // parent's width and look thick on a small phone inside a wide layout).
  return (
    <div className={cx('relative', className)} style={{ containerType: 'inline-size' }}>
      <figure
        className="relative w-full rounded-[14cqw] bg-ink-900 p-[2.5cqw] shadow-[0_24px_48px_-20px_rgb(29_25_21/0.5)]"
        aria-label={label}
      >
        <div className="relative overflow-hidden rounded-[11.5cqw] bg-ink-50">
          <div className="absolute left-1/2 top-[3cqw] z-10 h-[6.5cqw] w-[27cqw] -translate-x-1/2 rounded-full bg-ink-900" aria-hidden />
          {children}
        </div>
      </figure>
    </div>
  );
}
