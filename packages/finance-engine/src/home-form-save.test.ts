// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  homeFormToSave,
  isHomeFormState,
  isHomeFormTries,
  saveHomeForm,
} from "./home-form-save.js";
import type { HomeFormTry } from "./home-form-save.js";
import { homeFormFromPair, newHomeForm } from "./home-form.js";
import type { HomeFormState, HomePair, HomePairAccount, HomePairBody } from "./home-form.js";
import type { SaveAnswer, SaveRefusal, SettledSave } from "./settled-save.js";

const NONE: HomePair = { property: null, mortgage: null };
const KEY_USED = new Error("key used");
const TIMED_OUT = new Error("timed out");
const STALE = new Error("stale");
const TOO_LONG = new Error("name too long");

const refusalOf = (error: unknown): SaveRefusal => {
  if (error === KEY_USED) {
    return "keyUsed";
  }
  if (error === TOO_LONG) {
    return "invalid";
  }
  return error === STALE ? "changed" : undefined;
};

/**
 * The pair route as the backend runs it: a key used by another body is refused, the same body
 * replays, and a row is written only at its version. `lose`: the next answer never arrives.
 */
const backend = () => {
  const rows = new Map<string, HomePairAccount>();
  const answers = new Map<string, { sent: string; pair: HomePair }>();
  const state = { lose: false, down: false };
  let clock = 0;
  const write = (type: string, side: HomePairBody["property"]): HomePairAccount | null => {
    if (!side) {
      return null;
    }
    const saved = side.accountId ? rows.get(side.accountId) : undefined;
    if (saved && saved.updatedAt !== side.expectedUpdatedAt) {
      throw STALE;
    }
    clock += 1;
    const id = saved?.id ?? `${type}-${clock}`;
    const row = { ...saved, ...side.fields, id, type, updatedAt: `v${clock}` };
    rows.set(id, row);
    return row;
  };
  const send = async (
    body: HomePairBody,
    key: string | undefined,
  ): Promise<SaveAnswer<HomePair>> => {
    if (state.down) {
      throw TIMED_OUT;
    }
    if ((body.property?.fields.name ?? "").length > 120) {
      throw TOO_LONG;
    }
    const sent = JSON.stringify(body);
    const known = key === undefined ? undefined : answers.get(key);
    if (known && known.sent !== sent) {
      throw KEY_USED;
    }
    let pair = known?.pair;
    if (!pair) {
      const property = write("Property", body.property);
      let mortgage = write("Mortgage", body.mortgage);
      if (property && mortgage) {
        mortgage = { ...mortgage, linkedAccountId: property.id };
        rows.set(mortgage.id, mortgage);
      }
      pair = { property, mortgage };
      if (key !== undefined) {
        answers.set(key, { sent, pair });
      }
    }
    if (state.lose) {
      state.lose = false;
      throw TIMED_OUT;
    }
    return { saved: pair, replayed: known !== undefined };
  };
  return { rows, send, state };
};

/** One opening of the form: each press sends what is typed now, with the tries so far. */
const opening = (server: ReturnType<typeof backend>, pair: HomePair, opened: HomeFormState) => {
  const tries: Array<HomeFormTry> = [];
  return async (current: HomeFormState): Promise<SettledSave> => {
    const body = homeFormToSave({ pair, opened, current, unsettled: tries.length > 0 });
    if (!body) {
      return { status: "saved" };
    }
    const sent = { body, current, tries: [...tries], key: "k1", send: server.send, refusalOf };
    tries.push({ pair, body, state: current });
    return saveHomeForm(sent);
  };
};

/** The rows as saved, each as its type and balance. */
const balances = (server: ReturnType<typeof backend>) =>
  [...server.rows.values()].map((r) => [r.type, r.balance]);

const typed: HomeFormState = { ...newHomeForm(), name: "Home", value: "300000" };
const withMortgage: HomeFormState = { ...typed, hasMortgage: true, owed: "200000" };

