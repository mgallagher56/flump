// @vitest-environment node
import { DeleteHomePairResponse, SaveHomePairResponse } from "@flump/api-contract";
import { ACCOUNT_FORM, SAVE_FAILED } from "@flump/copy/accountForms";
import { newHomeForm } from "@flump/finance-engine";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BackendError } from "./backend-error";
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

const keyUsed = () => {
  const error = new BackendError("client", "/accounts/home-pair", 422);
  error.code = "idempotency_key_reused";
  return error;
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

  it.each(['{"kind":"savePair","body":"x"}', '{"kind":"savePair","body":null}'])(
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
    expect(parseHomeRequest('{"kind":"savePair"}')).toBeNull();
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

  const state = { ...newHomeForm(), name: "Flat", value: "240000" };
  const body = { property: { fields: { name: "Flat", balance: 230_000 } } };
  const saved = { id: "p1", name: "Flat", type: "Property", updatedAt: "2026-12-23T10:00:00.000Z" };
  const save = (tries: Array<unknown>) =>
    sendHomeIntent({
      intent: "saveHome",
      token: "t",
      formData: form({
        requestId: "r1",
        payload: JSON.stringify({
          kind: "savePair",
          body: { property: { fields: { name: "Flat", balance: 240_000 } } },
        }),
        current: JSON.stringify(state),
        tries: JSON.stringify(tries),
      }),
    });
  const earlier = {
    pair: { property: null, mortgage: null },
    body,
    state: { ...state, value: "230000" },
  };

  it("saves the change on what an earlier try had saved", async () => {
    backendFetch
      .mockRejectedValueOnce(keyUsed())
      .mockResolvedValueOnce({ property: saved, mortgage: null })
      .mockResolvedValueOnce({ property: saved, mortgage: null });
    expect(await save([earlier])).toBeNull();
    expect(backendFetch.mock.calls.map((call: Array<unknown>) => call[1])).toMatchObject([
      { idempotencyKey: "r1:home", body: { property: { fields: { balance: 240_000 } } } },
      { idempotencyKey: "r1:home", body },
      {
        idempotencyKey: "r1:home:then",
        body: {
          property: {
            accountId: "p1",
            expectedUpdatedAt: saved.updatedAt,
            fields: { balance: 240_000 },
          },
        },
      },
    ]);
  });

  it("answers a failed change as any failed save", async () => {
    backendFetch
      .mockRejectedValueOnce(keyUsed())
      .mockResolvedValueOnce({ property: saved, mortgage: null })
      .mockRejectedValueOnce(new BackendError("unavailable", "/accounts/home-pair"));
    expect(await save([earlier])).toEqual({
      status: 503,
      notSaved: { success: false, error: SAVE_FAILED.unavailable },
    });
  });

  it("says when a save was refused outright, so the form knows that it wrote nothing", async () => {
    backendFetch.mockRejectedValueOnce(new BackendError("client", "/accounts/home-pair", 400));
    expect(await save([])).toEqual({
      status: 400,
      notSaved: { success: false, error: SAVE_FAILED.client, refused: true },
    });
  });

  it("says one saved earlier when the answer is one given before this form opened", async () => {
    backendFetch.mockImplementationOnce(async (_path: string, sent: { onReplayed: () => void }) => {
      sent.onReplayed();
      return { property: saved, mortgage: null };
    });
    expect(await save([])).toMatchObject({ status: 200, notSaved: { savedEarlier: true } });
  });

  it("says one saved earlier when the key was used before this form opened", async () => {
    backendFetch.mockRejectedValueOnce(keyUsed());
    expect(await save([])).toEqual({
      status: 200,
      notSaved: { success: false, error: ACCOUNT_FORM.savedEarlier, savedEarlier: true },
    });
    expect(backendFetch).toHaveBeenCalledTimes(1);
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

  it("sends a save as the person, once per key", async () => {
    const body = { property: { fields: { name: "Home" } } };
    const result = await sendHomeIntent({
      intent: "saveHome",
      token: "t",
      formData: form({ requestId: "r2", payload: JSON.stringify({ kind: "savePair", body }) }),
    });
    expect(result).toBeNull();
    expect(backendFetch).toHaveBeenCalledExactlyOnceWith("/accounts/home-pair", {
      accessToken: "t",
      method: "POST",
      schema: SaveHomePairResponse,
      body,
      idempotencyKey: "r2:home",
      onReplayed: expect.any(Function),
    });
  });

  it.each([
    ["missing", {}],
    ["empty", { requestId: "" }],
  ])("makes up no shared key when the form's id is %s", async (_case, id) => {
    await sendHomeIntent({
      intent: "saveHome",
      token: "t",
      formData: form({ ...id, payload: '{"kind":"savePair","body":{}}' }),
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
