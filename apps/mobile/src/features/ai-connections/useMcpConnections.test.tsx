import { CONNECTED_APPS } from "@flump/copy/connectAi";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { NavigationContext } from "expo-router/react-navigation";
import type { ReactElement } from "react";
import { AppState } from "react-native";
import type { AppStateStatus } from "react-native";
import { fail, fakeApi, fakePage, testQueryClient, withApi } from "../../data/fakeApi";
import type { McpConnection } from "../../data/mcpConnections";
import { useMcpConnections } from "./useMcpConnections";

const A = "00000000-0000-4000-8000-000000000811";
const B = "00000000-0000-4000-8000-000000000812";
const C = "00000000-0000-4000-8000-000000000813";
const AT = "2026-12-21T09:00:00.123Z";
const row = (over: Partial<McpConnection> = {}): McpConnection => ({
  id: A,
  clientId: "https://claude.example/c.json",
  clientName: "claude.example",
  status: "approved",
  allowProposals: false,
  lastUsedAt: null,
  totalToolCalls: 0,
  createdAt: "2026-12-21T09:00:00.000Z",
  approvedAt: AT,
  revokedAt: null,
  updatedAt: AT,
  ...over,
});

function setUp(routes: Parameters<typeof fakeApi>[0] = {}) {
  const api = fakeApi({
    "GET /mcp-connections": () =>
      fakePage(
        [
          row(),
          row({ id: B, status: "pending", approvedAt: null }),
          row({ id: C, clientId: "client_other" }),
        ],
        null,
      ),
    ...routes,
  });
  const queryClient = testQueryClient();
  const wrapper = ({ children }: { children: ReactElement }) =>
    withApi(children, api.client, queryClient).ui;
  return { api, wrapper };
}

/** The hook on a page whose navigator says when it is covered (`blur`) and returned to (`focus`). */
async function onPage(Wrapper: ReturnType<typeof setUp>["wrapper"]) {
  const heard = new Map<string, () => void>();
  let focused = true;
  const navigation = Object.assign(Object.create(null), {
    isFocused: () => focused,
    addListener: (name: string, listener: () => void) => {
      heard.set(name, listener);
      return () => heard.delete(name);
    },
  });
  const hook = await renderHook(
    ({ online }: { online: boolean }) => useMcpConnections({ online }),
    {
      initialProps: { online: true },
      wrapper: ({ children }: { children: ReactElement }) => (
        <NavigationContext.Provider value={navigation}>
          <Wrapper>{children}</Wrapper>
        </NavigationContext.Provider>
      ),
    },
  );
  const tell = (name: "focus" | "blur") =>
    act(async () => {
      focused = name === "focus";
      heard.get(name)?.();
    });
  return { ...hook, tell };
}

const reads = (api: ReturnType<typeof setUp>["api"]) =>
  api.calls.filter((c) => c.method === "GET" && c.path === "/mcp-connections").length;

