"use client";

import { useEffect, useState, type ReactNode } from "react";
import { longDate, formatDate } from "@/lib/dates";
import { num, plural } from "@/lib/format";
import { macroCalories, NUTRIENTS, type Totals } from "@/lib/nutrition";
import { calorieTarget } from "@/lib/plan";
import type { Profile } from "@/lib/schemas";

export function Bar({ value, target, className = "bg-primary" }: { value: number; target: number; className?: string }) {
  const width = target > 0 ? Math.min(100, (value / target) * 100) : 0;
  return (
    <div aria-hidden className="mt-1 h-1.5 bg-faint">
      <div className={`h-full ${className}`} style={{ width: `${width}%` }} />
    </div>
  );
}

export function leftOrOver(value: number, target: number, unit = ""): string {
  const left = Math.round(target) - Math.round(value);
  return left >= 0 ? `${num(left)}${unit} left` : `${num(-left)}${unit} over`;
}

/** One line of the label: bold name and amount on the left, detail on the right. */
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
    <div className={`border-t border-ink py-1.5 ${indent ? "ml-5" : ""}`}>
      <div className="flex items-baseline justify-between gap-3">
        <span>
          <span className={indent ? "" : "font-extrabold"}>{name}</span> {amount}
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
      <p className="text-sm font-extrabold">Where the calories come from</p>
      <div aria-hidden className="mt-1.5 flex h-4 gap-0.5 bg-label">
        {sum > 0 ? (
          parts.map((p) => <div key={p.name} className={p.color} style={{ width: `${(p.value / sum) * 100}%` }} />)
        ) : (
          <div className="w-full bg-faint" />
        )}
      </div>
      <dl className="mt-1.5 flex justify-between text-sm">
        {parts.map((p) => (
          <div key={p.name} className="flex items-center gap-1.5">
            <span aria-hidden className={`size-2.5 ${p.color}`} />
            <dt>{p.name}</dt>
            <dd className="font-bold">{sum > 0 ? `${Math.round((p.value / sum) * 100)}%` : "–"}</dd>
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
        <span className="font-bold">{leftOrOver(value, goal, " g")}</span>
      </>
    ),
    children: <Bar value={value} target={goal} className={color} />,
  });

  return (
    <section aria-label={`Nutrition for ${longDate(date)}`} className="label-surface @container">
      <h2 className="display text-[clamp(1.6rem,10.6cqi,2.75rem)] leading-none whitespace-nowrap">Nutrition Facts</h2>
      <p className="mt-1.5 flex justify-between border-t border-ink pt-1 text-sm">
        <span>{formatDate(date, { weekday: "long", day: "numeric", month: "long" })}</span>
        <span>{mealCount === 0 ? "No meals yet" : plural(mealCount, "meal")}</span>
      </p>

      <div className="mt-1 h-4 bg-ink" />

      <div className="flex items-baseline justify-between pt-2 text-sm">
        <span className="text-xl font-extrabold">Calories</span>
        <span>
          <span className="text-soft">of {num(target)} · </span>
          <span className="font-bold">{leftOrOver(calories, target)}</span>
        </span>
      </div>
      <p className="display calorie-number py-2" data-long={calories > 9999 || undefined}>
        {calories}
      </p>
      <Bar value={calories} target={target} />

      <div className="mt-2 border-t-[6px] border-ink">
        <div className="-mt-px">
          <LabelRow name="Maintenance" detail={num(profile.maintenance_calories)} />
          <LabelRow name="Eaten" detail={num(calories)} />
          <LabelRow
            name={`${deficit < 0 ? "Surplus" : "Deficit"}${isToday ? " so far" : ""}`}
            detail={<strong>{mealCount === 0 && !isToday ? "Nothing logged" : num(Math.abs(deficit))}</strong>}
          />
        </div>
      </div>

      <div className="mt-1 border-t-[6px] border-ink">
        <div className="-mt-px">
          <LabelRow name="Protein" {...macro(shown.protein_g, profile.protein_g, "bg-protein")} />
          <LabelRow name="Carbs" {...macro(shown.carbs_g, profile.carbs_g, "bg-carbs")} />
          <LabelRow name="Fiber" indent {...macro(shown.fiber_g, profile.fiber_g, "bg-fiber")} />
          <LabelRow name="Sugar" indent amount={`${num(shown.sugar_g)} g`} />
          <LabelRow name="Fat" {...macro(shown.fat_g, profile.fat_g, "bg-fat")} />
          <LabelRow name="Saturated fat" indent amount={`${num(shown.saturated_fat_g)} g`} />
          <LabelRow name="Sodium" amount={`${num(shown.sodium_mg)} mg`} />
        </div>
      </div>

      <div className="mt-1 border-t-[10px] border-ink pt-2">
        <MacroShare totals={shown} />
      </div>
    </section>
  );
}
