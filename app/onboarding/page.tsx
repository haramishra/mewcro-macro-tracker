import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { loadProfile } from "@/lib/data";
import { todayIso } from "@/lib/dates";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Set up your plan" };

export default function OnboardingPage() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8">
      <Suspense fallback={<Loading />}>
        <Onboarding />
      </Suspense>
    </main>
  );
}

async function Onboarding() {
  if (await loadProfile()) redirect("/");
  return <OnboardingForm today={todayIso()} />;
}
