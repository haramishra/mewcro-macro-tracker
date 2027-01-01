import { describe, expect, it } from "vitest";
import { sessionSettled, userIdIn } from "./session";

const token = (payload: object) => `header.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.signature`;

describe("userIdIn", () => {
  it("reads the user's ID", () => {
    expect(userIdIn(token({ sub: "user_2abc" }))).toBe("user_2abc");
  });

  it("reads tokens with characters that differ between base64 and base64url", () => {
    const withBoth = token({ name: "??>>~~ÿ", sub: "user_2abc" });
    expect(withBoth).toMatch(/[-_]/);
    expect(userIdIn(withBoth)).toBe("user_2abc");
  });
});

describe("sessionSettled", () => {
  type Session = { id: string } | null | undefined;
  /** Like Clerk, tells a new listener what it has now. */
  function clerk(session: Session) {
    const listeners = new Set<(now: { session?: Session }) => void>();
    return {
      listeners,
      addListener(listener: (now: { session?: Session }) => void) {
        listeners.add(listener);
        listener({ session });
        return () => void listeners.delete(listener);
      },
      switchTo: (next: Session) => listeners.forEach((listener) => listener({ session: next })),
    };
  }

  it.each([["signed in", { id: "sess_1" }], ["signed out", null]])("doesn't wait when %s", async (_, session) => {
    const fake = clerk(session);
    await sessionSettled(fake);
    await Promise.resolve();
    expect(fake.listeners.size).toBe(0);
  });

  it("waits while Clerk is still signing someone in", async () => {
    const fake = clerk(undefined);
    let settled = false;
    const waiting = sessionSettled(fake).then(() => (settled = true));
    fake.switchTo(undefined);
    await new Promise((resolve) => setTimeout(resolve));
    expect(settled).toBe(false);
    fake.switchTo({ id: "sess_1" });
    await waiting;
    await Promise.resolve();
    expect(fake.listeners.size).toBe(0);
  });
});
