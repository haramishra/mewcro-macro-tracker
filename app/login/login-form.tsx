"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Field, Problem } from "@/components/field";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

const RESEND_SECONDS = 60;

type AuthError = { code?: string; status?: number; message: string };

function sendProblem(error: AuthError) {
  if (error.status === 429 || error.code?.includes("rate_limit"))
    return "Too many links requested. Wait a while, then try again.";
  if (error.code === "otp_disabled" || error.code === "signup_disabled" || error.code === "user_not_found")
    return "There is no account for that email.";
  if (error.code === "validation_failed" || error.code === "email_address_invalid")
    return "That email address doesn't look right.";
  return `Couldn't send the link: ${error.message}`;
}

export function LoginForm({ linkProblem }: { linkProblem?: ReactNode }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function sendLink() {
    setBusy(true);
    setProblem("");
    const { error } = await createClient().auth.signInWithOtp({
      email: email.trim(),
      options: {
        shouldCreateUser: false,
        // Must be in the Supabase project's allowed redirect URLs, or the link goes to its Site URL instead.
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    setBusy(false);
    if (error) return setProblem(sendProblem(error));
    setSent(true);
    setWait(RESEND_SECONDS);
  }

  if (!sent) {
    return (
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          sendLink();
        }}
      >
        {!problem && linkProblem}
        <Field
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          required
          autoFocus
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Sending…" : "Send sign-in link"}
        </Button>
        <Problem>{problem}</Problem>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <p role="status">
        We sent a sign-in link to <strong className="break-words">{email}</strong>. Open it in this browser.
      </p>
      <Problem>{problem}</Problem>
      <div className="flex flex-wrap justify-between gap-x-4 border-t px-2.5 pt-3">
        <Button variant="link" size="text" disabled={busy || wait > 0} onClick={sendLink}>
          {wait > 0 ? `Send again in ${wait}s` : "Send again"}
        </Button>
        <Button
          variant="link"
          size="text"
          onClick={() => {
            setSent(false);
            setProblem("");
          }}
        >
          Change email
        </Button>
      </div>
    </div>
  );
}
