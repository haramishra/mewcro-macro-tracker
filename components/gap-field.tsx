"use client";

import { useEffect, useState, type ReactNode } from "react";
import { dayGap, type DayGap } from "@/lib/deficit";
import { num } from "@/lib/format";
import { Level } from "./level";

/** Colors of the food once there is too much of it. Ink stands for a surplus, as it does in the charts. */
const SHEETS: Partial<Record<DayGap["kind"], string>> = {
  over: "bg-over text-ink",
  surplus: "bg-ink text-page",
};

const DURATION_MS = 800;
let lastFigure: number | null = null;

/** Counts from the figure that was on screen before, whichever day that was. */
function useCount(value: number): number {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const from = lastFigure ?? value;
    lastFigure = value;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let start: number | null = null;
    let frame = requestAnimationFrame(function step(time) {
      start ??= time;
      const t = still || from === value ? 1 : Math.min(1, (time - start) / DURATION_MS);
      setShown(from + (value - from) * (1 - (1 - t) ** 4));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return shown;
}

/**
 * The day as a picture. The top edge is maintenance and the bottom is zero.
 * Food rises from below, and the red left above it is the deficit. The figure is
 * what is left of the target today, and the deficit once the day is finished.
 */
export function GapField({
  isToday,
  logged,
  eaten,
  maintenance,
  planned,
  nav,
  children,
}: {
  isToday: boolean;
  /** False when the day has no meals, which isn't the same as eating nothing. */
  logged: boolean;
  eaten: number;
  maintenance: number;
  planned: number;
  nav: ReactNode;
  children: ReactNode;
}) {
  const gap = dayGap({ eaten, logged, isToday, maintenance, planned });
  const figure = useCount(gap.figure ?? 0);
  const target = maintenance - planned;

  const face = (
    <div className="wrap absolute inset-0">
      <div className="relative h-full lg:mr-[31rem]">
        <p className="absolute top-4 right-0 text-right text-sm leading-tight lg:top-6">
          Maintenance
          <span className="block text-base font-semibold">{num(maintenance)}</span>
        </p>
        <div className="absolute top-20 left-0 lg:top-28">
          {gap.figure !== null && (
            <p className="display -ml-[0.04em] text-[min(6.5rem,25vw)] leading-[0.8] sm:text-[10rem] lg:text-[clamp(10rem,17.5vw,16rem)]">
              {num(figure)}
            </p>
          )}
          <p className="display mt-4 text-2xl leading-tight sm:text-3xl lg:mt-7 lg:text-4xl">{gap.label}</p>
          <p className="mt-1.5 max-w-[17rem] text-balance text-base leading-snug sm:max-w-sm lg:mt-2 lg:text-lg">
            {gap.note}
          </p>
        </div>
        {planned > 0 && (
          <p
            className="absolute right-0 w-22 border-t-2 border-current pt-1 text-right text-sm leading-tight lg:w-28"
            style={{ top: `${(planned / maintenance) * 100}%` }}
          >
            Target
            <span className="block text-base font-semibold">{num(target)}</span>
          </p>
        )}
        <p className="absolute bottom-5 left-0 lg:bottom-8">
          <span className="display text-4xl leading-none lg:text-6xl">{num(eaten)}</span>{" "}
          <span className="text-base lg:text-lg">kcal eaten</span>
        </p>
      </div>
    </div>
  );

  return (
    <div className="relative isolate">
      <section aria-label={isToday ? "Calorie target" : "Calorie deficit"} className="absolute inset-x-0 top-0 h-[26rem] lg:h-full">
        <Level
          remember
          level={gap.level}
          face={face}
          sheetClassName={SHEETS[gap.kind]}
          className={`size-full ${gap.kind === "unlogged" ? "bg-fill-strong! text-ink!" : ""}`}
        />
      </section>
      <div className="pointer-events-none wrap relative lg:flex lg:min-h-[max(38rem,min(100svh-10rem,46rem))] lg:justify-between lg:gap-10 lg:py-6 *:pointer-events-auto">
        <div className="h-[26rem] pt-3.5 lg:h-auto lg:pt-0">{nav}</div>
        <div className="lg:w-[27.5rem] lg:shrink-0">{children}</div>
      </div>
    </div>
  );
}
