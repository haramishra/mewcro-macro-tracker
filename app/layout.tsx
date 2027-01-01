import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo" });

export const metadata: Metadata = {
  applicationName: "mewcro",
  title: { default: "mewcro", template: "%s · mewcro" },
  description: "Track your calorie deficit and macros",
};

export const viewport: Viewport = { themeColor: "#f4f2f1", colorScheme: "light", viewportFit: "cover" };

/** Makes Clerk's forms look like the rest of the app. The colors are in globals.css. */
const clerkAppearance = {
  variables: {
    colorPrimary: "var(--action)",
    colorPrimaryForeground: "var(--primary-foreground)",
    colorForeground: "var(--foreground)",
    colorMutedForeground: "var(--muted-foreground)",
    colorBackground: "var(--card)",
    colorDanger: "var(--destructive)",
    fontFamily: "inherit",
    borderRadius: "var(--radius)",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${archivo.variable} h-full antialiased`}>
      <body className="min-h-full">
        <ClerkProvider
          signInUrl="/login"
          signUpUrl="/signup"
          // "/" sends new users to onboarding.
          signInForceRedirectUrl="/"
          signUpForceRedirectUrl="/"
          appearance={clerkAppearance}
        >
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
