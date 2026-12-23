// @vitest-environment node
import { RouterContextProvider } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backendFetch = vi.fn<(endpoint: string) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (endpoint: string) => backendFetch(endpoint),
}));
const getAuthSession = vi.fn(async (): Promise<{ user: unknown; accessToken: string | null }> => ({
  user: { id: "u1" },
  accessToken: "token",
}));
vi.mock("~/utils/auth.server", () => ({ getAuthSession: () => getAuthSession() }));

import { loader } from "./app.profile";

const argsFor = (url: string): LoaderFunctionArgs => ({
  request: new Request(url),
  url: new URL(url),
  pattern: "/app/profile",
  params: {},
  context: new RouterContextProvider(),
});

/** The loader's thrown redirect, or null when it rendered the page. */
const redirectOf = async (search: string): Promise<[number, string | null] | null> => {
  try {
    await loader(argsFor(`https://app.example/app/profile${search}`));
    return null;
  } catch (error) {
    if (error instanceof Response) {
      return [error.status, error.headers.get("Location")];
    }
    throw error;
  }
};

describe("profile loader", () => {
  beforeEach(() => {
    backendFetch.mockReset();
    backendFetch.mockResolvedValue({ id: "u1", firstName: "Jane" });
    getAuthSession.mockClear();
  });

  it.each([
    ["?tab=security", "/app/settings?tab=security"],
    ["?tab=data", "/app/settings?tab=data"],
    ["?tab=household", "/app/settings?tab=household"],
    ["?tab=ai_connections", "/app/settings?tab=connect-ai"],
    ["?tab=profile_security", "/app/settings?tab=security"],
    // The phone app's own link: its mark must reach the settings page.
    ["?tab=security&app=1", "/app/settings?tab=security&app=1"],
    ["?tab=data&from=email", "/app/settings?tab=data&from=email"],
  ])(
    "sends the old settings link %s permanently to %s, before any backend call",
    async (search, to) => {
      expect(await redirectOf(search)).toEqual([301, to]);
      expect(backendFetch).not.toHaveBeenCalled();
    },
  );

  it.each(["", "?tab=profile", "?tab=nope"])("renders the Profile page for %j", async (search) => {
    expect(await redirectOf(search)).toBeNull();
    const result = await loader(argsFor(`https://app.example/app/profile${search}`));
    expect(result.data.userProfile).toEqual({ id: "u1", firstName: "Jane" });
    expect(backendFetch).toHaveBeenCalledWith("/user-profile");
  });

  it("passes the sign-in names on as typed fallbacks, the user's own before its metadata", async () => {
    getAuthSession.mockResolvedValueOnce({
      user: {
        firstName: "Jo",
        lastName: 7,
        user_metadata: { first_name: "X", last_name: "Bloggs" },
      },
      accessToken: "token",
    });
    const result = await loader(argsFor("https://app.example/app/profile"));
    expect(result.data.user).toEqual({ firstName: "Jo", lastName: "Bloggs" });
  });

  const sessionEmail = ["session", "example.com"].join("@");
  const providerEmail = ["person", "example.com"].join("@");

  it.each([undefined, "   ", sessionEmail])(
    "shows the provider's email, whatever the session's copy says (%j)",
    async (email) => {
      getAuthSession.mockResolvedValueOnce({ user: { id: "u1", email }, accessToken: "token" });
      backendFetch.mockImplementation(async (endpoint) =>
        endpoint === "/user-profile/email" ? { email: providerEmail } : { id: "u1" },
      );
      const result = await loader(argsFor("https://app.example/app/profile"));
      expect(result.data.email).toBe(providerEmail);
    },
  );

  it("falls back to the session's email when the provider's cannot be read", async () => {
    getAuthSession.mockResolvedValueOnce({
      user: { id: "u1", email: ` ${sessionEmail} ` },
      accessToken: "token",
    });
    backendFetch.mockImplementation(async (endpoint) =>
      endpoint === "/user-profile/email" ? { email: null } : { id: "u1" },
    );
    const result = await loader(argsFor("https://app.example/app/profile"));
    expect(result.data.email).toBe(sessionEmail);
  });

  it("still renders the profile, with no email, when the email cannot be read", async () => {
    backendFetch.mockImplementation(async (endpoint) => {
      if (endpoint === "/user-profile/email") {
        throw new Error("unavailable");
      }
      return { id: "u1", firstName: "Jane" };
    });
    const result = await loader(argsFor("https://app.example/app/profile"));
    expect(result.data.email).toBeNull();
    expect(result.data.userProfile).toEqual({ id: "u1", firstName: "Jane" });
  });
});
