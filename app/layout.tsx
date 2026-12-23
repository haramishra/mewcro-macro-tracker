import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  applicationName: "mewcro",
  title: { default: "mewcro", template: "%s · mewcro" },
  description: "Personal macro tracker",
};

export const viewport: Viewport = { themeColor: "#f6f6f6", colorScheme: "light", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
