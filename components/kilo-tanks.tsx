"use client";

import { useState } from "react";
import { shortDate } from "@/lib/dates";
import { fillTanks } from "@/lib/deficit";
import { num, plural } from "@/lib/format";
import { KCAL_PER_KG } from "@/lib/plan";
import { Seen } from "./seen";

/** Every counted day's deficit, stacked into tanks of 7,700 kcal. */
export function KiloTanks({ days }: { days: { date: string; deficit: number }[] }) {
  const [picked, setPicked] = useState<{
    date: string;
    deficit: number;
  } | null>(null);
  const tanks = fillTanks(days);
  const count = tanks.flat().length;
  const filled = (tanks.at(-1)?.at(-1)?.to ?? 0) % KCAL_PER_KG;
  const full = tanks.length - (filled > 0 ? 1 : 0);
  // An empty one shows what comes next after a full one.
  const shown = filled > 0 ? tanks : [...tanks, []];
  const share = (kcal: number) => `${(kcal / KCAL_PER_KG) * 100}%`;
  const many = shown.length > 4;
  let order = 0;

  return (
    <figure>
      <Seen>
        <div
          role="img"
          aria-label={`${plural(full, "full tank")} of ${num(KCAL_PER_KG)} kcal, and ${num(filled)} kcal in the next one`}
          className={`flex gap-2 sm:gap-3 lg:justify-end ${many ? "flex-wrap" : ""}`}
          onPointerLeave={() => setPicked(null)}
        >
          {shown.map((slabs, tank) => (
            <div
              key={tank}
              className={`relative overflow-hidden rounded-2xl bg-fill-strong ${many ? "h-44 w-[calc((100%-2rem)/5)] sm:h-56 sm:w-20" : "h-64 max-w-40 flex-1 sm:h-112"}`}
            >
              {slabs.map((slab) => {
                const isPicked = picked?.date === slab.date;
                return (
                  <span
                    key={slab.date}
                    className={`drop absolute inset-x-0 border-page ${slab.to < KCAL_PER_KG ? "border-t-2" : ""} transition-colors duration-150 ${isPicked ? "bg-ink" : "bg-primary"}`}
                    style={{
                      bottom: share(slab.from),
                      height: share(slab.to - slab.from),
                      animationDelay: `${(order++ / count) * 1100}ms`,
                    }}
                    onPointerEnter={() => setPicked(slab)}
                    onPointerDown={() => setPicked(slab)}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </Seen>
      <figcaption className="mt-4 min-h-12 leading-snug lg:text-right">
        {picked ? (
          <>
            <strong>{shortDate(picked.date)}</strong>
            <span className="block text-soft">{num(picked.deficit)} kcal deficit</span>
          </>
        ) : (
          <>
            <strong>{num(KCAL_PER_KG - filled)} kcal to fill this tank</strong>
            <span className="block text-soft">
              Each holds {num(KCAL_PER_KG)} kcal, about the energy in 1 kg of body fat
            </span>
          </>
        )}
      </figcaption>
    </figure>
  );
}
