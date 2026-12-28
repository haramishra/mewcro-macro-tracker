"use client";

import { useState } from "react";
import { num } from "@/lib/format";
import { updateMaintenance } from "@/lib/local/actions";
import { Problem } from "./field";
import { Button } from "./ui/button";

export function UpdateMaintenance({ estimate }: { estimate: number }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function update() {
    setBusy(true);
    setProblem("");
    const result = await updateMaintenance(estimate);
    if (!result.ok) setProblem(result.error);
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
