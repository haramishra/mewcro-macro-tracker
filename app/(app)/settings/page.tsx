import type { Metadata } from "next";
import { Suspense } from "react";
import { signOut } from "@/app/actions";
import { Loading } from "@/components/loading";
import { Page } from "@/components/page";
import { Button } from "@/components/ui/button";
import { getWeighIns, requireProfile } from "@/lib/data";
import { todayIso } from "@/lib/dates";
import { currentTrend } from "@/lib/progress";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Page>
      <div className="wrap pt-6 sm:pt-10">
        <h1 className="display mb-8 text-5xl leading-none sm:mb-12 sm:text-7xl">Settings</h1>
        <Suspense fallback={<Loading />}>
          <Settings />
        </Suspense>
        <form action={signOut} className="mt-8 border-t pt-6">
          <Button type="submit" variant="outline">
            Sign out
          </Button>
        </form>
      </div>
    </Page>
  );
}

async function Settings() {
  const profile = await requireProfile();
  const today = todayIso();
  const trend = currentTrend(await getWeighIns(), today);
  return <SettingsForm profile={profile} trendKg={trend?.kg ?? null} today={today} />;
}
