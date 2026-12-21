"use client";

import { useEffect, useRef } from "react";

/** Where each floating request sits in the hero: x, y in percent, depth 0 (far) to 2 (near). */
const SLOTS: { x: number; y: number; depth: 0 | 1 | 2 }[] = [
  { x: 7, y: 20, depth: 1 },
  { x: 72, y: 14, depth: 2 },
  { x: 80, y: 58, depth: 1 },
  { x: 4, y: 66, depth: 2 },
  { x: 60, y: 82, depth: 0 },
  { x: 22, y: 86, depth: 1 },
  { x: 30, y: 8, depth: 0 },
  { x: 88, y: 34, depth: 0 },
];

/**
 * The hero backdrop: slow colour fields with requests in several languages
 * drifting over them. The scene leans a little toward the pointer.
 */
export function HeroScene({ chips }: { chips: string[] }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const onMove = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = node.getBoundingClientRect();
        node.style.setProperty("--px", ((event.clientX - rect.left) / rect.width - 0.5).toFixed(3));
        node.style.setProperty("--py", ((event.clientY - rect.top) / rect.height - 0.5).toFixed(3));
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={ref} className="mk-scene" aria-hidden="true">
      <span className="mk-orb mk-orb--a" />
      <span className="mk-orb mk-orb--b" />
      <span className="mk-orb mk-orb--c" />
      <span className="mk-orb mk-orb--d" />
      {chips.slice(0, SLOTS.length).map((chip, index) => {
        const slot = SLOTS[index];
        return (
          <span
            key={chip}
            className={`mk-chip mk-chip--d${slot.depth}`}
            style={{ left: `${slot.x}%`, top: `${slot.y}%`, "--i": index } as React.CSSProperties}
          >
            <span className="mk-chip__body">{chip}</span>
          </span>
        );
      })}
    </div>
  );
}
