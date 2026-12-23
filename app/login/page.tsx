import type { Metadata } from "next";
import { Suspense } from "react";
import { Problem } from "@/components/field";
import { LogoMark } from "@/components/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-4 py-10">
      <div className="surface">
        <LogoMark className="mx-auto mt-2 size-14" />
        <h1 className="display mt-3 mb-7 text-center text-4xl leading-none">mewcro</h1>
        <LoginForm
          linkProblem={
            <Suspense>
              <LinkProblem searchParams={searchParams} />
            </Suspense>
          }
        />
      </div>
    </main>
  );
}

/** Shown when /auth/callback couldn't sign the user in. */
async function LinkProblem({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  if ((await searchParams).problem !== "link") return null;
  return (
    <Problem>
      That link didn&apos;t work. It may be old or already used. Choose “Set or reset password” to get a new one, and open it in
      this browser.
    </Problem>
  );
}
