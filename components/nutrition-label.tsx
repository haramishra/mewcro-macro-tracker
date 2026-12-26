"use client";

import { useEffect, useState, type ReactNode } from "react";
import { longDate, formatDate } from "@/lib/dates";
import { leftOrOver, num, plural } from "@/lib/format";
import { macroCalories, NUTRIENTS, type Totals } from "@/lib/nutrition";
import { calorieTarget } from "@/lib/plan";
import type { Profile } from "@/lib/schemas";
import { SaveDayImage } from "./save-day-image";

export function Bar({ value, target, className = "bg-primary" }: { value: number; target: number; className?: string }) {
  const width = target > 0 ? Math.min(100, (value / target) * 100) : 0;
  return (
    <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-fill-strong">
      <div className={`h-full rounded-full ${className}`} style={{ width: `${width}%` }} />
    </div>
  );
}

/** One line of a list: name and amount on the left, detail on the right. */
export function LabelRow({
  name,
  amount,
  detail,
  indent,
  children,
}: {
  name: string;
  amount?: string;
  detail?: ReactNode;
  indent?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={`not-first:border-t py-3 ${indent ? "ml-4" : ""}`}>
      <div className="flex items-baseline justify-between gap-3">
        <span>
          <span className={indent ? "text-soft" : "font-medium"}>{name}</span> {amount}
        </span>
        {detail && <span className="text-right text-sm">{detail}</span>}
      </div>
      {children}
    </div>
  );
}

