// @vitest-environment node
import { VIEW_ACCESS_FORM } from "@flump/copy/viewAccess";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));
const backendFetch =
  vi.fn<(endpoint: string, opts?: { method?: string; body?: unknown }) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));

import { BackendError } from "~/services/backend-error";
import { WAITING_ACCESS } from "./fixtures";
import { viewAccessBody } from "./useViewAccessWrite";
import {
  giveAction,
  leaveAction,
  previewAction,
  readViewed,
  saveAction,
  stopAction,
  viewAccessEnds,
} from "./viewAccess.server";

const REQUEST = new Request("https://app.example/app/view-access/give", { method: "POST" });
// Built at runtime so no token-shaped literal sits in the source: 43 base64url characters.
const TOKEN = `${"v".repeat(20)}${"Q".repeat(20)}-_7`;
const GIVE = {
  email: "sam@example.com",
  kind: "accountant",
  parts: ["budget"],
  taxYears: ["2026/27"],
  months: 3,
};
const refusal = (status: number, code?: string) => {
  const error = new BackendError("client", "/view-access", status);
  error.code = code;
  return error;
};
const give = (fields = GIVE) => giveAction(REQUEST, "tok", viewAccessBody("give", fields));
const callOf = (index = 0) => backendFetch.mock.calls[index];

