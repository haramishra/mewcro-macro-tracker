import type { ReactNode } from "react";

/** Equal-width links with a pill that slides to the active one. `active` is -1 when none is. */
export function Segments({ active, count, children }: { active: number; count: number; children: ReactNode }) {
  return (
    <div className="relative grid" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 rounded-full bg-popover shadow-[0_1px_3px_oklch(0.3_0.03_270/0.18)] transition-[translate,opacity] duration-400 ease-fluid motion-reduce:transition-opacity contrast-more:border contrast-more:border-ink"
        style={{ width: `${100 / count}%`, translate: `${Math.max(0, active) * 100}% 0`, opacity: active < 0 ? 0 : 1 }}
      />
      {children}
    </div>
  );
}
