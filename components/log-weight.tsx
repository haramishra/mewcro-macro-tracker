"use client";

import { useState, type FormEvent } from "react";
import { saveWeighIn } from "@/app/actions";
import { Field, Problem } from "./field";
import { Button } from "./ui/button";

export function LogWeight({ today }: { today: string }) {
  const [weight, setWeight] = useState("");
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    setSaved(false);
    try {
      const result = await saveWeighIn({ weighed_on: date, weight_kg: Number(weight) });
      if (result.ok) {
        setWeight("");
        setDate(today);
        setSaved(true);
      } else {
        setProblem(result.error);
      }
    } catch {
      setProblem("Couldn't reach the server. The weight wasn't saved.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={save} className="@container">
      <div className="flex flex-wrap items-end gap-2 @md:gap-3">
        <Field
          className="w-20 @md:w-28"
          label="Weight, kg"
          type="number"
          inputMode="decimal"
          step="0.1"
          min="25"
          max="400"
          required
          value={weight}
          onChange={(event) => setWeight(event.target.value)}
        />
        <Field
          className="min-w-36 flex-1 @md:max-w-40"
          label="Date"
          type="date"
          max={today}
          required
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
        <Button type="submit" variant="outline" disabled={busy} aria-label="Log weight">
          Log<span className="hidden @md:inline">&nbsp;weight</span>
        </Button>
      </div>
      <p role="status" className="text-sm text-soft not-empty:mt-2">
        {busy ? "Saving…" : saved ? "Weight saved" : ""}
      </p>
      <div className="has-[p]:mt-3 [&>*]:mb-0">
        <Problem>{problem}</Problem>
      </div>
    </form>
  );
}
