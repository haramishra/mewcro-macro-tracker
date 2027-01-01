import { describe, expect, it } from "vitest";
import { userIdIn } from "./session";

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
