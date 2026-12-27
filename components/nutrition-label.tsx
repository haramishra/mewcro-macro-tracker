import type { ReactNode } from "react";
import { longDate } from "@/lib/dates";
import { leftOrOver, num } from "@/lib/format";
import { macroCalories, type Totals } from "@/lib/nutrition";
import { calorieTarget } from "@/lib/plan";
import type { Profile } from "@/lib/schemas";
import { SaveDayImage } from "./save-day-image";

export function Bar({ value, target, className = "bg-primary" }: { value: number; target: number; className?: string }) {
  const width = target > 0 ? Math.min(100, (value / target) * 100) : 0;
  return (
    <div aria-hidden className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-fill-strong">
      <div className={`h-full rounded-full transition-[width] duration-700 ease-fluid motion-reduce:transition-none ${className}`} style={{ width: `${width}%` }} />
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
      <div aria-hidden className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full">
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

const MACROS = [
  { name: "Protein", key: "protein_g", color: "bg-protein" },
  { name: "Carbs", key: "carbs_g", color: "bg-carbs" },
  { name: "Fat", key: "fat_g", color: "bg-fat" },
  { name: "Fiber", key: "fiber_g", color: "bg-fiber" },
] as const;

/** A day's macros against their targets, and the rest of what a nutrition label lists. */
export function MacroPanel({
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
  const rest = [
    ["Sugar", `${num(totals.sugar_g)} g`],
    ["Saturated fat", `${num(totals.saturated_fat_g)} g`],
    ["Sodium", `${num(totals.sodium_mg)} mg`],
  ];
  return (
    <section aria-label={`Macros for ${longDate(date)}`}>
      <h2 className="title">Macros</h2>
      <dl className="mt-6 space-y-6">
        {MACROS.map(({ name, key, color }) => (
          <div key={key}>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-lg font-medium">{name}</dt>
              <dd className="text-right">
                <span className="display text-3xl leading-none">{num(totals[key])} g</span>{" "}
                <span className="text-soft">of {num(profile[key])} g</span>
              </dd>
            </div>
            <Bar value={totals[key]} target={profile[key]} className={color} />
            <dd className="mt-1.5 text-sm">{leftOrOver(totals[key], profile[key], " g")}</dd>
          </div>
        ))}
      </dl>
      <dl className="mt-8 grid grid-cols-3 gap-3">
        {rest.map(([name, value]) => (
          <div key={name} className="flex flex-col-reverse justify-end">
            <dt className="text-sm text-soft">{name}</dt>
            <dd className="text-lg leading-snug font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-8">
        <MacroShare totals={totals} />
      </div>
      {mealCount > 0 && (
        <SaveDayImage
          day={{ date, isToday, totals, planned: profile.deficit_calories, target: calorieTarget(profile), maintenance: profile.maintenance_calories, goals: profile }}
        />
      )}
    </section>
  );
}
