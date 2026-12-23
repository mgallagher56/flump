// @vitest-environment node
import {
  CreateAccountResponse,
  CreateMortgageWithPropertyResponse,
  DeleteHomePairResponse,
} from "@flump/api-contract";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { isHomeIntent, parseHomeRequest, sendHomeIntent } from "./home-pair.server";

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

describe("isHomeIntent", () => {
  it.each([
    ["saveHome", true],
    ["deleteHome", true],
    ["save", false],
    ["", false],
    [undefined, false],
  ])("%s: %s", (intent, expected) => {
    expect(isHomeIntent(intent)).toBe(expected);
  });
});

describe("parseHomeRequest", () => {
  it.each(["null", "5", '"create"', "{}", "[]"])(
    "refuses JSON that names no request: %s",
    (raw) => {
      expect(parseHomeRequest(raw)).toBeNull();
    },
  );

  it.each(['{"kind":"create","body":"x"}', '{"kind":"create","body":null}'])(
    "refuses a body that is not an object: %s",
    (raw) => {
      expect(parseHomeRequest(raw)).toBeNull();
    },
  );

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
    ).rejects.toThrow("The home form sent nothing to save.");
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it.each([
    ["create", "/accounts", CreateAccountResponse],
    ["createWithProperty", "/accounts/mortgage-with-property", CreateMortgageWithPropertyResponse],
  ])("sends a %s as the person, once per opening of the form", async (kind, route, schema) => {
    const body = { name: "Home" };
    const result = await sendHomeIntent({
      intent: "saveHome",
      token: "t",
      formData: form({ requestId: "r2", payload: JSON.stringify({ kind, body }) }),
    });
    expect(result).toBeNull();
    expect(backendFetch).toHaveBeenCalledExactlyOnceWith(route, {
      accessToken: "t",
      method: "POST",
      schema,
      body,
      idempotencyKey: "r2:home",
    });
  });

  it.each([
    ["missing", {}],
    ["empty", { requestId: "" }],
  ])("makes up no shared key when the form's id is %s", async (_case, id) => {
    await sendHomeIntent({
      intent: "saveHome",
      token: "t",
      formData: form({ ...id, payload: '{"kind":"create","body":{}}' }),
    });
    // A key every form shared would replay one person's save for the next.
    expect(backendFetch).toHaveBeenCalledTimes(1);
    expect(backendFetch.mock.calls[0]?.[1].idempotencyKey).toBeUndefined();
  });

  it("names no mortgages when a home owned outright is deleted", async () => {
    const result = await sendHomeIntent({
      intent: "deleteHome",
      token: "t",
      formData: form({ propertyId: "p1", mortgageIds: "" }),
    });
    expect(backendFetch).toHaveBeenCalledExactlyOnceWith(
      "/accounts/home-pair/delete",
      expect.objectContaining({ accessToken: "t", schema: DeleteHomePairResponse }),
    );
    // toEqual passes over an undefined field, which the JSON leaves out; an empty list fails.
    expect(backendFetch.mock.calls[0]?.[1].body).toEqual({ propertyId: "p1" });
    expect(result).toEqual({ deleted: ["p1"] });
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
