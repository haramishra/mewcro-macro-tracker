import type { Metadata } from "next";
import { Page } from "@/components/page";
import { Progress } from "./progress";

export const metadata: Metadata = { title: "Deficit" };

export default function ProgressPage() {
  return (
    <Page>
      <div className="wrap pt-6 sm:pt-10">
        <Progress />
      </div>
    </Page>
  );
}
