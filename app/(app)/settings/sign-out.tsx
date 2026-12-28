"use client";

import { useState } from "react";
import { Problem } from "@/components/field";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/format";
import { getOutbox } from "@/lib/local/store";
import { forgetDevice } from "@/lib/local/sync";
import { createClient } from "@/lib/supabase/client";

/** Also removes everything from this device. */
export function SignOut() {
  const [unsent, setUnsent] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function signOut() {
    setBusy(true);
    setProblem("");
    try {
      const { error } = await createClient().auth.signOut();
      if (error) throw error;
      // The service worker's copies of the screens. See public/sw.js.
      if ("caches" in window) await caches.delete("mewcro-pages");
      await forgetDevice();
      window.location.replace("/login");
    } catch {
      setProblem("Couldn't sign out. Check your connection, then try again.");
      setBusy(false);
    }
  }

  return (
    <div className="mt-8 border-t pt-6">
      <Problem>{problem}</Problem>
      {unsent > 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-semibold">
            {plural(unsent, "change")} on this device {unsent === 1 ? "hasn't" : "haven't"} synced yet. Signing out deletes{" "}
            {unsent === 1 ? "it" : "them"}.
          </p>
          <Button size="sm" disabled={busy} onClick={signOut}>
            {busy ? "Signing out…" : "Sign out anyway"}
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setUnsent(0)}>
            Stay signed in
          </Button>
        </div>
      ) : (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => {
            const { size } = getOutbox();
            if (size > 0) setUnsent(size);
            else signOut();
          }}
        >
          {busy ? "Signing out…" : "Sign out"}
        </Button>
      )}
    </div>
  );
}
