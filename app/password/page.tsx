import type { Metadata } from "next";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Set a password" };

/** Where /auth/callback sends people from the emailed link. The proxy keeps signed-out visitors away. */
export default function PasswordPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-4 py-10">
      <div className="surface">
        <h1 className="title mb-4">Set a password</h1>
        <PasswordForm />
      </div>
    </main>
  );
}
