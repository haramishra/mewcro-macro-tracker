import type { ReactNode } from "react";

/** Equal-width links with a highlight that slides to the active one. `active` is -1 when none is. */
export function Segments({
  active,
  count,
  highlight,
  children,
}: {
  active: number;
  count: number;
  /** Classes that set the highlight apart from what is behind it. */
  highlight: string;
  children: ReactNode;
}) {
  return (
    <div className="relative grid" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
      <span
        aria-hidden
        className={`absolute inset-y-0 left-0 rounded-control ${highlight} transition-[translate,opacity] duration-400 ease-fluid motion-reduce:transition-opacity contrast-more:border contrast-more:border-ink`}
        style={{ width: `${100 / count}%`, translate: `${Math.max(0, active) * 100}% 0`, opacity: active < 0 ? 0 : 1 }}
      />
      {children}
    </div>
  );
}
