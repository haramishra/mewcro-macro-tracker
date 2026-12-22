"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Field, Problem } from "@/components/field";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

const RESEND_SECONDS = 60;

type AuthError = { code?: string; status?: number; message: string };

function authProblem(error: AuthError) {
  if (error.status === 429 || error.code?.includes("rate_limit")) return "Too many tries. Wait a while, then try again.";
  if (error.code === "invalid_credentials") return "That email and password don't match.";
  if (error.code === "email_not_confirmed")
    return "That email isn't confirmed yet. Use “Set or reset password” to confirm it.";
  if (error.code === "validation_failed" || error.code === "email_address_invalid")
    return "That email address doesn't look right.";
  return `Something went wrong: ${error.message}`;
}

export function LoginForm({ linkProblem }: { linkProblem?: ReactNode }) {
  const [step, setStep] = useState<"sign-in" | "reset" | "sent">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  function goTo(next: typeof step) {
    setStep(next);
    setProblem("");
  }

  async function signIn() {
    setBusy(true);
    setProblem("");
    const { error } = await createClient().auth.signInWithPassword({ email: email.trim(), password });
    if (!error) {
      // A full load, so nothing from the signed-out session lingers. "/" sends new users to onboarding.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
      return;
    }
    setBusy(false);
    setProblem(authProblem(error));
  }

  async function sendLink() {
    setBusy(true);
    setProblem("");
    const { error } = await createClient().auth.resetPasswordForEmail(email.trim(), {
      // Must be in the Supabase project's allowed redirect URLs, or the link goes to its Site URL instead.
      redirectTo: `${window.location.origin}/auth/callback`,
    });
    setBusy(false);
    if (error) return setProblem(authProblem(error));
    setStep("sent");
    setWait(RESEND_SECONDS);
  }

  if (step === "sent") {
    return (
      <div className="space-y-4">
        <p role="status">
          If <strong className="break-words">{email}</strong> has an account, we sent it a link to set a password. Open it
          in this browser.
        </p>
        <Problem>{problem}</Problem>
        <div className="flex flex-wrap justify-between gap-x-4 border-t px-2.5 pt-3">
          <Button variant="link" size="text" disabled={busy || wait > 0} onClick={sendLink}>
            {wait > 0 ? `Send again in ${wait}s` : "Send again"}
          </Button>
          <Button variant="link" size="text" onClick={() => goTo("sign-in")}>
            Back to sign in
          </Button>
        </div>
      </div>
    );
  }

  const resetting = step === "reset";
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (resetting) sendLink();
        else signIn();
      }}
    >
      {!problem && linkProblem}
      <Field
        label="Email"
        type="email"
        name="email"
        autoComplete="username"
        required
        autoFocus
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      {!resetting && (
        <Field
          label="Password"
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      )}
      <Button type="submit" className="w-full" disabled={busy || (resetting && wait > 0)}>
        {resetting ? (busy ? "Sending…" : wait > 0 ? `Send again in ${wait}s` : "Email me a link") : busy ? "Signing in…" : "Sign in"}
      </Button>
      <Problem>{problem}</Problem>
      <div className="flex justify-center border-t pt-3">
        <Button variant="link" size="text" disabled={busy} onClick={() => goTo(resetting ? "sign-in" : "reset")}>
          {resetting ? "Back to sign in" : "Set or reset password"}
        </Button>
      </div>
    </form>
  );
}
