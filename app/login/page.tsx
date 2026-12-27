import type { Metadata } from "next";
import { Suspense } from "react";
import { Problem } from "@/components/field";
import { Level } from "@/components/level";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="relative isolate min-h-dvh lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] lg:items-center">
      <Level
        level={0.42}
        className="absolute inset-0 -z-10"
        face={
          <div className="wrap absolute inset-0">
            <div className="flex h-full flex-col justify-start pt-10 lg:justify-center lg:pt-0">
              <p className="display -ml-[0.04em] text-[24vw] leading-[0.8] lg:text-[16vw]">mewcro</p>
              <p className="display mt-6 max-w-lg text-2xl leading-tight lg:mt-10 lg:text-4xl">
                See the gap between what you burn and what you eat
              </p>
            </div>
          </div>
        }
      />
      <div className="px-4 pt-60 pb-10 sm:mx-auto sm:max-w-md lg:col-start-2 lg:mx-0 lg:max-w-none lg:px-12 lg:py-10">
        <div className="rounded-[1.75rem] bg-card p-6 sm:p-8">
          <h1 className="title mb-6">Sign in to mewcro</h1>
          <LoginForm
            linkProblem={
              <Suspense>
                <LinkProblem searchParams={searchParams} />
              </Suspense>
            }
          />
        </div>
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
