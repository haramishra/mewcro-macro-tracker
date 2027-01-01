import { SignUp } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Sign up" };

/** Clerk shows each step of signing up at its own address below /signup. */
export default function SignupPage() {
  return (
    <Suspense>
      <SignUp />
    </Suspense>
  );
}
