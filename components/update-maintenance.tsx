"use client";

import { useState } from "react";
import { updateMaintenance } from "@/app/actions";
import { num } from "@/lib/format";
import { Problem } from "./field";
import { Button } from "./ui/button";

export function UpdateMaintenance({ estimate }: { estimate: number }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function update() {
    setBusy(true);
    setProblem("");
    try {
      const result = await updateMaintenance(estimate);
      if (!result.ok) setProblem(result.error);
    } catch {
      setProblem("Couldn't reach the server. Nothing was changed.");
    }
    setBusy(false);
  }

  return (
    <div className="mt-3">
      <Problem>{problem}</Problem>
      <Button variant="outline" disabled={busy} onClick={update}>
        {busy ? "Updating…" : `Use ${num(estimate)} as my maintenance`}
      </Button>
    </div>
  );
}
