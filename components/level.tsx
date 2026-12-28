"use client";

import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * Red above, food below, with a liquid surface between them. `face` is drawn
 * twice, once in each half's text color, so words stay readable while the
 * surface passes through them. The surface rests when nothing disturbs it.
 */
export function Level({
  level,
  face,
  remember = false,
  sheetClassName = "bg-food text-ink",
  className = "",
}: {
  /** 0 is empty, 1 is full to the top. */
  level: number;
  face?: ReactNode;
  /** Start from where the last one stood, so changing days moves the surface instead of refilling it. */
  remember?: boolean;
  /** Colors of the lower half. */
  sheetClassName?: string;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const water = useRef<Water>(null);
  const stood = useRef<number>(null);

  useLayoutEffect(() => {
    const [boxElement, sheetElement] = [box.current!, sheet.current!];
    // Until now CSS was pouring it in. Carry on from wherever that got to.
    const poured = Number(getComputedStyle(sheetElement).getPropertyValue("--level")) || 0;
    const current = createWater(boxElement, sheetElement, stood.current ?? (remember ? lastLevel : null) ?? poured);
    water.current = current;
    return () => {
      stood.current = current.stop();
    };
  }, [remember]);

  useLayoutEffect(() => {
    water.current!.moveTo(level);
    if (remember) lastLevel = level;
  }, [level, remember]);

  return (
    <div ref={box} className={`overflow-hidden bg-primary text-primary-foreground ${className}`}>
      {face}
      <div
        ref={sheet}
        aria-hidden
        inert
        className={`level-sheet pointer-events-none absolute inset-0 transition-colors duration-300 motion-reduce:transition-none ${sheetClassName}`}
        style={{ "--level": level } as CSSProperties}
      >
        {face}
      </div>
    </div>
  );
}

let lastLevel: number | null = null;

type Water = ReturnType<typeof createWater>;

const POINTS = 56;
const STEP = 1 / 60;
const REACH = 140;

function createWater(box: HTMLElement, sheet: HTMLElement, start: number) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  // Offsets from the level, in px, and their speeds.
  const heights = new Float32Array(POINTS);
  const speeds = new Float32Array(POINTS);
  let height = box.clientHeight;
  let level = start;
  let speed = 0;
  let target = start;
  let frame = 0;
  let before = 0;
  let onScreen = true;
  let pointerY: number | null = null;
  // The first one always splashes, even when it had finished pouring.
  let isNew = true;

  function draw() {
    const top = (1 - level) * height;
    // No waves in an empty or a full one.
    const room = Math.max(0, Math.min(1, level * 10, (1 - level) * 10));
    const surface = Array.from(
      heights,
      (h, i) => `${((i / (POINTS - 1)) * 100).toFixed(2)}% ${(top + h * room).toFixed(1)}px`
    );
    sheet.style.clipPath = `polygon(${surface.join()}, 100% 100%, 0% 100%)`;
  }

  function advance() {
    speed += ((target - level) * 34 - speed * 8.5) * STEP;
    level += speed * STEP;
    for (let i = 0; i < POINTS; i++) {
      const left = heights[Math.max(0, i - 1)];
      const right = heights[Math.min(POINTS - 1, i + 1)];
      speeds[i] += ((left + right - 2 * heights[i]) * 420 - heights[i] * 7 - speeds[i] * 1.6) * STEP;
    }
    for (let i = 0; i < POINTS; i++) heights[i] += speeds[i] * STEP;
  }

  function tick(time: number) {
    // A tab that was in the background doesn't have to catch up.
    let behind = Math.min(0.05, before ? (time - before) / 1000 : STEP);
    before = time;
    for (; behind > STEP / 2; behind -= STEP) advance();
    const resting =
      Math.abs(target - level) < 0.0005 &&
      Math.abs(speed) < 0.001 &&
      heights.every((h, i) => Math.abs(h) < 0.4 && Math.abs(speeds[i]) < 3);
    if (resting) settle();
    else {
      draw();
      frame = requestAnimationFrame(tick);
    }
  }

  function settle() {
    cancelAnimationFrame(frame);
    frame = 0;
    level = target;
    speed = 0;
    heights.fill(0);
    speeds.fill(0);
    draw();
  }

  function wake() {
    if (still.matches) return settle();
    if (frame || !onScreen) return;
    before = 0;
    frame = requestAnimationFrame(tick);
  }

  function push(at: number, force: number) {
    for (let i = 0; i < POINTS; i++) speeds[i] += force * Math.exp(-(((i - at) / 3) ** 2));
  }

  function onPointer(event: PointerEvent) {
    const rect = box.getBoundingClientRect();
    const y = event.clientY - rect.top;
    const moved = pointerY === null ? 0 : y - pointerY;
    pointerY = y;
    const near = 1 - Math.abs(y - (1 - level) * rect.height) / REACH;
    if (near <= 0 || y < 0 || y > rect.height || level <= 0 || level >= 1) return;
    const force = Math.max(
      -90,
      Math.min(90, moved * 9 + Math.sign(moved || 1) * Math.min(4, Math.abs(event.movementX)) * 3)
    );
    push(((event.clientX - rect.left) / rect.width) * (POINTS - 1), force * near);
    wake();
  }

  const resized = new ResizeObserver(() => {
    height = box.clientHeight;
    if (!frame) draw();
  });
  const seen = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) return wake();
    cancelAnimationFrame(frame);
    frame = 0;
  });
  resized.observe(box);
  seen.observe(box);
  window.addEventListener("pointermove", onPointer, { passive: true });
  sheet.style.animation = "none";
  draw();

  return {
    moveTo(next: number) {
      const rise = next - level;
      target = next;
      const splash = Math.sign(rise || 1) * Math.min(150, 40 + Math.abs(rise) * 260);
      if (isNew || Math.abs(rise) > 0.001) {
        for (let i = 0; i < POINTS; i++) speeds[i] += splash * Math.sin((i / POINTS) * Math.PI * 2.6 + 0.6);
      }
      isNew = false;
      wake();
    },
    stop() {
      cancelAnimationFrame(frame);
      resized.disconnect();
      seen.disconnect();
      window.removeEventListener("pointermove", onPointer);
      return level;
    },
  };
}
