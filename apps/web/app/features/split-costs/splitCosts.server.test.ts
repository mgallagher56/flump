// @vitest-environment node
import {
  SPLIT_GROUP_REFUSED,
  SPLIT_PAYMENT_RECORDED,
  SPLIT_PERSON_IN_USE,
  SPLIT_REFUSED,
} from "@flump/copy/splitCosts";
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));

interface Sent {
  accessToken?: string;
  method?: string;
  body?: object;
  ifMatch?: string;
}
const backendFetch = vi.fn<(path: string, options: Sent) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ user: { id: "u1" }, accessToken: "tok" }),
  requireAccessToken: ({ accessToken }: { accessToken?: string }) => accessToken,
}));

import { BackendError } from "~/services/backend-error";
import { CONFLICT_MESSAGE } from "~/services/conflict";
import {
  LINK_TOKEN,
  LISBON,
  LISBON_ACTIVITY,
  PRIYA,
  SAM,
  TODAY,
  VERSION,
} from "./splitCosts.fixtures";
import { loadSplitGroup, splitCostsAction } from "./splitCosts.server";

const args = (request: Request, group = LISBON.id): LoaderFunctionArgs => ({
  request,
  url: new URL(request.url),
  pattern: "/",
  params: { group },
  context: new RouterContextProvider(),
});
const URL_OF_GROUP = `http://localhost/app/split-costs/${LISBON.id}`;
const post = (intent: string, fields: { id?: string; version?: string; payload?: object } = {}) => {
  const body = new FormData();
  body.set("intent", intent);
  for (const [key, value] of Object.entries(fields)) {
    body.set(key, typeof value === "string" ? value : JSON.stringify(value));
  }
  return splitCostsAction(args(new Request(URL_OF_GROUP, { method: "POST", body })));
};
const PATH = `/split-groups/${LISBON.id}`;
const COST = "00000000-0000-4000-8000-000000000031";
const cost = {
  what: "Taxi",
  amount: 10,
  paidBy: SAM,
  date: TODAY,
  method: "equal",
  people: [{ personId: SAM }, { personId: PRIYA }],
  original: null,
};
const payment = { id: COST, from: PRIYA, to: SAM, amount: 5, date: TODAY };
const person = { id: PRIYA, name: "Priya" };

/** Where a redirect goes; null for any other answer. */
const locationOf = (answer: unknown) =>
  answer instanceof Response ? answer.headers.get("Location") : null;

