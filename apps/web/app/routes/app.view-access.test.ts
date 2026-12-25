// @vitest-environment node
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));
const backendFetch = vi.fn<(endpoint: string, opts?: { method?: string }) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));
let signedInAs = "u1";
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ user: { id: signedInAs }, accessToken: "tok" }),
}));

import { OPEN_ACCESS } from "~/features/view-access/fixtures";
import { VIEW_ACCESS_INTENT } from "~/features/view-access/viewAccess";
import { BackendError } from "~/services/backend-error";
import { action as changeAction, loader as changeLoader } from "./app.view-access.$id";
import { action as giveAction, loader as giveLoader } from "./app.view-access.give";

const args = (form?: Array<[string, string]>, id?: string): LoaderFunctionArgs => {
  const request = new Request("https://app.example/app/view-access/give", {
    ...(form && { method: "POST", body: new URLSearchParams(form) }),
  });
  return {
    request,
    url: new URL(request.url),
    pattern: "/",
    params: id === undefined ? {} : { id },
    context: new RouterContextProvider(),
  };
};
const LIST = { items: [OPEN_ACCESS], taxYears: ["2026/27"] };

describe("the giver's pages", () => {
  beforeEach(() => vi.resetAllMocks());

  it("offers the tax years with records and the day each end would be", async () => {
    backendFetch.mockResolvedValueOnce(LIST);
    const { data, init } = await giveLoader(args());
    expect(data.taxYears).toEqual(["2026/27"]);
    expect(data.ends.map(({ months }) => months)).toEqual([1, 3, 12]);
    expect(new Headers(init?.headers).get("Cache-Control")).toBe("no-store");
  });

  it("marks each person apart without their id, and names the accesses there are", async () => {
    backendFetch.mockResolvedValue(LIST);
    const { personMark: mine, accessIds } = (await giveLoader(args())).data;
    expect(accessIds).toEqual([OPEN_ACCESS.id]);
    expect(mine).toMatch(/^[\w-]{43}$/);
    expect((await changeLoader(args(undefined, OPEN_ACCESS.id))).data.personMark).toBe(mine);
    signedInAs = "u2";
    onTestFinished(() => {
      signedInAs = "u1";
    });
    expect((await giveLoader(args())).data.personMark).not.toBe(mine);
  });

  it("reads one access, and goes back to Settings for one that is not there", async () => {
    backendFetch.mockResolvedValue(LIST);
    expect((await changeLoader(args(undefined, OPEN_ACCESS.id))).data.access).toEqual(OPEN_ACCESS);
    const missing = await changeLoader(args(undefined, "other")).catch((error: unknown) => error);
    expect(missing instanceof Response && missing.headers.get("Location")).toBe(
      "/app/settings?tab=data#settings-view-access",
    );
  });

  it("hands a failed read to the error page", async () => {
    backendFetch.mockRejectedValue(new BackendError("server", "/view-access", 500));
    await expect(giveLoader(args())).rejects.toMatchObject({ init: { status: 502 } });
    await expect(changeLoader(args(undefined, OPEN_ACCESS.id))).rejects.toMatchObject({
      init: { status: 502 },
    });
  });

  it("does only what the page asks for", async () => {
    backendFetch.mockResolvedValue({ success: true });
    const ticks: Array<[string, string]> = [["parts", "pay"]];
    await giveAction(args([["intent", VIEW_ACCESS_INTENT.preview], ...ticks]));
    await changeAction(args([["intent", VIEW_ACCESS_INTENT.preview], ...ticks], "a1"));
    await changeAction(
      args(
        [
          ["intent", VIEW_ACCESS_INTENT.save],
          ["addParts", "pay"],
        ],
        "a1",
      ),
    );
    await changeAction(args([["intent", VIEW_ACCESS_INTENT.stop]], "a1"));
    expect(backendFetch.mock.calls.map(([endpoint, opts]) => [opts?.method, endpoint])).toEqual([
      ["POST", "/view-access/preview"],
      ["POST", "/view-access/preview"],
      ["PATCH", "/view-access/a1"],
      ["POST", "/view-access/a1/stop"],
    ]);
    backendFetch.mockClear();
    expect((await giveAction(args([["intent", "other"]]))).data).toMatchObject({ ok: false });
    expect((await giveAction(args([["intent", VIEW_ACCESS_INTENT.give]]))).data.ok).toBe(false);
    expect((await changeAction(args([["intent", "other"]], "a1"))).data.ok).toBe(false);
    expect(backendFetch).not.toHaveBeenCalled();
  });
});
