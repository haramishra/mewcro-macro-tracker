"use client";

import { useEffect, useState } from "react";
import { Level } from "./level";
import { LogoMark } from "./logo";

/** Where the water goes back and forth between. */
const LEVELS = [0.36, 0.6];
const SLOSH_MS = 1100;
/** Longer than it takes to fade out. See `.opening` in globals.css. */
const FADED_MS = 400;

/**
 * Covers the app until there is data to show, which only takes a while the first time on a device.
 * After that the data is here before this fades in, so it isn't seen.
 */
export function Opening({ isReady, isUnreachable }: { isReady: boolean; isUnreachable: boolean }) {
  const [side, setSide] = useState(0);
  // Stays gone, so it doesn't come back while signing out.
  const [isGone, setIsGone] = useState(false);

  useEffect(() => {
    if (!isReady) return;
    const timer = setTimeout(() => setIsGone(true), FADED_MS);
    return () => clearTimeout(timer);
  }, [isReady]);

  const isWaiting = !isReady && !isUnreachable;
  useEffect(() => {
    if (!isWaiting) return;
    const timer = setInterval(() => setSide((current) => 1 - current), SLOSH_MS);
    return () => clearInterval(timer);
  }, [isWaiting]);

  if (isGone) return null;
  return (
    <div role="status" data-ready={isReady || undefined} className="opening fixed inset-0 z-50">
      <Level
        level={LEVELS[side]}
        className="size-full"
        face={
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 px-6 text-center">
            <span className="grid size-24 place-items-center rounded-3xl bg-card">
              <LogoMark className="size-14" />
            </span>
            <p className="display max-w-md text-2xl leading-tight text-balance sm:text-3xl">
              {isUnreachable
                ? "Can't reach the server. Connect once to load your data, and after that it works offline."
                : "Loading your meals…"}
            </p>
          </div>
        }
      />
    </div>
  );
}
