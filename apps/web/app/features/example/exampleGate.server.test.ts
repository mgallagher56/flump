// @vitest-environment node
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("~/utils/auth.server", () => ({ getAuthSession: vi.fn() }));
vi.mock("./exampleSession.server", () => ({ chosenExample: vi.fn() }));

import { getAuthSession } from "~/utils/auth.server";
import { exampleGateMiddleware } from "./exampleGate.server";
import { chosenExample } from "./exampleSession.server";

const OK = new Response("page");
/** Where the gate sends this request, or null when it lets it through. */
async function sentTo(path: string, method = "GET"): Promise<string | null> {
  const url = new URL(path, "https://app.flump.test");
  const args = {
    request: new Request(url, { method }),
    url,
    params: {},
    pattern: "/",
    context: new RouterContextProvider(),
  };
  try {
    expect(await exampleGateMiddleware(args, async () => OK)).toBe(OK);
    return null;
  } catch (error) {
    if (!(error instanceof Response)) {
      throw error;
    }
    expect(error.headers.get("Cache-Control")).toBe("no-store");
    return error.headers.get("Location");
  }
}
const signedIn = (user: { id: string } | null) =>
  vi
    .mocked(getAuthSession)
    .mockResolvedValue({ user, accessToken: user && "token", headers: undefined });

describe("exampleGateMiddleware", () => {
  beforeEach(() => {
    vi.mocked(chosenExample).mockResolvedValue("mortgage");
    signedIn(null);
  });

  it.each(["/app/settings?tab=security", "/app/profile", "/app/onboarding", "/app/plus"])(
    "shows the notice in place of %s",
    async (path) => {
      expect(await sentTo(path)).toBe("/example/not-saved");
    },
  );

  it.each(["/app/budget", "/", "/signup", "/login"])("leaves %s alone", async (path) => {
    expect(await sentTo(path)).toBeNull();
  });

  it("never stands in front of somebody signed in", async () => {
    signedIn({ id: "real" });
    expect(await sentTo("/app/settings")).toBeNull();
  });

  it("does nothing with no example chosen, or none offered now", async () => {
    vi.mocked(chosenExample).mockResolvedValue(null);
    expect(await sentTo("/app/settings")).toBeNull();
    expect(getAuthSession).not.toHaveBeenCalled();
  });

  it("leaves a sent form to the page's own sign-in check", async () => {
    expect(await sentTo("/app/settings", "POST")).toBeNull();
  });
});