describe("the Split costs action", () => {
  beforeEach(() => {
    backendFetch.mockReset();
    backendFetch.mockResolvedValue({});
  });

  it.each([
    ["update-group", { payload: { name: "Porto" }, version: VERSION }, "PATCH", PATH],
    ["add-person", { payload: person }, "POST", `${PATH}/people`],
    [
      "update-person",
      { id: PRIYA, payload: { name: "P" }, version: VERSION },
      "PATCH",
      `${PATH}/people/${PRIYA}`,
    ],
    ["remove-person", { id: PRIYA }, "DELETE", `${PATH}/people/${PRIYA}`],
    ["add-cost", { payload: { id: COST, ...cost } }, "POST", `${PATH}/costs`],
    [
      "update-cost",
      { id: COST, payload: cost, version: VERSION },
      "PATCH",
      `${PATH}/costs/${COST}`,
    ],
    ["delete-cost", { id: COST }, "DELETE", `${PATH}/costs/${COST}`],
    ["restore-cost", { id: COST, payload: {} }, "POST", `${PATH}/costs/${COST}/restore`],
    ["add-payment", { payload: payment }, "POST", `${PATH}/payments`],
    ["delete-payment", { id: COST }, "DELETE", `${PATH}/payments/${COST}`],
    ["turn-off-link", {}, "DELETE", `${PATH}/link`],
    ["end-access", { id: PRIYA }, "DELETE", `${PATH}/people/${PRIYA}/access`],
  ] as const)(
    "%s sends one request, and an edit sends its version",
    async (intent, fields, method, path) => {
      expect(await post(intent, fields)).toEqual({ success: true });
      expect(backendFetch).toHaveBeenCalledTimes(1);
      const [sentTo, sent] = backendFetch.mock.calls[0] ?? [];
      expect([sentTo, sent?.method, sent?.accessToken]).toEqual([path, method, "tok"]);
      expect(sent?.body).toEqual("payload" in fields ? fields.payload : undefined);
      expect(sent?.ifMatch).toBe(method === "PATCH" ? `"${VERSION}"` : undefined);
    },
  );

  it("makes the group's link", async () => {
    expect(await post("turn-on-link")).toEqual({ success: true });
    expect(backendFetch).toHaveBeenCalledWith(
      `${PATH}/link`,
      expect.objectContaining({ method: "POST", accessToken: "tok", body: {} }),
    );
  });

  it("opens a new group, and goes back to the list after leaving one", async () => {
    const created = await post("create-group", {
      payload: { id: LISBON.id, name: "Lisbon", me: { id: SAM, name: "Sam" }, people: [] },
    });
    expect(locationOf(created)).toBe(`/app/split-costs/${LISBON.id}`);
    const left = await post("leave-group", { payload: { deletesGroup: true } });
    expect(locationOf(left)).toBe("/app/split-costs");
    expect(backendFetch).toHaveBeenLastCalledWith(
      `${PATH}/leave`,
      expect.objectContaining({ method: "POST", body: { deletesGroup: true } }),
    );
  });

  it.each([400, 404, 409, 422])(
    "says a %i was refused, and never why in the server's words",
    async (status) => {
      backendFetch.mockRejectedValue(new BackendError("client", PATH, status));
      expect(await post("delete-cost", { id: COST })).toMatchObject({
        data: { success: false, error: SPLIT_REFUSED },
        init: { status },
      });
    },
  );

  it("tells someone that the cost was changed by someone else", async () => {
    backendFetch.mockRejectedValue(new BackendError("client", PATH, 412));
    expect(await post("update-cost", { id: COST, payload: cost, version: VERSION })).toMatchObject({
      data: { success: false, error: CONFLICT_MESSAGE },
      init: { status: 412 },
    });
  });

  it("says why a person cannot be removed, or a payment or a group was not added", async () => {
    backendFetch.mockRejectedValue(new BackendError("client", PATH, 409));
    expect(await post("remove-person", { id: PRIYA })).toMatchObject({
      data: { error: SPLIT_PERSON_IN_USE },
    });
    expect(await post("add-payment", { payload: payment })).toMatchObject({
      data: { error: SPLIT_PAYMENT_RECORDED },
    });
    const payload = { id: LISBON.id, name: "Lisbon", me: { id: SAM, name: "Sam" }, people: [] };
    expect(await post("create-group", { payload })).toMatchObject({
      data: { error: SPLIT_GROUP_REFUSED },
    });
  });

  it("says when an add's id was used before, so it is not sent under it for ever", async () => {
    const payload = { id: COST, ...cost };
    backendFetch.mockRejectedValue(new BackendError("client", PATH, 409));
    expect(await post("add-cost", { payload })).toMatchObject({ data: { keyUsed: true } });
    backendFetch.mockRejectedValue(new BackendError("client", PATH, 400));
    expect(await post("add-cost", { payload })).toMatchObject({ data: { keyUsed: false } });
  });

  it("sends nothing for a payload the contract refuses, or an unknown intent", async () => {
    // Answered, not thrown: the error page would take the place of the form.
    expect(await post("add-cost", { payload: { id: COST, ...cost, amount: 0 } })).toMatchObject({
      data: { success: false, error: SPLIT_REFUSED },
      init: { status: 400 },
    });
    await expect(post("make-tea")).rejects.toThrow("Unsupported Split costs intent");
    expect(backendFetch).not.toHaveBeenCalled();
  });
});

describe("the group's loader", () => {
  it("reads the group, its activity and its link, and today in London", async () => {
    vi.useFakeTimers({ now: new Date("2026-06-30T23:30:00Z"), toFake: ["Date"] });
    backendFetch.mockReset();
    const link = { token: LINK_TOKEN };
    backendFetch.mockImplementation(async (path) => {
      if (path.endsWith("/link")) {
        return { link };
      }
      return path.endsWith("/activity") ? { activity: LISBON_ACTIVITY } : LISBON;
    });
    // Half past midnight in London, in British Summer Time.
    expect(await loadSplitGroup(args(new Request(URL_OF_GROUP)))).toEqual({
      group: LISBON,
      activity: LISBON_ACTIVITY,
      link,
      today: "2026-07-01",
    });
    vi.useRealTimers();
  });
});
