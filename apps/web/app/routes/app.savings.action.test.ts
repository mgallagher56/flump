// @vitest-environment node
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

// The global test setup stubs parts of react-router; the action needs the real `data`.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const backendFetch =
  vi.fn<(endpoint: string, options: { method: string; body?: object }) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  loadWorkspacePicture: vi.fn(),
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ user: { id: "u1" }, accessToken: "token" }),
  requireAccessToken: () => "token",
}));

import { action } from "./app.savings";

/** The JSON the action sends for these form fields, as it goes over the wire. */
const sent = async (fields: Record<string, string>): Promise<string> => {
  const request = new Request("http://app.test/app/savings", {
    method: "POST",
    body: new URLSearchParams(fields),
  });
  await action({
    request,
    url: new URL(request.url),
    pattern: "/app/savings",
    params: {},
    context: new RouterContextProvider(),
  });
  return JSON.stringify(backendFetch.mock.calls[0]?.[1].body);
};

describe("app.savings action: a child's money", () => {
  beforeEach(() => {
    backendFetch.mockReset();
    backendFetch.mockResolvedValue({ id: "a1" });
  });
  const create = { intent: "createSavingsAccount", name: "For Sam", type: "Saving", balance: "10" };
  const update = { intent: "updateSavingsAccount", accountId: "a1" };

  it("creates a marked account, and leaves the mark out when the switch is off", async () => {
    expect(await sent({ ...create, childMoney: "true" })).toContain('"childMoney":true');
    backendFetch.mockClear();
    expect(await sent(create)).not.toContain("childMoney");
  });

  it("changes the mark either way, and only when it was sent", async () => {
    expect(await sent({ ...update, childMoney: "true" })).toBe('{"childMoney":true}');
    backendFetch.mockClear();
    expect(await sent({ ...update, childMoney: "false" })).toBe('{"childMoney":false}');
    backendFetch.mockClear();
    expect(await sent({ ...update, balance: "5" })).toBe('{"balance":5}');
  });
});
