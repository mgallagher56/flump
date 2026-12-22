import { createPlusCustomerMark } from "./plusCustomerMark";
import { PLUS_CUSTOMER_KEY } from "./storageKeys";

const values = new Map<string, string>();
const store = {
  getItem: (key: string) => values.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void values.set(key, value),
  deleteItemAsync: async (key: string) => void values.delete(key),
};

const locked = async () => {
  throw new Error("locked");
};
const lockedStore = {
  getItem: () => {
    throw new Error("locked");
  },
  setItemAsync: locked,
  deleteItemAsync: locked,
};

/** A stand-in for SHA-256 that gives each text its own bytes, never the text. */
const hash = async (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0) ^ 0xff);

describe("createPlusCustomerMark", () => {
  beforeEach(() => values.clear());

  it("counts for one person only, and never keeps their id", async () => {
    const mark = createPlusCustomerMark(store, 7, hash);
    await expect(mark.isFor("user_1")).resolves.toBe(false);
    await mark.set("user_1");
    await expect(mark.isFor("user_1")).resolves.toBe(true);
    await expect(mark.isFor("user_2")).resolves.toBe(false);
    expect([...values.keys()]).toEqual([PLUS_CUSTOMER_KEY]);
    expect([...values.values()].join()).not.toContain("user_1");
    await mark.clear();
    expect(values.size).toBe(0);
  });

  it("counts for nobody when the store cannot be read, and never throws", async () => {
    const mark = createPlusCustomerMark(lockedStore, 7, hash);
    await expect(mark.isFor("user_1")).resolves.toBe(false);
    await expect(mark.set("user_1")).resolves.toBeUndefined();
    await expect(mark.clear()).resolves.toBeUndefined();
  });
});
