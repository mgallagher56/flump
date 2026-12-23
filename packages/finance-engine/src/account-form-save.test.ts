// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { isAccountFormState, isAccountFormTries, saveNewAccount } from "./account-form-save.js";
import type { AccountBody, AddedAccount } from "./account-form-save.js";
import { newAccountForm } from "./account-form.js";
import type { AccountFormState } from "./account-form.js";
import { rememberedAddKey } from "./settled-save.js";
import type { SaveAnswer, SaveRefusal, SettledSave } from "./settled-save.js";

const KEY_USED = new Error("key used");
const TIMED_OUT = new Error("timed out");
const STALE = new Error("stale");

const refusalOf = (error: unknown): SaveRefusal => {
  if (error === KEY_USED) {
    return "keyUsed";
  }
  return error === STALE ? "changed" : undefined;
};

/** The two account routes as the backend runs them. `lose`: the next answer never arrives. */
const backend = () => {
  const rows = new Map<string, AccountBody & AddedAccount>();
  const answers = new Map<string, { sent: string; saved: AddedAccount }>();
  const state = { lose: false };
  let clock = 0;
  const answered = <T>(answer: T): T => {
    if (state.lose) {
      state.lose = false;
      throw TIMED_OUT;
    }
    return answer;
  };
  const send = async (
    body: AccountBody,
    key: string | undefined,
  ): Promise<SaveAnswer<AddedAccount>> => {
    const sent = JSON.stringify(body);
    const known = answers.get(key ?? "");
    if (known && known.sent !== sent) {
      throw KEY_USED;
    }
    if (known) {
      return answered({ saved: known.saved, replayed: true });
    }
    clock += 1;
    const saved = { ...body, id: `a${clock}`, updatedAt: `v${clock}` };
    rows.set(saved.id, saved);
    answers.set(key ?? "", { sent, saved });
    return answered({ saved, replayed: false });
  };
  const update = async (account: AddedAccount, body: AccountBody): Promise<void> => {
    const row = rows.get(account.id);
    if (!row || row.updatedAt !== account.updatedAt) {
      throw STALE;
    }
    clock += 1;
    rows.set(row.id, { ...row, ...body, updatedAt: `v${clock}` });
    answered(undefined);
  };
  return { rows, state, send, update };
};

/** One opening of the form: each press sends what is typed now, with the tries so far. */
const opening = (server: ReturnType<typeof backend>) => {
  const tries: Array<AccountFormState> = [];
  return async (current: AccountFormState): Promise<SettledSave> => {
    const { send, update } = server;
    const input = { current, tries: [...tries], key: "k1", send, update, refusalOf };
    tries.push(current);
    return saveNewAccount(input);
  };
};

const typed: AccountFormState = {
  ...newAccountForm({ initialType: "Saving" }),
  name: "Rainy day",
  balance: "500",
};
const saved = (server: ReturnType<typeof backend>) =>
  [...server.rows.values()].map((row) => [row.name, row.type, row.balance]);

describe("adding an account after a save whose answer was lost", () => {
  it("the same save again is one account", async () => {
    const server = backend();
    const press = opening(server);
    server.state.lose = true;
    expect(await press(typed)).toEqual({ status: "failed", error: TIMED_OUT });
    expect(await press(typed)).toEqual({ status: "saved" });
    expect(saved(server)).toEqual([["Rainy day", "Saving", 500]]);
  });

  it("a changed save is a change to the account that landed", async () => {
    const server = backend();
    const press = opening(server);
    server.state.lose = true;
    await press(typed);
    expect(await press({ ...typed, name: "Holiday", balance: "750" })).toEqual({ status: "saved" });
    expect(saved(server)).toEqual([["Holiday", "Saving", 750]]);
  });

  it("nothing landed: the changed save is the first", async () => {
    const server = backend();
    const { send } = server;
    server.send = async () => {
      throw TIMED_OUT;
    };
    const press = opening(server);
    await press(typed);
    server.send = send;
    expect(await press({ ...typed, balance: "750" })).toEqual({ status: "saved" });
    expect(saved(server)).toEqual([["Rainy day", "Saving", 750]]);
  });

  it("says an earlier save landed when the change on top of it was lost too", async () => {
    for (const last of [typed, { ...typed, balance: "900" }]) {
      const server = backend();
      const press = opening(server);
      server.state.lose = true;
      await press(typed);
      const { update } = server;
      server.update = async (...sent) => {
        server.state.lose = true;
        await update(...sent);
      };
      expect(await press({ ...typed, balance: "750" })).toMatchObject({ status: "failed" });
      server.update = update;
      expect(await press(last)).toEqual({ status: "savedEarlier" });
      expect(saved(server)).toEqual([["Rainy day", "Saving", 750]]);
    }
  });

  it("put back as it landed, with a change since that never arrived, is saved", async () => {
    const server = backend();
    const press = opening(server);
    server.state.lose = true;
    await press(typed);
    const { update } = server;
    server.update = async () => {
      throw TIMED_OUT;
    };
    await press({ ...typed, balance: "750" });
    server.update = update;
    expect(await press(typed)).toEqual({ status: "saved" });
    expect(saved(server)).toEqual([["Rainy day", "Saving", 500]]);
  });

  it("an emptied balance or share cannot be taken back, so it says so", async () => {
    const joint = { ...typed, ownership: "joint" as const, sharePercent: 60 };
    for (const emptied of [
      { ...joint, balance: "" },
      { ...joint, sharePercent: null },
    ]) {
      const server = backend();
      const press = opening(server);
      server.state.lose = true;
      await press(joint);
      expect(await press(emptied)).toEqual({ status: "savedEarlier" });
      expect(server.rows.size).toBe(1);
    }
  });

  it("another opening's save landed with the key: never a second account", async () => {
    const server = backend();
    server.state.lose = true;
    await opening(server)(typed);
    expect(await opening(server)(typed)).toEqual({ status: "savedEarlier" });
    expect(await opening(server)({ ...typed, name: "Other" })).toEqual({ status: "savedEarlier" });
    expect(server.rows.size).toBe(1);
  });
});

describe("the key for an add", () => {
  it("stays until a save with it is told, whichever opening asks", () => {
    const keys = rememberedAddKey();
    const fresh = ["k1", "k2"];
    const newKey = () => fresh.shift() ?? "";
    expect(keys.current(newKey)).toBe("k1");
    expect(keys.current(newKey)).toBe("k1");
    keys.used("another");
    expect(keys.current(newKey)).toBe("k1");
    keys.used("k1");
    expect(keys.current(newKey)).toBe("k2");
  });
});

describe("a posted account form", () => {
  it("is whole, or not one", () => {
    expect(isAccountFormState(typed)).toBe(true);
    expect(isAccountFormState({ ...typed, sharePercent: null, isCurrent: true })).toBe(true);
    expect(isAccountFormState({ ...typed, balance: null })).toBe(false);
    expect(isAccountFormState({ name: "Rainy day" })).toBe(false);
    expect(isAccountFormState(null)).toBe(false);
    expect(isAccountFormTries([typed])).toBe(true);
    expect(isAccountFormTries([typed, {}])).toBe(false);
    expect(isAccountFormTries(typed)).toBe(false);
  });
});
