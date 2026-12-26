import { describe, expect, it } from "vite-plus/test";
import { appHost } from "./approveSignIn";

describe("appHost", () => {
  it("names an app by the host its metadata is served from", () => {
    expect(appHost("https://claude.ai/oauth/client-metadata.json")).toBe("claude.ai");
  });

  it.each([
    "client_01TESTTESTTESTTESTTESTTEST",
    "http://claude.ai/client.json",
    "javascript:alert(1)",
    "claude.ai",
  ])("names no app by %s", (clientId) => {
    expect(appHost(clientId)).toBeNull();
  });

  it("is not taken in by a name before the host", () => {
    expect(appHost("https://claude.ai@evil.example/client.json")).toBe("evil.example");
  });
});
