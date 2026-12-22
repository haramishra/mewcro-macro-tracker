import { NewDay } from "@/components/new-day";
import { SiteNav } from "@/components/site-nav";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-32 sm:px-6 sm:pb-16">
      <NewDay />
      <SiteNav />
      <main>{children}</main>
    </div>
  );
}
