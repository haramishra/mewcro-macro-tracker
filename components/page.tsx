import { ViewTransition, type ReactNode } from "react";

/** One screen of the app. Moving between screens from the navigation fades one into the other. */
export function Page({ children }: { children: ReactNode }) {
  const screen = { screen: "screen", default: "none" };
  return (
    <ViewTransition enter={screen} exit={screen} default="none">
      <div>{children}</div>
    </ViewTransition>
  );
}
