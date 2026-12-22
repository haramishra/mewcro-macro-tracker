"use client";

import { useState, type FormEvent } from "react";
import { deleteWeighIn, saveWeighIn, type Result } from "@/app/actions";
import { shortDate } from "@/lib/dates";
import { num } from "@/lib/format";
import type { WeighIn } from "@/lib/schemas";
import { Field, Problem } from "./field";
import { Button } from "./ui/button";

const FIRST = 7;

/** Newest first. */
export function WeighInList({ weighIns, today }: { weighIns: WeighIn[]; today: string }) {
  const [all, setAll] = useState(false);
  if (weighIns.length === 0) return <p className="text-soft">No weigh-ins yet.</p>;
  return (
    <div>
      <ul className="border-t border-ink">
        {(all ? weighIns : weighIns.slice(0, FIRST)).map((entry) => (
          <Row key={entry.id} entry={entry} today={today} />
        ))}
      </ul>
      {weighIns.length > FIRST && (
        <Button className="mt-2" variant="link" size="text" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${weighIns.length}`}
        </Button>
      )}
    </div>
  );
}

function Row({ entry, today }: { entry: WeighIn; today: string }) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [weight, setWeight] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const day = `${shortDate(entry.weighed_on)} ${entry.weighed_on.slice(0, 4)}`;

  async function run(action: () => Promise<Result>) {
    setBusy(true);
    setProblem("");
    try {
      const result = await action();
      if (result.ok) setMode("view");
      else setProblem(result.error);
    } catch {
      setProblem("Couldn't reach the server. Nothing was changed.");
    }
    setBusy(false);
  }

  function save(event: FormEvent) {
    event.preventDefault();
    run(() => saveWeighIn({ id: entry.id, weighed_on: date, weight_kg: Number(weight) }));
  }

  return (
    <li className="border-b border-ink py-1.5">
      {mode === "edit" ? (
        <form onSubmit={save} className="flex flex-wrap items-end gap-3 py-2">
          <Field
            className="w-28"
            label="Weight, kg"
            type="number"
            inputMode="decimal"
            step="0.1"
            min="25"
            max="400"
            required
            autoFocus
            value={weight}
            onChange={(event) => setWeight(event.target.value)}
          />
          <Field
            className="w-40"
            label="Date"
            type="date"
            max={today}
            required
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => setMode("view")}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <span>
            <strong className="inline-block w-20">{num(entry.weight_kg, 1)} kg</strong> {day}
          </span>
          {mode === "delete" ? (
            <span className="flex items-center gap-4">
              <span className="text-sm font-semibold">Delete it?</span>
              <Button variant="link" size="text" disabled={busy} onClick={() => run(() => deleteWeighIn(entry.id))}>
                {busy ? "Deleting…" : "Delete"}
              </Button>
              <Button variant="link" size="text" disabled={busy} onClick={() => setMode("view")}>
                Keep it
              </Button>
            </span>
          ) : (
            <span className="flex gap-4">
              <Button
                variant="link"
                size="text"
                aria-label={`Edit ${day}`}
                onClick={() => {
                  setWeight(String(entry.weight_kg));
                  setDate(entry.weighed_on);
                  setMode("edit");
                }}
              >
                Edit
              </Button>
              <Button variant="link" size="text" aria-label={`Delete ${day}`} onClick={() => setMode("delete")}>
                Delete
              </Button>
            </span>
          )}
        </div>
      )}
      <Problem>{problem}</Problem>
    </li>
  );
}
