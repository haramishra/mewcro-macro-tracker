import type { Metadata } from "next";
import { Page } from "@/components/page";
import { Trends } from "./trends";

export const metadata: Metadata = { title: "Trends" };

export default function TrendsPage() {
  return (
    <Page>
      <div className="wrap pt-6 sm:pt-10">
        <Trends />
      </div>
    </Page>
  );
}
