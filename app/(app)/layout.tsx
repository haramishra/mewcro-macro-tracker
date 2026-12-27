import { NewDay } from "@/components/new-day";
import { SiteNav } from "@/components/site-nav";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <NewDay />
      <SiteNav />
      <main className="pb-36 sm:pb-24">{children}</main>
    </>
  );
}