/** Share of calories from protein, carbs and fat. */
export function MacroShare({ totals }: { totals: Pick<Totals, "protein_g" | "carbs_g" | "fat_g"> }) {
  const { protein, carbs, fat } = macroCalories(totals);
  const sum = protein + carbs + fat;
  const parts = [
    { name: "Protein", value: protein, color: "bg-protein" },
    { name: "Carbs", value: carbs, color: "bg-carbs" },
    { name: "Fat", value: fat, color: "bg-fat" },
  ];
  return (
    <div>
      <p className="text-sm font-medium">Where the calories come from</p>
      <div aria-hidden className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full">
        {sum > 0 ? (
          parts.map((p) => <div key={p.name} className={p.color} style={{ width: `${(p.value / sum) * 100}%` }} />)
        ) : (
          <div className="w-full bg-fill-strong" />
        )}
      </div>
      <dl className="mt-3 flex justify-between text-sm">
        {parts.map((p) => (
          <div key={p.name} className="flex items-center gap-1.5">
            <span aria-hidden className={`size-2 rounded-full ${p.color}`} />
            <dt>{p.name}</dt>
            <dd className="font-semibold">{sum > 0 ? `${Math.round((p.value / sum) * 100)}%` : "–"}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const DURATION_MS = 500;

/**
 * Counts up to new totals after a meal is saved. A deleted meal (fewer meals)
 * and a different day (the label remounts) change at once.
 */
function useCountUp(totals: Totals, mealCount: number): Totals {
  const id = NUTRIENTS.map((key) => totals[key]).join();
  const [seen, setSeen] = useState({ id, totals, mealCount });
  const [from, setFrom] = useState<Totals | null>(null);
  const [progress, setProgress] = useState(0);

  if (seen.id !== id) {
    setSeen({ id, totals, mealCount });
    setFrom(mealCount >= seen.mealCount ? seen.totals : null);
    setProgress(0);
  }

  useEffect(() => {
    if (!from) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let start: number | null = null;
    let frame = requestAnimationFrame(function step(time) {
      start ??= time;
      const t = still ? 1 : Math.min(1, (time - start) / DURATION_MS);
      if (t === 1) return setFrom(null);
      setProgress(1 - (1 - t) ** 3);
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [from]);

  if (!from) return totals;
  return Object.fromEntries(
    NUTRIENTS.map((key) => [key, from[key] + (totals[key] - from[key]) * progress])
  ) as Totals;
}

export function NutritionLabel({
  date,
  isToday,
  totals,
  mealCount,
  profile,
}: {
  date: string;
  isToday: boolean;
  totals: Totals;
  mealCount: number;
  profile: Profile;
}) {
  const shown = useCountUp(totals, mealCount);
  const target = calorieTarget(profile);
  const calories = Math.round(shown.calories);
  const deficit = profile.maintenance_calories - calories;

  const macro = (value: number, goal: number, color: string) => ({
    amount: `${num(value)} g`,
    detail: (
      <>
        <span className="text-soft">of {num(goal)} g · </span>
        <span className="font-semibold">{leftOrOver(value, goal, " g")}</span>
      </>
    ),
    children: <Bar value={value} target={goal} className={color} />,
  });

  return (
    <section aria-label={`Nutrition for ${longDate(date)}`} className="lead">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="title">Nutrition</h2>
        <span className="text-sm text-soft">{mealCount === 0 ? "No meals yet" : plural(mealCount, "meal")}</span>
      </div>
      <p className="text-sm text-soft">{formatDate(date, { weekday: "long", day: "numeric", month: "long" })}</p>
      {/* The heavy rule from a printed nutrition label. Only here. */}
      <div aria-hidden className="mt-3 h-1 bg-ink" />

      <CalorieRing value={calories} target={target} />

      <dl className="mt-6 grid grid-cols-3 rounded-xl bg-fill py-3 text-center">
        <Stat name="Maintenance" value={num(profile.maintenance_calories)} />
        <Stat name="Eaten" value={num(calories)} />
        <Stat
          name={`${deficit < 0 ? "Surplus" : "Deficit"}${isToday ? " so far" : ""}`}
          value={mealCount === 0 && !isToday ? "–" : num(Math.abs(deficit))}
        />
      </dl>

      <div className="mt-3">
        <LabelRow name="Protein" {...macro(shown.protein_g, profile.protein_g, "bg-protein")} />
        <LabelRow name="Carbs" {...macro(shown.carbs_g, profile.carbs_g, "bg-carbs")} />
        <LabelRow name="Fiber" indent {...macro(shown.fiber_g, profile.fiber_g, "bg-fiber")} />
        <LabelRow name="Sugar" indent amount={`${num(shown.sugar_g)} g`} />
        <LabelRow name="Fat" {...macro(shown.fat_g, profile.fat_g, "bg-fat")} />
        <LabelRow name="Saturated fat" indent amount={`${num(shown.saturated_fat_g)} g`} />
        <LabelRow name="Sodium" amount={`${num(shown.sodium_mg)} mg`} />
      </div>

      <div className="border-t pt-4">
        <MacroShare totals={shown} />
      </div>
      {mealCount > 0 && (
        <SaveDayImage
          day={{ date, isToday, totals, target, maintenance: profile.maintenance_calories, goals: profile }}
        />
      )}
    </section>
  );
}

const RADIUS = 88;
const LENGTH = 2 * Math.PI * RADIUS;

/** Calories eaten as a share of the target. It stops at a full circle; the text says how far over. */
function CalorieRing({ value, target }: { value: number; target: number }) {
  const share = target > 0 ? Math.min(1, value / target) : 0;
  return (
    <div className="relative mx-auto mt-6 size-52">
      <svg aria-hidden viewBox="0 0 200 200" fill="none" strokeWidth={12} className="size-full -rotate-90">
        <circle cx={100} cy={100} r={RADIUS} className="stroke-fill-strong" />
        {share > 0 && (
          <circle
            cx={100}
            cy={100}
            r={RADIUS}
            className="stroke-primary"
            strokeLinecap="round"
            strokeDasharray={`${share * LENGTH} ${LENGTH}`}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <p className={`display leading-none ${value > 9999 ? "text-4xl" : "text-5xl"}`}>{num(value)}</p>
        <p className="mt-2 text-sm text-soft">of {num(target)} kcal</p>
        <p className="text-sm font-semibold">{leftOrOver(value, target)}</p>
      </div>
    </div>
  );
}

const Stat = ({ name, value }: { name: string; value: string }) => (
  <div className="flex flex-col-reverse px-1 not-first:border-l">
    <dt className="text-xs text-soft">{name}</dt>
    <dd className="text-lg leading-snug font-semibold">{value}</dd>
  </div>
);
