// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { parseHomeRequest, sendHomeIntent } from "./home-pair.server";

const backendFetch = vi.hoisted(() => vi.fn());
vi.mock("~/services/backend-client.server", () => ({ backendFetch }));

const form = (values: Record<string, string>): FormData => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    data.set(key, value);
  }
  return data;
};

beforeEach(() => {
  backendFetch.mockReset();
  backendFetch.mockResolvedValue({});
});

describe("parseHomeRequest", () => {
  it("reads the engine's request and refuses anything else", () => {
    expect(parseHomeRequest('{"kind":"none"}')).toEqual({ kind: "none" });
    expect(parseHomeRequest('{"kind":"savePair","body":{}}')).toEqual({
      kind: "savePair",
      body: {},
    });
    expect(parseHomeRequest('{"kind":"drop","body":{}}')).toBeNull();
    expect(parseHomeRequest('{"kind":"create"}')).toBeNull();
    expect(parseHomeRequest("not json")).toBeNull();
    expect(parseHomeRequest(null)).toBeNull();
  });
});

describe("sendHomeIntent", () => {
  it("sends a saved pair to the one pair route, keyed from the opening", async () => {
    const body = { property: { accountId: "p1", fields: { balance: 1 } } };
    await sendHomeIntent({
      intent: "saveHome",
      token: "t",
      formData: form({ requestId: "r1", payload: JSON.stringify({ kind: "savePair", body }) }),
    });
    expect(backendFetch).toHaveBeenCalledTimes(1);
    expect(backendFetch).toHaveBeenCalledWith(
      "/accounts/home-pair",
      expect.objectContaining({ method: "POST", body, idempotencyKey: "r1:home" }),
    );
  });

  it("sends a new pair to mortgage-with-property and a lone row to accounts", async () => {
    const pair = { mortgage: { name: "M" }, property: { balance: 2 } };
    await sendHomeIntent({
      intent: "saveHome",
      token: "t",
      formData: form({ payload: JSON.stringify({ kind: "createWithProperty", body: pair }) }),
    });
    expect(backendFetch.mock.calls.at(-1)?.[0]).toBe("/accounts/mortgage-with-property");
    await sendHomeIntent({
      intent: "saveHome",
      token: "t",
      formData: form({ payload: JSON.stringify({ kind: "create", body: { name: "H" } }) }),
    });
    expect(backendFetch.mock.calls.at(-1)?.[0]).toBe("/accounts");
  });

  it("sends nothing for an unchanged form, and refuses a missing payload", async () => {
    await sendHomeIntent({
      intent: "saveHome",
      token: "t",
      formData: form({ payload: '{"kind":"none"}' }),
    });
    expect(backendFetch).not.toHaveBeenCalled();
    await expect(
      sendHomeIntent({ intent: "saveHome", token: "t", formData: form({}) }),
    ).rejects.toThrow();
  });

  it("deletes the rows named, every mortgage on the property with it, and says which", async () => {
    const result = await sendHomeIntent({
      intent: "deleteHome",
      token: "t",
      formData: form({ propertyId: "p1", mortgageIds: "m1,m2" }),
    });
    expect(backendFetch).toHaveBeenCalledWith(
      "/accounts/home-pair/delete",
      expect.objectContaining({
        method: "POST",
        body: { propertyId: "p1", mortgageIds: ["m1", "m2"] },
      }),
    );
    expect(result).toEqual({ deleted: ["p1", "m1", "m2"] });
    const mortgageOnly = await sendHomeIntent({
      intent: "deleteHome",
      token: "t",
      formData: form({ propertyId: "", mortgageIds: "m1" }),
    });
    expect(backendFetch.mock.calls.at(-1)?.[1]).toMatchObject({
      body: { propertyId: undefined, mortgageIds: ["m1"] },
    });
    expect(mortgageOnly).toEqual({ deleted: ["m1"] });
  });
});
