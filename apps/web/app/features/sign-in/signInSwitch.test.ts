// @vitest-environment node
import { expect, it } from "vite-plus/test";
import { toSignIn } from "./signInSwitch.server";

it("opens the sign-in page as a new document, which has a policy of its own", () => {
  expect(toSignIn("/app").headers.get("X-Remix-Reload-Document")).toBe("true");
});
