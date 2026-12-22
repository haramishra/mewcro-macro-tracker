"use client";

import { useEffect, useRef, useState } from "react";
import { Field, Problem } from "@/components/field";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

const RESEND_SECONDS = 60;
const CODE_LIFETIME_MS = 60 * 60 * 1000; // Supabase's default

type AuthError = { code?: string; status?: number; message: string };

function isRateLimit(error: AuthError) {
  return error.status === 429 || Boolean(error.code?.includes("rate_limit"));
}

function sendProblem(error: AuthError) {
  if (isRateLimit(error)) return "Too many codes requested. Wait a minute, then try again.";
  if (error.code === "otp_disabled" || error.code === "signup_disabled" || error.code === "user_not_found")
    return "There is no account for that email.";
  if (error.code === "validation_failed" || error.code === "email_address_invalid")
    return "That email address doesn't look right.";
  return `Couldn't send the code: ${error.message}`;
}

function codeProblem(error: AuthError, sentAt: number) {
  if (isRateLimit(error)) return "Too many attempts. Wait a minute, then try again.";
  // Supabase gives wrong and expired codes the same error, so tell them apart by age.
  if (Date.now() - sentAt > CODE_LIFETIME_MS) return "That code has expired. Send a new one.";
  if (error.status === 403 || error.code === "otp_expired")
    return "That code is wrong. Use the one in the newest email, or send another.";
  return `Couldn't check the code: ${error.message}`;
}

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const codeInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function sendCode() {
    setBusy(true);
    setProblem("");
    const { error } = await createClient().auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false },
    });
    setBusy(false);
    if (error) return setProblem(sendProblem(error));
    setSentAt(Date.now());
    setWait(RESEND_SECONDS);
    setCode("");
    codeInput.current?.focus();
  }

  async function checkCode(token: string) {
    setBusy(true);
    setProblem("");
    const { error } = await createClient().auth.verifyOtp({ email: email.trim(), token, type: "email" });
    if (!error) {
      // A full load, so nothing from the signed-out session lingers. "/" sends new users to onboarding.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
      return;
    }
    setBusy(false);
    setProblem(codeProblem(error, sentAt ?? 0));
    codeInput.current?.select();
  }

  function changeCode(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 6);
    setCode(digits);
    if (digits.length === 6 && digits !== code && !busy) checkCode(digits);
  }

  if (sentAt === null) {
    return (
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          sendCode();
        }}
      >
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
          {busy ? "Sending…" : "Send code"}
        </Button>
        <Problem>{problem}</Problem>
      </form>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (code.length === 6) checkCode(code);
      }}
    >
      <p>
        Enter the 6-digit code sent to <strong className="break-words">{email}</strong>.
      </p>
      <div>
        <label htmlFor="code" className="mb-1.5 block text-sm font-medium">
          Code
        </label>
        <input
          ref={codeInput}
          id="code"
          className="field h-16 text-center rounded-2xl text-3xl font-semibold tracking-[0.3em]"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          readOnly={busy}
          value={code}
          onChange={(event) => changeCode(event.target.value)}
        />
      </div>
      <Button type="submit" className="w-full" disabled={busy || code.length < 6}>
        {busy ? "Checking…" : "Sign in"}
      </Button>
      <Problem>{problem}</Problem>
      <div className="flex flex-wrap justify-between gap-x-4 border-t px-2.5 pt-3">
        <Button variant="link" size="text" disabled={busy || wait > 0} onClick={sendCode}>
          {wait > 0 ? `Send again in ${wait}s` : "Send again"}
        </Button>
        <Button
          variant="link"
          size="text"
          onClick={() => {
            setSentAt(null);
            setProblem("");
          }}
        >
          Change email
        </Button>
      </div>
    </form>
  );
}
