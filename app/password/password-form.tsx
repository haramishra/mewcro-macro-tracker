"use client";

import { useState } from "react";
import { Field, Problem } from "@/components/field";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

const MIN_LENGTH = 8;

function saveProblem(error: { code?: string; message: string }) {
  if (error.code === "same_password") return "That's already your password. Choose a different one.";
  if (error.code === "reauthentication_needed" || error.code === "session_not_found" || error.message.includes("session missing"))
    return "Your sign-in is too old for this. Sign out, then use “Set or reset password” again.";
  // Supabase's weak_password message says what the project requires.
  return `Couldn't save the password: ${error.message}`;
}

export function PasswordForm() {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function save() {
    setBusy(true);
    setProblem("");
    const { error } = await createClient().auth.updateUser({ password });
    if (!error) {
      // A full load, as after signing in. "/" sends new users to onboarding.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
      return;
    }
    setBusy(false);
    setProblem(saveProblem(error));
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <Field
        label="New password"
        type="password"
        name="new-password"
        autoComplete="new-password"
        hint={`At least ${MIN_LENGTH} characters.`}
        minLength={MIN_LENGTH}
        required
        autoFocus
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? "Saving…" : "Save password"}
      </Button>
      <Problem>{problem}</Problem>
    </form>
  );
}
