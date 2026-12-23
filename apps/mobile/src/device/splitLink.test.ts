import { createSplitLinkStore } from "./splitLink";
import { SPLIT_LINK_KEY } from "./storageKeys";

const TOKEN = "a".repeat(43);
const OTHER = "b".repeat(43);
const SAM = "00000000-0000-4000-8000-000000000001";
const DAY = 24 * 60 * 60 * 1000;
const OPTIONS = { keychainAccessible: 7 };

function phone(saved?: string) {
  const values = new Map(saved === undefined ? [] : [[SPLIT_LINK_KEY, saved]]);
  let clock = 1000 * DAY;
  const store = {
    getItem: jest.fn((key: string) => values.get(key) ?? null),
    setItemAsync: jest.fn(
      async (key: string, value: string): Promise<void> => void values.set(key, value),
    ),
    deleteItemAsync: jest.fn(async (key: string) => void values.delete(key)),
  };
  return {
    values,
    store,
    now: () => clock,
    pass: (ms: number) => {
      clock += ms;
    },
    open: () => createSplitLinkStore({ store, accessible: 7 }, () => clock),
  };
}

/** Lets the writes that nobody waits for finish. */
const settle = () =>
  new Promise<void>((resolve) => {
    setImmediate(resolve);
  });

describe("the Group expenses link on this phone", () => {
  it("holds nothing until a link is opened, and stores nothing", async () => {
    const p = phone();
    expect(p.open().getState()).toEqual({ link: null, gone: false });
    await settle();
    expect(p.store.setItemAsync).not.toHaveBeenCalled();
    expect(p.store.deleteItemAsync).not.toHaveBeenCalled();
  });

  it("keeps an opened link and the chosen name for the next launch, on this phone only", async () => {
    const p = phone();
    const first = p.open();
    const heard = jest.fn();
    const stop = first.subscribe(heard);
    first.open(TOKEN);
    first.choose(SAM);
    expect(heard).toHaveBeenCalledTimes(2);
    stop();
    await settle();
    expect(p.values.get(SPLIT_LINK_KEY)).toBe(
      JSON.stringify({ token: TOKEN, me: SAM, openedAt: p.now() }),
    );
    expect(p.store.setItemAsync).toHaveBeenLastCalledWith(
      SPLIT_LINK_KEY,
      expect.any(String),
      OPTIONS,
    );
    expect(p.open().getState()).toEqual({
      link: { token: TOKEN, me: SAM, openedAt: p.now() },
      gone: false,
    });
    first.choose(null);
    expect(heard).toHaveBeenCalledTimes(2);
    expect(first.getState().link?.me).toBeNull();
  });

  it("keeps the name when the same link is opened again, and not for another", () => {
    const p = phone();
    const store = p.open();
    store.open(TOKEN);
    store.choose(SAM);
    p.pass(DAY);
    store.open(TOKEN);
    expect(store.getState().link).toEqual({ token: TOKEN, me: SAM, openedAt: p.now() });
    store.open(OTHER);
    expect(store.getState().link).toEqual({ token: OTHER, me: null, openedAt: p.now() });
  });

  it("an address that cannot be a link takes the place of the one held", async () => {
    const p = phone();
    const store = p.open();
    store.open(TOKEN);
    store.open(null);
    expect(store.getState()).toEqual({ link: null, gone: true });
    store.choose(SAM);
    expect(store.getState().link).toBeNull();
    await settle();
    expect(p.values.size).toBe(0);
  });

  it("is forgotten once the server says it does not work, unless another was opened since", async () => {
    const p = phone();
    const store = p.open();
    store.open(TOKEN);
    const first = store.getState().link;
    if (!first) {
      throw new Error("no link");
    }
    store.open(OTHER);
    store.stopped(first);
    expect(store.getState().link?.token).toBe(OTHER);
    p.pass(1);
    store.open(TOKEN);
    store.stopped(first);
    expect(store.getState().link?.token).toBe(TOKEN);
    const latest = store.getState().link;
    if (latest) {
      store.stopped(latest);
    }
    expect(store.getState()).toEqual({ link: null, gone: true });
    await settle();
    expect(p.values.size).toBe(0);
  });

  it("is swept once it is more than a week old, or from a clock turned back", async () => {
    const p = phone();
    const store = p.open();
    store.open(TOKEN);
    p.pass(7 * DAY);
    await store.sweep();
    expect(store.getState().link?.token).toBe(TOKEN);
    p.pass(1);
    // The next launch.
    const later = p.open();
    await later.sweep();
    expect(later.getState()).toEqual({ link: null, gone: true });
    expect(p.values.size).toBe(0);

    later.open(TOKEN);
    p.pass(-DAY);
    await later.sweep();
    expect(later.getState().link).toBeNull();
  });

  it("is let go of once joined, unless another was opened since", async () => {
    const p = phone();
    const store = p.open();
    store.open(TOKEN);
    const first = store.getState().link;
    store.open(OTHER);
    if (first) {
      store.joined(first);
    }
    const latest = store.getState().link;
    expect(latest?.token).toBe(OTHER);
    if (latest) {
      store.joined(latest);
    }
    expect(store.getState()).toEqual({ link: null, gone: false });
    await settle();
    expect(p.values.size).toBe(0);
  });

  it("clearing one kept from before leaves the link that opened the app just now", async () => {
    const p = phone();
    p.open().open(TOKEN);
    await settle();
    const launched = p.open();
    expect(launched.getState().link?.token).toBe(TOKEN);
    await expect(launched.clearSaved()).resolves.toBe(true);
    expect(launched.getState()).toEqual({ link: null, gone: false });
    expect(p.values.size).toBe(0);
    launched.open(OTHER);
    await expect(launched.clearSaved()).resolves.toBe(true);
    expect(launched.getState().link?.token).toBe(OTHER);
    // Not saved, it has not taken the old one's place on the phone.
    p.store.setItemAsync.mockRejectedValueOnce(new Error("busy"));
    launched.open(TOKEN);
    await expect(launched.clearSaved()).resolves.toBe(false);
  });

  it("one that cannot be deleted is written over, so the next launch finds no link", async () => {
    const p = phone();
    const store = p.open();
    store.open(TOKEN);
    p.store.deleteItemAsync.mockRejectedValue(new Error("busy"));
    await store.clear();
    expect(p.open().getState().link).toBeNull();
    p.store.setItemAsync.mockRejectedValue(new Error("busy"));
    await expect(p.open().clearSaved()).resolves.toBe(false);
  });

  it("clear forgets it without saying a link failed, and lands after a slow save", async () => {
    const p = phone();
    const written = Promise.withResolvers<void>();
    p.store.setItemAsync.mockImplementationOnce(async (key: string, value: string) => {
      await written.promise;
      p.values.set(key, value);
    });
    const store = p.open();
    store.open(TOKEN);
    const cleared = store.clear();
    expect(store.getState()).toEqual({ link: null, gone: false });
    await settle();
    written.resolve();
    await cleared;
    expect(p.values.size).toBe(0);
    expect(p.store.deleteItemAsync).toHaveBeenCalledWith(SPLIT_LINK_KEY, OPTIONS);
  });

  it.each([
    "not json",
    "null",
    JSON.stringify({ token: "short", me: null, openedAt: 1 }),
    JSON.stringify({ token: TOKEN, me: null }),
  ])("a stored value it cannot use counts as none: %s", (saved) => {
    expect(phone(saved).open().getState().link).toBeNull();
  });

  it("a phone that cannot read or write now still holds the link while the app is open", async () => {
    const p = phone();
    p.store.getItem.mockImplementation(() => {
      throw new Error("locked");
    });
    p.store.setItemAsync.mockRejectedValue(new Error("busy"));
    p.store.deleteItemAsync.mockRejectedValue(new Error("busy"));
    const store = p.open();
    expect(store.getState().link).toBeNull();
    store.open(TOKEN);
    expect(store.getState().link?.token).toBe(TOKEN);
    await expect(store.clear()).resolves.toBeUndefined();
    const nowhere = createSplitLinkStore(null);
    nowhere.open(TOKEN);
    expect(nowhere.getState().link?.token).toBe(TOKEN);
    await nowhere.clear();
    expect(nowhere.getState().link).toBeNull();
  });
});
