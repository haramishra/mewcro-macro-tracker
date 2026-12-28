import type { Metadata } from "next";
import { Page } from "@/components/page";
import { SettingsForm } from "./settings-form";
import { SignOut } from "./sign-out";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Page>
      <div className="wrap pt-6 sm:pt-10">
        <h1 className="display mb-8 text-5xl leading-none sm:mb-12 sm:text-7xl">Settings</h1>
        <SettingsForm />
        <SignOut />
      </div>
    </Page>
  );
}
