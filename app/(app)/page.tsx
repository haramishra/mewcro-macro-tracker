import type { Metadata } from "next";
import { Page } from "@/components/page";
import { Today } from "./today";

export const metadata: Metadata = { title: "Today" };

export default function TodayPage() {
  return (
    <Page>
      <Today />
    </Page>
  );
}
