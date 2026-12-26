"use client";

import { useId, type ReactNode } from "react";
import type * as z from "zod";
import { ageOn, formatDate, longDate, todayIso } from "@/lib/dates";
import { num } from "@/lib/format";
import {
  ACTIVITY_LEVELS,
  bmr,
  maintenanceFrom,
  plannedGoalDate,
  planWarnings,
  suggestMacros,
  weeklyLossKg,
  type ActivityLevel,
} from "@/lib/plan";
import { aboutSchema, type Profile } from "@/lib/schemas";
import { Field } from "./field";
import { LabelRow, MacroShare } from "./nutrition-label";
import { Button } from "./ui/button";

/** The plan as typed: every field is text until it is checked. */
export type Draft = Record<keyof Profile, string>;
export type Errors = Partial<Record<keyof Profile, string>>;
type FieldProps = { draft: Draft; errors: Errors; set: (values: Partial<Draft>) => void };

export const MACROS = ["protein_g", "carbs_g", "fat_g", "fiber_g"] as const;
const TEXT_FIELDS = ["sex", "birth_date", "activity_level", "start_date"];

export const toDraft = (profile: Profile) =>
  Object.fromEntries(Object.entries(profile).map(([key, value]) => [key, String(value)])) as Draft;

export const toProfile = (draft: Draft) =>
  Object.fromEntries(
    Object.entries(draft).map(([key, text]) => [
      key,
      TEXT_FIELDS.includes(key) ? text : text.trim() === "" ? undefined : Number(text),
    ])
  ) as unknown as Profile;

/** The first problem with each field. Empty when all is well. */
export function check(schema: z.ZodType, draft: Draft): Errors {
  const result = schema.safeParse(toProfile(draft));
  if (result.success) return {};
  const errors: Errors = {};
  for (const issue of result.error.issues) errors[issue.path[0] as keyof Profile] ??= issue.message;
  return errors;
}

/** Everything worked out live from what is typed so far. NaN until the inputs make sense. */
export function workOut(draft: Draft, currentKg: number) {
  const about = aboutSchema.safeParse(toProfile(draft));
  const bmrKcal = about.success
    ? bmr({
        sex: about.data.sex,
        kg: currentKg,
        cm: about.data.height_cm,
        age: ageOn(about.data.birth_date, todayIso()),
      })
    : NaN;
  const maintenance = draft.maintenance_calories === "" ? NaN : Number(draft.maintenance_calories);
  const deficit = draft.deficit_calories === "" ? NaN : Number(draft.deficit_calories);
  const target = maintenance - deficit;
  return {
    bmrKcal,
    maintenance,
    deficit,
    target,
    estimate: about.success ? maintenanceFrom(bmrKcal, about.data.activity_level) : NaN,
    macros: target > 0 && currentKg > 0 ? suggestMacros(currentKg, target) : null,
  };
}

export type Worked = ReturnType<typeof workOut>;

const number = { type: "number", inputMode: "decimal", step: "any", min: 0 } as const;

