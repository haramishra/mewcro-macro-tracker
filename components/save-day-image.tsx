"use client";

import { useState } from "react";
import { drawDay, type DayImage } from "@/lib/day-image";
import { Problem } from "./field";
import { Button } from "./ui/button";

/** The share sheet on phones, where it also saves to photos. A download everywhere else. */
export function SaveDayImage({ day }: { day: DayImage }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function save(button: Element) {
    setBusy(true);
    setProblem("");
    try {
      const file = new File([await drawDay(day, button)], `mewcro-${day.date}.png`, { type: "image/png" });
      const onPhone = window.matchMedia("(pointer: coarse)").matches;
      if (!(onPhone && navigator.canShare?.({ files: [file] }) && (await share(file)))) download(file);
    } catch {
      setProblem("Couldn't make the image. Try again.");
    }
    setBusy(false);
  }

  return (
    <div className="mt-5">
      <Problem>{problem}</Problem>
      <Button variant="outline" className="w-full" disabled={busy} onClick={(event) => save(event.currentTarget)}>
        {busy ? "Making the image…" : "Save as image"}
      </Button>
    </div>
  );
}

/** False when sharing failed. Closing the share sheet is a choice, not a failure. */
async function share(file: File): Promise<boolean> {
  try {
    await navigator.share({ files: [file] });
    return true;
  } catch (error) {
    return error instanceof DOMException && error.name === "AbortError";
  }
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  // Some browsers read the file after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
