import { ViewTransition } from "react";
import { OpeningFace } from "./opening-face";

const POINTS = 25;

/** A wave as wide as the screen and one half as wide, moved by --tilt and --chop. See `.slosh` in globals.css. */
const SURFACE = Array.from({ length: POINTS }, (_, i) => {
  const x = i / (POINTS - 1);
  const tilt = Math.cos(Math.PI * x).toFixed(3);
  const chop = Math.cos(2 * Math.PI * x).toFixed(3);
  return `${(x * 100).toFixed(2)}% calc((1 - var(--level)) * 100% + (var(--tilt) * ${tilt} + var(--chop) * ${chop}) * var(--wave))`;
}).join();

/**
 * Looks like <Opening>, for a Suspense fallback. React doesn't run a fallback that arrives with the page,
 * so all of its movement is CSS.
 */
export function StreamedOpening({ text }: { text: string }) {
  const face = <OpeningFace text={text} className="slosh-face" />;
  return (
    <ViewTransition exit="opening" default="none">
      <div role="status" className="fixed inset-0 z-50 overflow-hidden bg-primary text-primary-foreground">
        {face}
        <div
          aria-hidden
          inert
          className="slosh absolute inset-0 bg-food text-ink"
          style={{ clipPath: `polygon(${SURFACE}, 100% 100%, 0% 100%)` }}
        >
          {face}
        </div>
      </div>
    </ViewTransition>
  );
}
