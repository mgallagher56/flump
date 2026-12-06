import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { CreatedMcpToken } from "../../data/mcpTokens";
import { useConnectAi } from "./useConnectAi";

const ROW_ID = "00000000-0000-4000-8000-000000000718";

const created = (): CreatedMcpToken => ({
  id: ROW_ID,
  name: "Claude Desktop",
  tokenPrefix: ["flump", "pat", "aaaa...aaaa"].join("_"),
  rawToken: `flump_pat_${"a".repeat(32)}`,
  scopes: ["mcp:read:anonymized"],
  anonymizeInstitutions: true,
  expiresAt: "2027-02-11T10:00:00.000Z",
  createdAt: "2026-11-13T10:00:00.000Z",
});

function setUp() {
  const api = fakeApi({
    "GET /mcp-tokens": () => [],
    "POST /mcp-tokens": () => created(),
    [`DELETE /mcp-tokens/${ROW_ID}`]: () => undefined,
    "GET /mcp-tokens/context-pack?anonymize=true": () => ({ pack: {}, markdown: "# Summary" }),
  });
  const queryClient = testQueryClient();
  const wrapper = ({ children }: { children: ReactElement }) =>
    withApi(children, api.client, queryClient).ui;
  return { api, wrapper };
}

// A double tap calls the action twice before any render lands, so the `creating`, `revoking` and
// `exporting` states cannot stop the second call: only the in-flight guards can.
describe("useConnectAi double taps", () => {
  beforeEach(() => jest.useRealTimers());

  it("create sends one request when called twice at once", async () => {
    const { api, wrapper } = setUp();
    const { result } = await renderHook(() => useConnectAi({ online: true }), { wrapper });
    await waitFor(() => expect(result.current.tokens).toEqual([]));

    const input = { name: "Claude Desktop", expiryDays: 90, allowStaging: false } as const;
    let outcomes: Array<boolean> = [];
    await act(async () => {
      outcomes = await Promise.all([result.current.create(input), result.current.create(input)]);
    });
    expect(api.calls.filter((c) => c.method === "POST")).toHaveLength(1);
    expect(outcomes).toEqual([true, false]);
  });

  it("revoke sends one request when called twice at once", async () => {
    const { api, wrapper } = setUp();
    const { result } = await renderHook(() => useConnectAi({ online: true }), { wrapper });
    await waitFor(() => expect(result.current.tokens).toEqual([]));

    await act(async () => {
      await Promise.all([result.current.revoke(ROW_ID), result.current.revoke(ROW_ID)]);
    });
    expect(api.calls.filter((c) => c.method === "DELETE")).toHaveLength(1);
  });

  it("exportSummary sends one request when called twice at once", async () => {
    const { api, wrapper } = setUp();
    const { result } = await renderHook(() => useConnectAi({ online: true }), { wrapper });
    await waitFor(() => expect(result.current.tokens).toEqual([]));

    await act(async () => {
      await Promise.all([result.current.exportSummary(true), result.current.exportSummary(true)]);
    });
    expect(api.calls.filter((c) => c.path.startsWith("/mcp-tokens/context-pack"))).toHaveLength(1);
  });
});
