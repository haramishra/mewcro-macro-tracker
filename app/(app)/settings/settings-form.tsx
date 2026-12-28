"use client";

import { useState, type ReactNode } from "react";
import { Field, Problem } from "@/components/field";
import {
  AboutFields,
  check,
  DeficitFields,
  MacroFields,
  outcome,
  toDraft,
  toProfile,
  WeightFields,
  workOut,
  type Draft,
  type Errors,
  type Worked,
} from "@/components/plan-form";
import { Level } from "@/components/level";
import { Loading } from "@/components/loading";
import { LabelRow, MacroShare } from "@/components/nutrition-label";
import { Button } from "@/components/ui/button";
import { useData, useToday } from "@/components/use-data";
import { WEIGHT_TRACKING } from "@/lib/features";
import { num } from "@/lib/format";
import { updateProfile } from "@/lib/local/actions";
import type { Data } from "@/lib/local/store";
import { currentTrend } from "@/lib/progress";
import { profileSchema } from "@/lib/schemas";

export function SettingsForm() {
  const data = useData();
  if (!data) return <Loading />;
  return <Plan data={data} />;
}

function Plan({ data: { profile, weighIns } }: { data: Data }) {
  const today = useToday();
  const trendKg = currentTrend(weighIns, today)?.kg ?? null;
  const [draft, setDraft] = useState(() => toDraft(profile));
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [saved, setSaved] = useState(false);

  // The plan can also change on Progress (maintenance check) or on another device. Pick that up.
  const [loaded, setLoaded] = useState(profile);
  if (JSON.stringify(loaded) !== JSON.stringify(profile)) {
    setLoaded(profile);
    setDraft(toDraft(profile));
  }

  // What I weigh now decides BMR and protein. A changed starting weight is a
  // correction, so it wins over the trend until it is saved.
  const startChanged = Number(draft.start_weight_kg) !== profile.start_weight_kg;
  const kg = trendKg === null || startChanged ? Number(draft.start_weight_kg) : trendKg;
  const worked = workOut(draft, kg);
  const fields = {
    draft,
    errors,
    set: (values: Partial<Draft>) => {
      setDraft((current) => ({ ...current, ...values }));
      setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in values))));
      setSaved(false);
    },
  };

  async function save() {
    const found = check(profileSchema, draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return setProblem("Some fields above need another look.");
    setBusy(true);
    setProblem("");
    const result = await updateProfile(toProfile(draft));
    if (result.ok) setSaved(true);
    else setProblem(result.error);
    setBusy(false);
  }

  return (
    <form
      className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_26rem]"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div className="min-w-0 space-y-5">
        <Section title="About you">
          <AboutFields {...fields} />
        </Section>
        <Section title="Weight">
          <WeightFields {...fields} startLabel="Starting weight" />
          {WEIGHT_TRACKING && (
            <p className="mt-3 text-sm text-soft">Changing these doesn&apos;t change your weigh-ins. Edit those on Progress.</p>
          )}
        </Section>
        <Section title="Maintenance calories">
          <Field
            className="max-w-xs"
            label="Maintenance"
            unit="kcal"
            type="number"
            inputMode="numeric"
            value={draft.maintenance_calories}
            error={errors.maintenance_calories}
            onChange={(event) => fields.set({ maintenance_calories: event.target.value })}
          />
          {worked.estimate > 0 && Number(draft.maintenance_calories) !== worked.estimate && (
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="text-sm">
                The formula estimates {num(worked.estimate)} at {num(kg, 1)} kg.
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => fields.set({ maintenance_calories: String(worked.estimate) })}
              >
                Use this
              </Button>
            </div>
          )}
        </Section>
        <Section title="Deficit">
          <DeficitFields {...fields} worked={worked} kg={kg} from={today} showOutcome={false} />
        </Section>
      </div>
      {/* After the deficit on phones, where it changes. Beside the whole form on wide screens. */}
      <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div className="lg:sticky lg:top-24">
          <PlanSoFar draft={draft} worked={worked} kg={kg} today={today} />
        </div>
      </div>
      <div className="min-w-0 space-y-5">
        <Section title="Macros">
          <MacroFields {...fields} worked={worked} />
        </Section>
        <div>
          <Problem>{problem}</Problem>
          <div className="flex items-center gap-4">
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save changes"}
            </Button>
            <p role="status">{saved && "Saved. Your history now uses these numbers."}</p>
          </div>
        </div>
      </div>
    </form>
  );
}

/** What the form adds up to as it stands, saved or not. */
function PlanSoFar({ draft, worked, kg, today }: { draft: Draft; worked: Worked; kg: number; today: string }) {
  const { ready, target, weeklyLoss, goalDate } = outcome({ draft, worked, kg, from: today });
  const { protein_g, carbs_g, fat_g } = toProfile(draft);
  const { maintenance, deficit } = worked;
  const share = ready ? worked.target / maintenance : 0;
  return (
    <section aria-labelledby="plan-so-far" className="overflow-hidden rounded-3xl bg-card">
      <div className="relative isolate h-80" aria-live="polite">
        <Level
          level={share}
          className="absolute inset-0"
          face={
            <div className="absolute inset-0 flex flex-col justify-between p-5 sm:p-7">
              <p className="leading-tight">
                <span className="display text-3xl leading-none">{ready ? num(deficit) : "–"}</span> kcal deficit
              </p>
              <p className="leading-tight">
                <span className="display block text-7xl leading-[0.85]">{target}</span>
                <span className="mt-2 block text-lg">kcal to eat a day</span>
              </p>
            </div>
          }
        />
      </div>
      <div className="p-5 sm:p-7">
        <h2 id="plan-so-far" className="title">
          Your plan
        </h2>
        <div className="mt-2">
          <LabelRow name="Expected loss per week" detail={<strong className="text-base">{weeklyLoss}</strong>} />
          <LabelRow name="Estimated goal date" detail={<strong className="text-base">{goalDate}</strong>} />
        </div>
        <div className="border-t pt-4">
          <MacroShare totals={{ protein_g, carbs_g, fat_g }} />
        </div>
        <p className="mt-5 text-sm text-soft">Updates as you edit. Save to use it.</p>
      </div>
    </section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="surface">
      <h2 className="title mb-5">{title}</h2>
      {children}
    </section>
  );
}
