"use client";

import { useState } from "react";
import { Key, MacroBars, type ChartDay } from "@/components/charts";
import { useDay } from "@/components/day-meals";
import { Seen } from "@/components/seen";
import { Segments } from "@/components/segments";
import type { Macros } from "@/lib/nutrition";
import { changeDay } from "@/lib/optimistic";

const RANGES = [7, 30, 90];
const MACROS = ["protein_g", "carbs_g", "fat_g"] as const;

/** The macro chart from Trends, with its own range. `data` is the 90 days before today, then today. */
export function MacroHistory({ data }: { data: ChartDay[] }) {
  const [range, setRange] = useState(7);
  const { changes } = useDay();
  const shown = data.slice(-(range + 1)).map(({ date, isToday, ...macros }) => ({
    date,
    isToday,
    ...changeDay(macros.protein_g === undefined ? undefined : (macros as Macros), changes, date, MACROS),
  }));
  const hasData = shown.some((day) => day.protein_g !== undefined);

  return (
    <section aria-labelledby="macro-history">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 id="macro-history" className="title">
          Calories from each macro
        </h2>
        <div role="group" aria-label="Range" className="w-full rounded-full bg-fill p-1 sm:w-72">
          <Segments
            active={RANGES.indexOf(range)}
            count={RANGES.length}
            highlight="bg-popover shadow-[0_1px_2px_oklch(0_0_0/0.1)]"
          >
            {RANGES.map((days) => (
              <button
                key={days}
                type="button"
                aria-pressed={days === range}
                onClick={() => setRange(days)}
                className="segment py-1.5 text-sm"
              >
                {days} days
              </button>
            ))}
          </Segments>
        </div>
      </div>
      {hasData ? (
        <>
          <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-soft">
            <Key mark="bg-protein">Protein</Key>
            <Key mark="bg-carbs">Carbs</Key>
            <Key mark="bg-fat">Fat</Key>
          </div>
          <Seen key={range}>
            <MacroBars data={shown} height={280} />
          </Seen>
          <p className="mt-3 text-sm text-soft">Today is lighter because it isn&apos;t finished</p>
        </>
      ) : (
        <p className="text-soft">No meals in the last {range} days.</p>
      )}
    </section>
  );
}
