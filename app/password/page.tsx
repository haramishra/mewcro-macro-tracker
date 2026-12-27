import type { Metadata } from "next";
import { Level } from "@/components/level";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Set a password" };

/** Where /auth/callback sends people from the emailed link. The proxy keeps signed-out visitors away. */
export default function PasswordPage() {
  return (
    <main className="relative isolate mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10">
      <Level level={0.42} className="fixed inset-0 -z-10" />
      <div className="surface">
        <h1 className="title mb-5">Set a password</h1>
        <PasswordForm />
      </div>
    </main>
  );
}