function Choices<T extends string>({
  legend,
  name,
  value,
  error,
  options,
  onChange,
}: {
  legend: string;
  name: string;
  value: string;
  error?: string;
  options: { value: T; label: string; description?: string }[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <fieldset aria-describedby={error ? id : undefined}>
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className={options.some((o) => o.description) ? "space-y-2" : "grid grid-cols-2 gap-3"}>
        {options.map((option) => (
          <label
            key={option.value}
            className="flex gap-3 rounded-xl border px-4 py-3 transition-[background-color,border-color,scale] duration-150 hover:bg-fill active:scale-[0.99] motion-reduce:active:scale-100 contrast-more:border-ink has-checked:border-ink has-checked:bg-fill has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
          >
            <input
              type="radio"
              className="mt-1 size-4 shrink-0 accent-primary outline-none"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span>
              <span className="block font-medium">{option.label}</span>
              {option.description && <span className="block text-sm text-soft">{option.description}</span>}
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p id={id} className="mt-1.5 text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}

export function AboutFields({ draft, errors, set }: FieldProps) {
  return (
    <div className="space-y-5">
      <Choices
        legend="Sex (the calorie formula needs it)"
        name="sex"
        value={draft.sex}
        error={errors.sex}
        options={[
          { value: "male", label: "Male" },
          { value: "female", label: "Female" },
        ]}
        onChange={(sex) => set({ sex })}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label="Birth date"
          type="date"
          max={todayIso()}
          value={draft.birth_date}
          error={errors.birth_date}
          onChange={(event) => set({ birth_date: event.target.value })}
        />
        <Field
          label="Height"
          unit="cm"
          {...number}
          value={draft.height_cm}
          error={errors.height_cm}
          onChange={(event) => set({ height_cm: event.target.value })}
        />
      </div>
      <Choices
        legend="Activity level"
        name="activity_level"
        value={draft.activity_level}
        error={errors.activity_level}
        options={(Object.keys(ACTIVITY_LEVELS) as ActivityLevel[]).map((value) => ({
          value,
          ...ACTIVITY_LEVELS[value],
        }))}
        onChange={(activity_level) => set({ activity_level })}
      />
    </div>
  );
}

export function WeightFields({ draft, errors, set, startLabel }: FieldProps & { startLabel: string }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field
        label={startLabel}
        unit="kg"
        {...number}
        value={draft.start_weight_kg}
        error={errors.start_weight_kg}
        onChange={(event) => set({ start_weight_kg: event.target.value })}
      />
      <Field
        label="Goal weight"
        unit="kg"
        {...number}
        value={draft.goal_weight_kg}
        error={errors.goal_weight_kg}
        onChange={(event) => set({ goal_weight_kg: event.target.value })}
      />
      <Field
        label="Start date"
        type="date"
        max={todayIso()}
        value={draft.start_date}
        error={errors.start_date}
        hint="All progress counts from here"
        onChange={(event) => set({ start_date: event.target.value })}
      />
    </div>
  );
}

const PRESETS = ["250", "500", "750"];

/** What the plan leads to, ready to show. Dashes until the numbers make sense. */
export function outcome({ draft, worked, kg, from }: { draft: Draft; worked: Worked; kg: number; from: string }) {
  const { deficit, target } = worked;
  const ready = target > 0 && deficit >= 0;
  const goalDate = ready ? plannedGoalDate(from, kg - Number(draft.goal_weight_kg), deficit) : null;
  return {
    ready,
    target: ready ? num(target) : "–",
    weeklyLoss: ready ? `${num(weeklyLossKg(deficit), 2)} kg` : "–",
    goalDate: !ready ? "–" : goalDate ? shortFull(goalDate) : "None at this pace",
  };
}

export function DeficitFields({
  draft,
  errors,
  set,
  worked,
  kg,
  from,
  showOutcome = true,
}: FieldProps & { worked: Worked; kg: number; from: string; showOutcome?: boolean }) {
  const { maintenance, deficit } = worked;
  const { ready, target, weeklyLoss, goalDate } = outcome({ draft, worked, kg, from });
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div role="group" aria-label="Deficit presets" className="flex gap-2">
          {PRESETS.map((preset) => (
            <Button
              key={preset}
              variant="outline"
              aria-pressed={draft.deficit_calories === preset}
              onClick={() => set({ deficit_calories: preset })}
            >
              {preset}
            </Button>
          ))}
        </div>
        <Field
          className="w-40"
          label="Or your own number"
          unit="kcal"
          {...number}
          inputMode="numeric"
          value={draft.deficit_calories}
          onChange={(event) => set({ deficit_calories: event.target.value })}
        />
      </div>
      {errors.deficit_calories && <p className="text-sm font-semibold text-destructive">{errors.deficit_calories}</p>}
      {showOutcome && (
        <div aria-live="polite" className="rounded-xl bg-fill px-4 py-1">
          <LabelRow name="Daily calorie target" detail={<Figure>{target}</Figure>} />
          <LabelRow name="Expected loss per week" detail={<Figure>{weeklyLoss}</Figure>} />
          <LabelRow name="Estimated goal date" detail={<Figure>{goalDate}</Figure>} />
        </div>
      )}
      {ready && <Warnings maintenance={maintenance} deficit={deficit} bmrKcal={worked.bmrKcal} kg={kg} />}
    </div>
  );
}

const shortFull = (date: string) => formatDate(date, { day: "numeric", month: "short", year: "numeric" });

const Figure = ({ children }: { children: ReactNode }) => <strong className="text-lg whitespace-nowrap">{children}</strong>;

function Warnings({ maintenance, deficit, bmrKcal, kg }: { maintenance: number; deficit: number; bmrKcal: number; kg: number }) {
  const { belowBmr, tooFast, suggestedDeficit } = planWarnings({ maintenance, deficit, bmr: bmrKcal, kg });
  if (!belowBmr && !tooFast) return null;
  return (
    <div role="status" className="space-y-1 rounded-xl bg-primary/10 px-4 py-3 text-sm">
      {belowBmr && (
        <p>
          {num(maintenance - deficit)} is below your BMR of {num(bmrKcal)}, the energy your body uses at rest.
        </p>
      )}
      {tooFast && <p>This pace is faster than 1% of your body weight a week.</p>}
      <p className="font-semibold">
        {suggestedDeficit > 0
          ? `A deficit of ${num(suggestedDeficit)} or less avoids this.`
          : "Any deficit from this maintenance goes below your BMR. Check the maintenance number."}
      </p>
    </div>
  );
}

const MACRO_LABELS = { protein_g: "Protein", carbs_g: "Carbs", fat_g: "Fat", fiber_g: "Fiber" };

/** Suggestions fill the fields only when asked. */
export function MacroFields({ draft, errors, set, worked }: FieldProps & { worked: Worked }) {
  const suggestion = worked.macros;
  const differs = suggestion && MACROS.some((key) => Number(draft[key]) !== suggestion[key]);
  const { protein_g, carbs_g, fat_g } = toProfile(draft);
  const calories = 4 * protein_g + 4 * carbs_g + 9 * fat_g;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-5">
        {MACROS.map((key) => (
          <Field
            key={key}
            label={MACRO_LABELS[key]}
            unit="g"
            {...number}
            value={draft[key]}
            error={errors[key]}
            onChange={(event) => set({ [key]: event.target.value })}
          />
        ))}
      </div>
      {calories > 0 && worked.target > 0 && (
        <p className="text-sm text-soft">
          Protein, carbs and fat add up to {num(calories)} kcal. The target is {num(worked.target)}.
        </p>
      )}
      {differs && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-4">
          <p className="text-sm">
            Suggested for this plan: protein {suggestion.protein_g} g, carbs {suggestion.carbs_g} g, fat{" "}
            {suggestion.fat_g} g, fiber {suggestion.fiber_g} g.
          </p>
          <Button size="sm" variant="outline" onClick={() => set(macroDraft(suggestion))}>
            Use these
          </Button>
        </div>
      )}
    </div>
  );
}

export const macroDraft = (macros: Pick<Profile, (typeof MACROS)[number]>) =>
  Object.fromEntries(MACROS.map((key) => [key, String(macros[key])])) as Pick<Draft, (typeof MACROS)[number]>;

/** The whole plan at a glance, for the last step of onboarding. */
export function PlanLabel({ profile }: { profile: Profile }) {
  const target = profile.maintenance_calories - profile.deficit_calories;
  const goalDate = plannedGoalDate(
    profile.start_date,
    profile.start_weight_kg - profile.goal_weight_kg,
    profile.deficit_calories
  );
  return (
    <section aria-label="Your plan" className="space-y-5">
      <div className="text-center">
        <p className="display text-7xl leading-none">{num(target)}</p>
        <p className="mt-2 text-soft">calories a day</p>
      </div>
      <PlanGroup>
        <LabelRow name="Maintenance" detail={num(profile.maintenance_calories)} />
        <LabelRow name="Deficit" detail={num(profile.deficit_calories)} />
        <LabelRow name="Expected loss" detail={`${num(weeklyLossKg(profile.deficit_calories), 2)} kg a week`} />
      </PlanGroup>
      <PlanGroup>
        <LabelRow name="Protein" detail={`${num(profile.protein_g)} g`} />
        <LabelRow name="Carbs" detail={`${num(profile.carbs_g)} g`} />
        <LabelRow name="Fiber" indent detail={`${num(profile.fiber_g)} g`} />
        <LabelRow name="Fat" detail={`${num(profile.fat_g)} g`} />
      </PlanGroup>
      <PlanGroup>
        <LabelRow name="Weight now" detail={`${num(profile.start_weight_kg, 1)} kg`} />
        <LabelRow name="Goal weight" detail={`${num(profile.goal_weight_kg, 1)} kg`} />
        <LabelRow name="Start" detail={longDate(profile.start_date)} />
        <LabelRow name="Estimated goal date" detail={goalDate ? longDate(goalDate) : "None at this pace"} />
      </PlanGroup>
      <MacroShare totals={profile} />
    </section>
  );
}

const PlanGroup = ({ children }: { children: ReactNode }) => (
  <div className="rounded-xl bg-fill px-4 py-1">{children}</div>
);
