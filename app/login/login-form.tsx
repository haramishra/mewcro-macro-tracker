"use client";

import { useSignIn } from "@clerk/nextjs";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { useEffect, useRef, useState } from "react";
import { Field, Problem } from "@/components/field";
import { Button } from "@/components/ui/button";

const RESEND_SECONDS = 60;
const CODE_LENGTH = 6;

function problemWith(error: unknown) {
  if (!isClerkAPIResponseError(error)) return "Couldn't reach the sign-in service. Check your connection, then try again.";
  const { code, longMessage, message } = error.errors[0] ?? {};
  if (error.status === 429) return "Too many tries. Wait a while, then try again.";
  if (code === "form_identifier_not_found") return "There's no account for that email.";
  if (code === "form_param_format_invalid") return "That email address doesn't look right.";
  if (code === "form_code_incorrect") return "That code is wrong. Use the one in the newest email, or send another.";
  if (code === "verification_expired") return "That code has expired. Send a new one.";
  return `Something went wrong: ${longMessage ?? message ?? error.message}`;
}

export function LoginForm() {
  const { signIn } = useSignIn();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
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
    const { error } = await signIn.emailCode.sendCode({ emailAddress: email.trim() });
    setBusy(false);
    if (error) return setProblem(problemWith(error));
    setStep("code");
    setWait(RESEND_SECONDS);
    setCode("");
    codeInput.current?.focus();
  }

  async function checkCode() {
    setBusy(true);
    setProblem("");
    const { error } = await signIn.emailCode.verifyCode({ code });
    if (error) {
      setBusy(false);
      setProblem(problemWith(error));
      codeInput.current?.select();
      return;
    }
    if (signIn.status !== "complete") {
      setBusy(false);
      setProblem("This account needs another step to sign in, which mewcro doesn't support.");
      return;
    }
    const { error: sessionError } = await signIn.finalize({
      // A full load, so nothing from the signed-out session lingers. "/" sends new users to onboarding.
      navigate: ({ decorateUrl }) => window.location.assign(decorateUrl("/")),
    });
    if (sessionError) {
      setBusy(false);
      setProblem(problemWith(sessionError));
    }
  }

  if (step === "email") {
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
          {busy ? "Sending…" : "Email me a code"}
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
        checkCode();
      }}
    >
      <p role="status">
        Enter the code we sent to <strong className="break-words">{email}</strong>.
      </p>
      <Field
        ref={codeInput}
        label="Code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        autoFocus
        readOnly={busy}
        value={code}
        // Drops the spaces that can come along with a pasted code.
        onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH))}
      />
      <Button type="submit" className="w-full" disabled={busy || code.length < CODE_LENGTH}>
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
          disabled={busy}
          onClick={() => {
            setStep("email");
            setWait(0);
            setProblem("");
          }}
        >
          Change email
        </Button>
      </div>
    </form>
  );
}
