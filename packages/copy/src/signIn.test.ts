import { SIGN_IN_REFUSALS } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { SIGN_IN_PROBLEMS, signInSentBody } from "./signIn.js";

describe("sign-in copy", () => {
  it("never says whether the address has an account", () => {
    expect(signInSentBody("a@b.test", "browser")).toBe(
      "If a@b.test can sign in to Flump, a 6-digit code is on its way. It works for 10 minutes, in this browser only. Never share it with anyone.",
    );
  });

  it("has words for every refusal the server gives", () => {
    expect(Object.keys(SIGN_IN_PROBLEMS).sort()).toEqual([...SIGN_IN_REFUSALS, "email"].sort());
  });
});