describe("saving the home form after a save whose answer was lost", () => {
  it("the same again: replayed, so nothing is added twice", async () => {
    const server = backend();
    const press = opening(server, NONE, newHomeForm());
    server.state.lose = true;
    expect(await press(withMortgage)).toEqual({ status: "failed", error: TIMED_OUT });
    expect(await press(withMortgage)).toEqual({ status: "saved" });
    expect(server.rows.size).toBe(2);
  });

  it("changed since: the change is saved on the rows that landed", async () => {
    const server = backend();
    const press = opening(server, NONE, newHomeForm());
    server.state.lose = true;
    await press(withMortgage);
    expect(await press({ ...withMortgage, value: "310000", owed: "190000" })).toEqual({
      status: "saved",
    });
    expect([...server.rows.values()].map((r) => [r.type, r.balance])).toEqual([
      ["Property", 310_000],
      ["Mortgage", -190_000],
    ]);
  });

  it("a mortgage alone that landed, then a value typed: the home is added to it, once each", async () => {
    const server = backend();
    const press = opening(server, NONE, newHomeForm());
    server.state.lose = true;
    await press({ ...withMortgage, value: "" });
    expect(await press(withMortgage)).toEqual({ status: "saved" });
    const rows = [...server.rows.values()];
    expect(rows.map((r) => r.type)).toEqual(["Mortgage", "Property"]);
    expect(rows.find((r) => r.type === "Mortgage")?.linkedAccountId).toBe(
      rows.find((r) => r.type === "Property")?.id,
    );
  });

  it("nothing had landed: the changed form is saved, once", async () => {
    const server = backend();
    const press = opening(server, NONE, newHomeForm());
    server.state.down = true;
    await press(typed);
    server.state.down = false;
    expect(await press({ ...typed, value: "310000" })).toEqual({ status: "saved" });
    expect([...server.rows.values()].map((r) => r.balance)).toEqual([310_000]);
  });

  it("an edit: rows the save did not send are kept, never added again", async () => {
    const server = backend();
    const {
      saved: { property, mortgage },
    } = await server.send(
      {
        property: { fields: { name: "Home", balance: 300_000 } },
        mortgage: { fields: { name: "Loan", balance: -200_000 } },
      },
      undefined,
    );
    const pair: HomePair = { property, mortgage };
    const opened = homeFormFromPair(pair);
    const press = opening(server, pair, opened);
    server.state.lose = true;
    await press({ ...opened, value: "310000" });
    expect(await press({ ...opened, value: "310000", owed: "150000" })).toEqual({
      status: "saved",
    });
    expect([...server.rows.values()].map((r) => r.balance)).toEqual([310_000, -150_000]);
  });

  it("finds the try that landed when a later one did not arrive", async () => {
    const server = backend();
    const press = opening(server, NONE, newHomeForm());
    server.state.lose = true;
    await press(typed);
    server.state.down = true;
    await press({ ...typed, value: "310000" });
    server.state.down = false;
    expect(await press({ ...typed, value: "320000" })).toEqual({ status: "saved" });
    expect([...server.rows.values()].map((r) => r.balance)).toEqual([320_000]);
  });

  it("the change since is lost too: any later value is saved, once", async () => {
    for (const last of ["320000", "310000", "300000"]) {
      const server = backend();
      const press = opening(server, NONE, newHomeForm());
      server.state.lose = true;
      await press(typed);
      // 310,000 lands as an edit of the first, and nothing of that press is heard.
      const { send } = server;
      server.send = async (body, key) => {
        const pair = await send(body, key);
        if (key === "k1:then") {
          server.send = send;
          throw TIMED_OUT;
        }
        return pair;
      };
      expect(await press({ ...typed, value: "310000" })).toMatchObject({ error: TIMED_OUT });
      expect(balances(server)).toEqual([["Property", 310_000]]);
      expect(await press({ ...typed, value: last })).toEqual({ status: "saved" });
      expect(balances(server)).toEqual([["Property", Number(last)]]);
    }
  });

  it("an edit put back as it was, after it landed unheard, is put back", async () => {
    const server = backend();
    const {
      saved: { property },
    } = await server.send({ property: { fields: { name: "Home", balance: 300_000 } } }, undefined);
    const pair: HomePair = { property, mortgage: null };
    const opened = homeFormFromPair(pair);
    const press = opening(server, pair, opened);
    server.state.lose = true;
    await press({ ...opened, value: "310000" });
    expect(await press(opened)).toEqual({ status: "saved" });
    expect(balances(server)).toEqual([["Property", 300_000]]);
  });

  it("a new mortgage that landed unheard, then switched off: says so, never closes as saved", async () => {
    const server = backend();
    const {
      saved: { property },
    } = await server.send({ property: { fields: { name: "Home", balance: 300_000 } } }, undefined);
    const pair: HomePair = { property, mortgage: null };
    const opened = homeFormFromPair(pair);
    const press = opening(server, pair, opened);
    server.state.lose = true;
    await press({ ...opened, hasMortgage: true, owed: "200000" });
    expect(await press(opened)).toEqual({ status: "savedEarlier" });
  });

  it("a try the contract refused does not stop a later one", async () => {
    const server = backend();
    const press = opening(server, NONE, newHomeForm());
    server.state.lose = true;
    await press(typed);
    await press({ ...typed, name: "x".repeat(121) });
    expect(await press({ ...typed, name: "Cottage" })).toEqual({ status: "saved" });
    expect([...server.rows.values()].map((r) => r.name)).toEqual(["Cottage"]);
  });

  it("no answer while finding what landed: failed, and the next save still finds it", async () => {
    const server = backend();
    const press = opening(server, NONE, newHomeForm());
    server.state.lose = true;
    await press(typed);
    server.state.lose = true;
    expect(await press({ ...typed, value: "310000" })).toEqual({
      status: "failed",
      error: TIMED_OUT,
    });
    expect(await press({ ...typed, value: "310000" })).toEqual({ status: "saved" });
    expect(balances(server)).toEqual([["Property", 310_000]]);
  });

  it("changed elsewhere since it landed: says one saved earlier, and overwrites nothing", async () => {
    const server = backend();
    const press = opening(server, NONE, newHomeForm());
    server.state.lose = true;
    await press(typed);
    const [row] = server.rows.values();
    if (!row) {
      throw new Error("the first save landed");
    }
    server.rows.set(row.id, { ...row, balance: 1, updatedAt: "elsewhere" });
    expect(await press({ ...typed, value: "310000" })).toEqual({ status: "savedEarlier" });
    expect(balances(server)).toEqual([["Property", 1]]);
  });

  it("opened again and typed differently: says one saved earlier, and adds nothing", async () => {
    const server = backend();
    server.state.lose = true;
    await opening(server, NONE, newHomeForm())(typed);
    const reopened = opening(server, NONE, newHomeForm());
    expect(await reopened({ ...typed, name: "Flat" })).toEqual({ status: "savedEarlier" });
    expect(server.rows.size).toBe(1);
  });

  it("opened again and typed the same: says one saved earlier, as its rows may have moved on", async () => {
    const server = backend();
    server.state.lose = true;
    await opening(server, NONE, newHomeForm())(typed);
    // Deleted from the list since: saying saved would leave nothing.
    server.rows.clear();
    expect(await opening(server, NONE, newHomeForm())(typed)).toEqual({ status: "savedEarlier" });
  });

  it("a figure that landed and is empty now: never says saved while it is still stored", async () => {
    for (const emptied of [{ value: "" }, { owed: "" }, { value: "0", name: "" }]) {
      const server = backend();
      const press = opening(server, NONE, newHomeForm());
      server.state.lose = true;
      await press(withMortgage);
      expect(await press({ ...withMortgage, ...emptied })).toEqual({ status: "savedEarlier" });
    }
    const server = backend();
    const press = opening(server, NONE, newHomeForm());
    const joint: HomeFormState = { ...typed, ownership: "joint", sharePercent: 60 };
    server.state.lose = true;
    await press(joint);
    expect(await press({ ...joint, sharePercent: null })).toEqual({ status: "savedEarlier" });
  });

  it("never takes away a mortgage that landed because the switch is off now", async () => {
    const server = backend();
    const press = opening(server, NONE, newHomeForm());
    server.state.lose = true;
    await press(withMortgage);
    expect(await press(typed)).toEqual({ status: "savedEarlier" });
    expect(server.rows.size).toBe(2);
  });
});

describe("what the web form posts", () => {
  it("reads whole forms and tries, and nothing else", () => {
    expect(isHomeFormState(typed)).toBe(true);
    expect(isHomeFormState({ ...typed, sharePercent: null })).toBe(true);
    expect(isHomeFormState({ ...typed, name: 5 })).toBe(false);
    expect(isHomeFormState(null)).toBe(false);
    expect(isHomeFormTries([{ pair: NONE, body: {}, state: typed }])).toBe(true);
    expect(isHomeFormTries([{ pair: NONE, body: {}, state: {} }])).toBe(false);
    expect(isHomeFormTries({})).toBe(false);
  });
});
