"use client";

import { useEffect, useRef, useState } from "react";
import type * as z from "zod";
import { createProfile } from "@/app/actions";
import { Field, Problem } from "@/components/field";
import {
  AboutFields,
  check,
  DeficitFields,
  MacroFields,
  macroDraft,
  PlanLabel,
  toProfile,
  WeightFields,
  workOut,
  type Draft,
  type Errors,
} from "@/components/plan-form";
import { Level } from "@/components/level";
import { Button } from "@/components/ui/button";
import { num } from "@/lib/format";
import { aboutSchema, energySchema, macroSchema, maintenanceSchema, profileSchema, weightSchema } from "@/lib/schemas";

const STEPS: { title: string; schema: z.ZodType }[] = [
  { title: "About you", schema: aboutSchema },
  { title: "Weight", schema: weightSchema },
  { title: "Maintenance calories", schema: maintenanceSchema },
  { title: "Deficit", schema: energySchema },
  { title: "Macros", schema: macroSchema },
  { title: "Review", schema: profileSchema },
];
const [, , MAINTENANCE, , MACRO_STEP, REVIEW] = STEPS.keys();

export function OnboardingForm({ today }: { today: string }) {
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [method, setMethod] = useState<"own" | "estimate" | null>(null);
  // The estimate last filled in, to tell an untouched one from an edited one.
  const [filledEstimate, setFilledEstimate] = useState("");
  // Until I edit a macro, the suggestions follow the rest of the plan.
  const [macrosEdited, setMacrosEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [draft, setDraft] = useState<Draft>({
    sex: "",
    birth_date: "",
    height_cm: "",
    activity_level: "",
    start_weight_kg: "",
    goal_weight_kg: "",
    start_date: today,
    maintenance_calories: "",
    deficit_calories: "500",
    protein_g: "",
    carbs_g: "",
    fat_g: "",
    fiber_g: "",
  });

  const kg = Number(draft.start_weight_kg);
  const worked = workOut(draft, kg);
  const set = (values: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...values }));
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in values))));
  };
  const fields = { draft, errors, set };

  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) firstRender.current = false;
    else heading.current?.focus();
  }, [step]);

  // Saving moves to Today, which would otherwise open as far down as this form was scrolled.
  useEffect(() => () => window.scrollTo(0, 0), []);

  function fillEstimate() {
    setFilledEstimate(String(worked.estimate));
    set({ maintenance_calories: String(worked.estimate) });
  }

  function go(to: number) {
    setErrors({});
    setProblem("");
    setStep(to);
    window.scrollTo(0, 0);
  }

  function next() {
    if (step === MAINTENANCE && !method)
      return setErrors({
        maintenance_calories: "Choose one of the two options",
      });
    const found = check(STEPS[step].schema, draft);
    if (Object.keys(found).length > 0) return setErrors(found);
    if (step + 1 === MAINTENANCE && method === "estimate" && draft.maintenance_calories === filledEstimate)
      fillEstimate();
    if (step + 1 === MACRO_STEP && !macrosEdited && worked.macros) set(macroDraft(worked.macros));
    go(step + 1);
  }

  async function save() {
    setBusy(true);
    setProblem("");
    try {
      // On success this moves to Today, so there is no success state here.
      const result = await createProfile(toProfile(draft));
      if (result && !result.ok) setProblem(result.error);
    } catch {
      setProblem("Couldn't reach the server. Your answers are still here.");
    }
    setBusy(false);
  }

  return (
    <>
      {/* Fills up as the plan does. */}
      <Level level={(step + 0.4) / STEPS.length} className="fixed inset-0 -z-10" />
      <form
        className="surface sm:p-10"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (step === REVIEW) save();
          else next();
        }}
      >
        <p className="text-sm text-soft">
          Step {step + 1} of {STEPS.length}
        </p>
        <div aria-hidden className="mt-3 flex gap-1">
          {STEPS.map(({ title }, i) => (
            <div
              key={title}
              className={`h-1 flex-1 rounded-full transition-colors duration-300 ${i <= step ? "bg-ink" : "bg-fill-strong"}`}
            />
          ))}
        </div>
        <h1 ref={heading} tabIndex={-1} className="display mt-6 mb-5 text-3xl leading-tight outline-none sm:text-4xl">
          {STEPS[step].title}
        </h1>

        {step === 0 && <AboutFields {...fields} />}

        {step === 1 && <WeightFields {...fields} startLabel="Current weight" />}

        {step === MAINTENANCE && (
          <div className="space-y-5">
            <p>The calories that keep your weight steady</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Button
                variant="outline"
                aria-pressed={method === "own"}
                onClick={() => {
                  if (method === "estimate") set({ maintenance_calories: "" });
                  setMethod("own");
                  setErrors({});
                }}
              >
                I know mine
              </Button>
              <Button
                variant="outline"
                aria-pressed={method === "estimate"}
                onClick={() => {
                  fillEstimate();
                  setMethod("estimate");
                }}
              >
                Work it out
              </Button>
            </div>
            {method ? (
              <Field
                label={method === "own" ? "Maintenance calories" : "Estimated maintenance calories"}
                unit="kcal"
                type="number"
                inputMode="numeric"
                value={draft.maintenance_calories}
                error={errors.maintenance_calories}
                hint={
                  method === "estimate"
                    ? `An estimate from your BMR of ${num(worked.bmrKcal)} and activity level, worked out as ${num(worked.estimate)}. Edit it if you know better.`
                    : undefined
                }
                onChange={(event) => set({ maintenance_calories: event.target.value })}
              />
            ) : (
              errors.maintenance_calories && (
                <p className="text-sm font-medium text-destructive">{errors.maintenance_calories}</p>
              )
            )}
          </div>
        )}

        {step === 3 && <DeficitFields {...fields} worked={worked} kg={kg} from={draft.start_date} />}

        {step === MACRO_STEP && (
          <MacroFields
            {...fields}
            worked={worked}
            set={(values) => {
              setMacrosEdited(true);
              set(values);
            }}
          />
        )}

        {step === REVIEW && <PlanLabel profile={toProfile(draft)} />}

        <div className="mt-8">
          <Problem>{problem}</Problem>
          <div className="flex justify-between gap-3">
            {step > 0 ? (
              <Button variant="outline" disabled={busy} onClick={() => go(step - 1)}>
                Back
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" disabled={busy}>
              {step < REVIEW ? "Next" : busy ? "Saving…" : problem ? "Try again" : "Save and start"}
            </Button>
          </div>
        </div>
      </form>
    </>
  );
}
