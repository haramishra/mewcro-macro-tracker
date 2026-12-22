import type { Metadata } from "next";
import { Suspense } from "react";
import { signOut } from "@/app/actions";
import { Loading } from "@/components/loading";
import { Button } from "@/components/ui/button";
import { getWeighIns, requireProfile } from "@/lib/data";
import { todayIso } from "@/lib/dates";
import { currentTrend } from "@/lib/progress";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <h1 className="display mb-6 text-4xl leading-none sm:text-5xl">Settings</h1>
      <Suspense fallback={<Loading />}>
        <Settings />
      </Suspense>
      <form action={signOut} className="mt-10 max-w-2xl border-t-4 border-ink pt-4">
        <Button type="submit" variant="outline">
          Sign out
        </Button>
      </form>
    </>
  );
}

async function Settings() {
  const profile = await requireProfile();
  const today = todayIso();
  const trend = currentTrend(await getWeighIns(), today);
  return <SettingsForm profile={profile} trendKg={trend?.kg ?? null} today={today} />;
}
