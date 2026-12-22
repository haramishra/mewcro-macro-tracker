import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-4 py-10">
      <div className="surface">
        <h1 className="display mt-2 mb-7 text-center text-4xl leading-none">mewcro</h1>
        <LoginForm />
      </div>
    </main>
  );
}
