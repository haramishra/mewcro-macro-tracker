import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { StreamedOpening } from "@/components/streamed-opening";
import { loadProfile } from "@/lib/data";
import { todayIso } from "@/lib/dates";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Set up your plan" };

export default function OnboardingPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-16">
      <Suspense fallback={<StreamedOpening text="Getting things ready…" />}>
        <Onboarding />
      </Suspense>
    </main>
  );
}

async function Onboarding() {
  if (await loadProfile()) redirect("/");
  return <OnboardingForm today={todayIso()} />;
}
