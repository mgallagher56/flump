// @vitest-environment node
import { UserEmailResponse } from "@flump/api-contract";
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backendFetch =
  vi.fn<
    (endpoint: string, opts?: { accessToken?: string | null; schema?: object }) => Promise<object>
  >();
const getAuthSession =
  vi.fn<
    (
      args: LoaderFunctionArgs,
    ) => Promise<{ user: { id: string; email?: string } | null; accessToken: string | null }>
  >();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
  backendFetchAll: async () => [],
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: (...a: Parameters<typeof getAuthSession>) => getAuthSession(...a),
}));

import { BackendError } from "~/services/backend-error";
import { loader } from "./app.settings";

const PROFILE = { id: "u1", email: null };

const runLoader = async () => {
  const request = new Request("https://app.example/app/settings");
  const result = await loader({
    request,
    url: new URL(request.url),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  });
  return result.data;
};

describe("settings loader: account email resolution", () => {
  beforeEach(() => {
    backendFetch.mockReset();
    getAuthSession.mockReset();
    getAuthSession.mockResolvedValue({ user: { id: "u1" }, accessToken: "token" });
  });

  it("skips GET /user-profile/email and resolves null when the AuthKit session already has an email", async () => {
    const sessionEmail = ["session", "example.com"].join("@");
    getAuthSession.mockResolvedValue({
      user: { id: "u1", email: sessionEmail },
      accessToken: "token",
    });
    backendFetch.mockImplementation(async (endpoint: string) => {
      if (endpoint === "/user-profile") {
        return PROFILE;
      }
      if (endpoint === "/beta/admin") {
        throw new BackendError("not-found", endpoint, 404);
      }
      if (endpoint === "/household") {
        throw new BackendError("not-found", endpoint, 404);
      }
      throw new Error(`unexpected ${endpoint}`);
    });

    const loaded = await runLoader();
    expect(loaded.accountEmail).toBeNull();
    expect(loaded.userProfile).toEqual(PROFILE);
    const endpoints = backendFetch.mock.calls.map(([endpoint]) => endpoint);
    expect(endpoints).toContain("/user-profile");
    expect(endpoints).not.toContain("/user-profile/email");
  });

  it.each(["", "   "])(
    "calls GET /user-profile/email when the session email is empty or blank (%j)",
    async (blankEmail) => {
      const sampleEmail = ["person", "example.com"].join("@");
      getAuthSession.mockResolvedValue({
        user: { id: "u1", email: blankEmail },
        accessToken: "token",
      });
      backendFetch.mockImplementation(async (endpoint: string) => {
        if (endpoint === "/user-profile") {
          return PROFILE;
        }
        if (endpoint === "/user-profile/email") {
          return { email: sampleEmail };
        }
        if (endpoint === "/beta/admin") {
          throw new BackendError("not-found", endpoint, 404);
        }
        if (endpoint === "/household") {
          throw new BackendError("not-found", endpoint, 404);
        }
        throw new Error(`unexpected ${endpoint}`);
      });

      const loaded = await runLoader();
      expect(loaded.accountEmail).toBe(sampleEmail);
      expect(backendFetch.mock.calls.map(([endpoint]) => endpoint)).toContain(
        "/user-profile/email",
      );
    },
  );

  it("loads the account email from GET /user-profile/email with UserEmailResponse", async () => {
    const sampleEmail = ["person", "example.com"].join("@");
    backendFetch.mockImplementation(async (endpoint: string) => {
      if (endpoint === "/user-profile") {
        return PROFILE;
      }
      if (endpoint === "/user-profile/email") {
        return { email: sampleEmail };
      }
      if (endpoint === "/beta/admin") {
        throw new BackendError("not-found", endpoint, 404);
      }
      if (endpoint === "/household") {
        throw new BackendError("not-found", endpoint, 404);
      }
      throw new Error(`unexpected ${endpoint}`);
    });

    const loaded = await runLoader();
    expect(loaded.accountEmail).toBe(sampleEmail);
    expect(loaded.userProfile).toEqual(PROFILE);
    const emailCall = backendFetch.mock.calls.find(
      ([endpoint]) => endpoint === "/user-profile/email",
    );
    expect(emailCall?.[1]).toMatchObject({ accessToken: "token", schema: UserEmailResponse });
  });

  it("returns null when GET /user-profile/email returns { email: null }", async () => {
    backendFetch.mockImplementation(async (endpoint: string) => {
      if (endpoint === "/user-profile") {
        return PROFILE;
      }
      if (endpoint === "/user-profile/email") {
        return { email: null };
      }
      if (endpoint === "/beta/admin") {
        throw new BackendError("not-found", endpoint, 404);
      }
      if (endpoint === "/household") {
        throw new BackendError("not-found", endpoint, 404);
      }
      throw new Error(`unexpected ${endpoint}`);
    });

    const loaded = await runLoader();
    expect(loaded.accountEmail).toBeNull();
    expect(loaded.userProfile).toEqual(PROFILE);
  });

  it.each([
    ["older backend (404)", new BackendError("not-found", "/user-profile/email", 404)],
    ["server error (500)", new BackendError("server", "/user-profile/email", 500)],
    ["unavailable", new BackendError("unavailable", "/user-profile/email")],
  ])(
    "gives null and still renders the page when /user-profile/email fails (%s)",
    async (_label, failure) => {
      backendFetch.mockImplementation(async (endpoint: string) => {
        if (endpoint === "/user-profile") {
          return PROFILE;
        }
        if (endpoint === "/user-profile/email") {
          throw failure;
        }
        if (endpoint === "/beta/admin") {
          throw new BackendError("not-found", endpoint, 404);
        }
        if (endpoint === "/household") {
          throw new BackendError("not-found", endpoint, 404);
        }
        throw new Error(`unexpected ${endpoint}`);
      });

      const loaded = await runLoader();
      expect(loaded.accountEmail).toBeNull();
      expect(loaded.userProfile).toEqual(PROFILE);
    },
  );
});
