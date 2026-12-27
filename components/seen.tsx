"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Longer than any entrance in globals.css, delays included. */
const LONGEST_MS = 2000;

/** Holds the entrance animations inside it until it scrolls into view. See `.on-seen` in globals.css. */
export function Seen({ className = "", children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current!;
    let timer: ReturnType<typeof setTimeout>;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        element.dataset.seen = "";
        observer.disconnect();
        // Charts redraw when the window is resized. That shouldn't play it all again.
        timer = setTimeout(() => (element.dataset.done = ""), LONGEST_MS);
      },
      { rootMargin: "0px 0px -15% 0px" }
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, []);
  return (
    <div ref={ref} className={`on-seen ${className}`}>
      {children}
    </div>
  );
}