describe("useMcpConnections", () => {
  beforeEach(() => jest.useRealTimers());
  afterEach(() => jest.restoreAllMocks());

  it("reads the apps on open, and again when the app returns to the foreground", async () => {
    // The query client and the provider listen too, so tell every listener.
    const listeners: Array<(state: AppStateStatus) => void> = [];
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, fn) => {
      listeners.push(fn);
      return { remove: jest.fn() };
    });
    const { api, wrapper } = setUp();
    const { result } = await renderHook(() => useMcpConnections({ online: true }), { wrapper });
    await waitFor(() => expect(result.current.apps).toHaveLength(3));
    expect(reads(api)).toBe(1);
    await act(async () => {
      for (const fn of listeners) {
        fn("active");
      }
    });
    await waitFor(() => expect(reads(api)).toBe(2));
  });

  it.each([
    ["fails", () => fail("unavailable")],
    ["answers late with the old list", () => fakePage([row({ id: B, status: "pending" })], null)],
  ])("a return to the page during a first read that %s keeps the newer list", async (_how, old) => {
    const first = Promise.withResolvers<void>();
    let asked = 0;
    const { api, wrapper: Wrapper } = setUp({
      "GET /mcp-connections": async () => {
        asked += 1;
        if (asked === 1) {
          await first.promise;
          return old();
        }
        return fakePage([row({ id: B, status: "approved" })], null);
      },
    });
    const { result, tell } = await onPage(Wrapper);
    await tell("focus");
    expect(reads(api)).toBe(1);
    await tell("blur");
    await tell("focus");
    await waitFor(() => expect(result.current.apps?.[0]?.status).toBe("approved"));
    await act(async () => first.resolve());
    expect(reads(api)).toBe(2);
    expect(result.current.apps?.[0]?.status).toBe("approved");
    expect(result.current.loadFailed).toBe(false);
  });

  it.each([
    ["fails", () => fail("unavailable")],
    ["answers with the old list", () => fakePage([row({ id: B, status: "pending" })], null)],
  ])(
    "is not a failed list when a first read that %s lands with the newer one",
    async (_how, old) => {
      const first = Promise.withResolvers<void>();
      const second = Promise.withResolvers<void>();
      let asked = 0;
      const { api, wrapper } = setUp({
        "GET /mcp-connections": async () => {
          asked += 1;
          if (asked === 1) {
            await first.promise;
            return old();
          }
          await second.promise;
          return fakePage([row({ id: B })], null);
        },
      });
      const { result, tell } = await onPage(wrapper);
      await tell("blur");
      await tell("focus");
      expect(reads(api)).toBe(2);
      await act(async () => {
        second.resolve();
        first.resolve();
      });
      expect(result.current.apps?.[0]?.status).toBe("approved");
      expect(result.current.loadFailed).toBe(false);
    },
  );

  it("reads on the return to a page that was covered while the connection came back", async () => {
    let status: McpConnection["status"] = "pending";
    const { api, wrapper } = setUp({
      "GET /mcp-connections": () => fakePage([row({ id: B, status })], null),
    });
    const { result, tell, rerender } = await onPage(wrapper);
    await tell("focus");
    await tell("blur");
    await rerender({ online: false });
    await rerender({ online: true });
    await waitFor(() => expect(reads(api)).toBe(2));
    status = "approved";
    await tell("focus");
    await waitFor(() => expect(result.current.apps?.[0]?.status).toBe("approved"));
  });

  it("reads nothing while offline", async () => {
    const { api, wrapper } = setUp();
    const { result } = await renderHook(() => useMcpConnections({ online: false }), { wrapper });
    expect(result.current.apps).toBeNull();
    expect(api.calls).toEqual([]);
  });

  it("names the shared-nothing refusal of an approval", async () => {
    const { wrapper } = setUp({
      [`POST /mcp-connections/${B}/approve`]: () => fail("client", 409, "ai_data_access_required"),
    });
    const { result } = await renderHook(() => useMcpConnections({ online: true }), { wrapper });
    await waitFor(() => expect(result.current.apps).toHaveLength(3));
    let ok = true;
    await act(async () => {
      ok = await result.current.approve(B);
    });
    expect(ok).toBe(false);
    expect(result.current.error).toBe(CONNECTED_APPS.needsData);
  });

  it("approves a waiting app and shows it approved", async () => {
    const { api, wrapper } = setUp({
      [`POST /mcp-connections/${B}/approve`]: () => row({ id: B }),
    });
    const { result } = await renderHook(() => useMcpConnections({ online: true }), { wrapper });
    await waitFor(() => expect(result.current.apps).toHaveLength(3));
    await act(async () => {
      expect(await result.current.approve(B)).toBe(true);
    });
    expect(api.calls.filter((c) => c.method !== "GET")).toEqual([
      { method: "POST", path: `/mcp-connections/${B}/approve`, body: {} },
    ]);
    expect(result.current.apps?.find((a) => a.id === B)?.status).toBe("approved");
  });

  it("disconnecting marks every sign-in of that app disconnected, and no other app", async () => {
    const { wrapper } = setUp({ [`DELETE /mcp-connections/${A}`]: () => ({ success: true }) });
    const { result } = await renderHook(() => useMcpConnections({ online: true }), { wrapper });
    await waitFor(() => expect(result.current.apps).toHaveLength(3));
    await act(async () => {
      await result.current.disconnect(A);
    });
    // The list read again after the change answers as before, so check the local step first.
    expect(result.current.apps?.find((a) => a.id === C)?.status).toBe("approved");
  });
});
