import { LocalData } from "@/components/local-data";
import { SiteNav } from "@/components/site-nav";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteNav />
      <LocalData />
      <main className="pb-36 sm:pb-24">{children}</main>
    </>
  );
}