describe("giving view-only access", () => {
  beforeEach(() => vi.resetAllMocks());

  it("answers the link on the address the person is using, never stored", async () => {
    backendFetch.mockResolvedValueOnce({ access: WAITING_ACCESS, token: TOKEN });
    const answer = await give();
    expect(callOf()?.[0]).toBe("/view-access");
    expect(callOf()?.[1]?.body).toEqual(GIVE);
    expect(answer.data).toEqual({
      ok: true,
      done: "given",
      access: WAITING_ACCESS,
      link: `https://app.example/view/join/${TOKEN}`,
    });
    expect(new Headers(answer.init?.headers).get("Cache-Control")).toBe("no-store");
  });

  it("sends nothing for an address that is not one, or with nothing chosen", async () => {
    expect((await give({ ...GIVE, email: "sam" })).data).toMatchObject({
      error: VIEW_ACCESS_FORM.emailInvalid,
    });
    expect((await give({ ...GIVE, kind: "bank" })).data).toMatchObject({ ok: false });
    expect(
      (await previewAction("tok", viewAccessBody("p", { parts: ["secrets"] }))).data,
    ).toMatchObject({ ok: false });
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it.each([
    [403, "recent_login_required", "recent-login", VIEW_ACCESS_FORM.makeFailed],
    [409, "too_many_open", "other", VIEW_ACCESS_FORM.tooMany],
    [400, "tax_year_without_records", "other", VIEW_ACCESS_FORM.noRecords],
    [429, undefined, "other", VIEW_ACCESS_FORM.busy],
    [500, undefined, "other", VIEW_ACCESS_FORM.makeFailed],
  ])("puts a %s %s into words, without the address", async (status, code, problem, error) => {
    backendFetch.mockRejectedValueOnce(refusal(status, code));
    const answer = await give();
    expect(answer.init?.status).toBe(status);
    expect(answer.data).toEqual({ ok: false, problem, error });
    expect(JSON.stringify(answer.data)).not.toContain("sam@");
  });

  it("previews the ticks as a viewer would be sent them, with their UK day", async () => {
    // Half past midnight on 1 July in the UK, still 30 June in UTC.
    vi.useFakeTimers({ now: new Date("2026-06-30T23:30:00Z"), toFake: ["Date"] });
    onTestFinished(() => void vi.useRealTimers());
    backendFetch.mockResolvedValueOnce({ pay: null });
    const answer = await previewAction(
      "tok",
      viewAccessBody("p", { parts: ["pay"], taxYears: [] }),
    );
    expect(callOf()?.[0]).toBe("/view-access/preview");
    expect(callOf()?.[1]?.body).toEqual({ parts: ["pay"], taxYears: [] });
    expect(answer.data).toEqual({
      ok: true,
      done: "preview",
      figures: { pay: null },
      figuresOn: "2026-07-01",
    });
    backendFetch.mockRejectedValueOnce(refusal(500));
    expect(
      (await previewAction("tok", viewAccessBody("p", { parts: ["pay"], taxYears: [] }))).data,
    ).toMatchObject({ error: VIEW_ACCESS_FORM.previewFailed });
  });

  it("counts each end in UK calendar months", () => {
    // Just after midnight on 1 July in the UK, still 30 June in UTC.
    expect(viewAccessEnds(new Date("2026-06-30T23:30:00Z"))).toEqual([
      { months: 1, endsOn: "2026-08-01" },
      { months: 3, endsOn: "2026-10-01" },
      { months: 12, endsOn: "2027-07-01" },
    ]);
  });
});

describe("changing and stopping", () => {
  beforeEach(() => vi.resetAllMocks());
  const change = viewAccessBody("save", {
    addParts: ["pay"],
    addTaxYears: [],
    removeParts: ["budget"],
    removeTaxYears: ["2025/26"],
    months: 12,
  });

  it("sends only what to add, what to remove and the new end", async () => {
    backendFetch.mockResolvedValueOnce(WAITING_ACCESS);
    expect((await saveAction("tok", "a1", change)).data).toEqual({ ok: true, done: "saved" });
    expect(callOf()?.[0]).toBe("/view-access/a1");
    expect(callOf()?.[1]).toMatchObject({
      method: "PATCH",
      body: {
        add: { parts: ["pay"], taxYears: [] },
        remove: { parts: ["budget"], taxYears: ["2025/26"] },
        months: 12,
      },
    });
  });

  it("leaves the end out when it is kept", async () => {
    backendFetch.mockResolvedValueOnce(WAITING_ACCESS);
    await saveAction("tok", "a1", viewAccessBody("save", { addParts: ["pay"], months: null }));
    expect(callOf()?.[1]?.body).not.toHaveProperty("months", expect.anything());
  });

  it.each([
    [409, "nothing_left", "nothing-left", VIEW_ACCESS_FORM.nothingLeft],
    [404, "not_found", "other", VIEW_ACCESS_FORM.ended],
    [403, "recent_login_required", "recent-login", VIEW_ACCESS_FORM.saveFailed],
  ])("answers a %s %s on a change", async (status, code, problem, error) => {
    backendFetch.mockRejectedValueOnce(refusal(status, code));
    expect((await saveAction("tok", "a1", change)).data).toEqual({ ok: false, problem, error });
  });

  it("refuses a change it cannot read", async () => {
    const odd = viewAccessBody("save", { addParts: ["secrets"] });
    expect((await saveAction("tok", "a1", odd)).data).toMatchObject({ ok: false });
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it("stops with one call, and says when it did not", async () => {
    backendFetch.mockResolvedValueOnce({ success: true });
    expect((await stopAction("tok", "a1")).data).toEqual({ ok: true, done: "stopped", id: "a1" });
    expect(callOf()?.[0]).toBe("/view-access/a1/stop");
    backendFetch.mockRejectedValueOnce(refusal(500));
    expect((await stopAction("tok", "a1")).data).toMatchObject({
      ok: false,
      error: expect.stringContaining("may still be open"),
    });
    expect((await stopAction("tok", null)).data).toMatchObject({ ok: false });
  });
});

describe("looking and leaving", () => {
  beforeEach(() => vi.resetAllMocks());

  it.each([404, 400])("answers a %s as nothing to look at, whatever the reason", async (status) => {
    backendFetch.mockRejectedValueOnce(refusal(status));
    expect(await readViewed("tok", "a1")).toBeNull();
  });

  it("does not take a failure for an ended access", async () => {
    backendFetch.mockRejectedValueOnce(refusal(500));
    await expect(readViewed("tok", "a1")).rejects.toMatchObject({ init: { status: 400 } });
  });

  it("leaves, and counts one already ended as left", async () => {
    backendFetch.mockResolvedValueOnce({ success: true });
    expect((await leaveAction("tok", "a1")).data).toEqual({ ok: true, done: "left" });
    expect(callOf()?.[0]).toBe("/viewed-access/a1/leave");
    backendFetch.mockRejectedValueOnce(refusal(404));
    expect((await leaveAction("tok", "a1")).data).toMatchObject({ ok: true });
    backendFetch.mockRejectedValueOnce(refusal(500));
    expect((await leaveAction("tok", "a1")).data).toMatchObject({ ok: false });
    expect((await leaveAction("tok", null)).data).toMatchObject({ ok: false });
  });
});
