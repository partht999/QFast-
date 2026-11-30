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
  return (
    <figure className={cx('relative', className)} aria-label={label}>
      <div className="rounded-t-[18px] bg-ink-900 p-[1.6%] pb-[2.2%] shadow-[0_40px_80px_-30px_rgb(29_25_21/0.55)] ring-1 ring-black/40">
        <div className="mx-auto mb-[0.9%] h-1.5 w-1.5 rounded-full bg-ink-700" aria-hidden />
        <div className="overflow-hidden rounded-[6px] bg-white">{children}</div>
      </div>
      <div className="relative mx-[-6%] h-3 rounded-b-[14px] bg-gradient-to-b from-ink-300 to-ink-400 sm:h-4" aria-hidden>
        <div className="absolute left-1/2 top-0 h-1.5 w-[16%] -translate-x-1/2 rounded-b-lg bg-ink-500/60" />
      </div>
    </figure>
  );
}

export function Phone({ children, className, label }: { children: React.ReactNode; className?: string; label?: string }) {
  return (
    <figure className={cx('relative rounded-[34px] bg-ink-900 p-[7px] shadow-[0_30px_60px_-24px_rgb(29_25_21/0.6)] ring-1 ring-black/40', className)} aria-label={label}>
      <div className="relative overflow-hidden rounded-[28px] bg-ink-50">
        <div className="absolute left-1/2 top-2 z-10 h-[18px] w-[34%] -translate-x-1/2 rounded-full bg-ink-900" aria-hidden />
        {children}
      </div>
    </figure>
  );
}
