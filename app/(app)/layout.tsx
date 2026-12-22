import { SiteNav } from "@/components/site-nav";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16">
      <SiteNav />
      <main>{children}</main>
    </div>
  );
}
