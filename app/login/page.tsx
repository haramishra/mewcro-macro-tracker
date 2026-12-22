import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10">
      <div className="label-surface">
        <h1 className="display text-5xl leading-none">mewcro</h1>
        <div className="my-3 h-3 bg-primary" />
        <LoginForm />
      </div>
    </main>
  );
}
