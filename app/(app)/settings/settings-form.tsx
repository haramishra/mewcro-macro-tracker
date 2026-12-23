"use client";

import { useState, type ReactNode } from "react";
import { updateProfile } from "@/app/actions";
import { Field, Problem } from "@/components/field";
import {
  AboutFields,
  check,
  DeficitFields,
  MacroFields,
  toDraft,
  toProfile,
  WeightFields,
  workOut,
  type Draft,
  type Errors,
} from "@/components/plan-form";
import { Button } from "@/components/ui/button";
import { WEIGHT_TRACKING } from "@/lib/features";
import { num } from "@/lib/format";
import { profileSchema, type Profile } from "@/lib/schemas";

export function SettingsForm({ profile, trendKg, today }: { profile: Profile; trendKg: number | null; today: string }) {
  const [draft, setDraft] = useState(() => toDraft(profile));
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [saved, setSaved] = useState(false);

  // The plan can also change on Progress (maintenance check). Pick that up.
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
    try {
      const result = await updateProfile(toProfile(draft));
      if (result.ok) setSaved(true);
      else setProblem(result.error);
    } catch {
      setProblem("Couldn't reach the server. Your changes are still here.");
    }
    setBusy(false);
  }

  return (
    <form
      className="max-w-2xl space-y-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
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
        <DeficitFields {...fields} worked={worked} kg={kg} from={today} />
      </Section>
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
    </form>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="surface">
      <h2 className="title mb-4">{title}</h2>
      {children}
    </section>
  );
}
