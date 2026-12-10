import { createSectionOpenStore, memorySectionOpenStore, parseSectionOpen } from "./sectionOpen";
import { SECTION_OPEN_KEY } from "./storageKeys";
import type { SyncSecureStoreLike } from "./themePreference";

const ACCESSIBLE = 7; // Stands in for expo-secure-store's WHEN_UNLOCKED_THIS_DEVICE_ONLY.
const OPTIONS = { keychainAccessible: ACCESSIBLE };

/** expo-secure-store in memory. */
function memoryStore(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  const store: SyncSecureStoreLike = {
    getItem: jest.fn((key: string) => items.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      items.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      items.delete(key);
    }),
  };
  return { store, items };
}

describe("the remembered open sections", () => {
  it("drops anything stored that is not a map of booleans", () => {
    expect(parseSectionOpen(null).size).toBe(0);
    expect(parseSectionOpen("not json").size).toBe(0);
    expect(parseSectionOpen("[true]").size).toBe(0);
    expect(parseSectionOpen("null").size).toBe(0);
    expect([...parseSectionOpen('{"a":"yes","b":true,"c":false}')]).toEqual([
      ["b", true],
      ["c", false],
    ]);
  });

  it("reads a section's state at once from the key, and nothing for a section not kept", () => {
    const { store } = memoryStore({ [SECTION_OPEN_KEY]: '{"budget.money-lasts":true}' });
    const sections = createSectionOpenStore(store, ACCESSIBLE);
    expect(sections.read("budget.money-lasts")).toBe(true);
    expect(sections.read("account.balance-history")).toBeUndefined();
    expect(store.getItem).toHaveBeenCalledWith(SECTION_OPEN_KEY, OPTIONS);
    // Read once, then kept: a second section asks the store nothing more.
    expect(store.getItem).toHaveBeenCalledTimes(1);
  });

  it("keeps only changes from the default, and removes the key once none is left", async () => {
    const { store, items } = memoryStore();
    const sections = createSectionOpenStore(store, ACCESSIBLE);
    await sections.write("a", true, false);
    expect(items.get(SECTION_OPEN_KEY)).toBe('{"a":true}');
    await sections.write("b", false, true);
    expect(items.get(SECTION_OPEN_KEY)).toBe('{"a":true,"b":false}');
    expect(sections.read("b")).toBe(false);
    await sections.write("a", false, false);
    expect(items.get(SECTION_OPEN_KEY)).toBe('{"b":false}');
    await sections.write("b", true, true);
    expect(items.has(SECTION_OPEN_KEY)).toBe(false);
    expect(store.deleteItemAsync).toHaveBeenCalledWith(SECTION_OPEN_KEY, OPTIONS);
    expect(store.setItemAsync).toHaveBeenLastCalledWith(SECTION_OPEN_KEY, '{"b":false}', OPTIONS);
  });

  it("stores two quick presses in the order they were made", async () => {
    const { store, items } = memoryStore();
    const sections = createSectionOpenStore(store, ACCESSIBLE);
    void sections.write("a", true, false);
    await sections.write("a", false, false);
    expect(items.has(SECTION_OPEN_KEY)).toBe(false);
  });

  it("a store that cannot be read starts every section at its default and never throws", () => {
    const { store } = memoryStore();
    jest.mocked(store.getItem).mockImplementation(() => {
      throw new Error("locked");
    });
    expect(createSectionOpenStore(store, ACCESSIBLE).read("a")).toBeUndefined();
  });

  it("a write that fails is not thrown: the state still holds for this run", async () => {
    const { store } = memoryStore();
    jest.mocked(store.setItemAsync).mockRejectedValue(new Error("full"));
    const sections = createSectionOpenStore(store, ACCESSIBLE);
    await expect(sections.write("a", true, false)).resolves.toBeUndefined();
    expect(sections.read("a")).toBe(true);
  });

  it("the memory store remembers the same way", async () => {
    const sections = memorySectionOpenStore({ a: true });
    expect(sections.read("a")).toBe(true);
    await sections.write("a", false, false);
    expect(sections.read("a")).toBeUndefined();
    await sections.write("b", true, false);
    expect(sections.read("b")).toBe(true);
  });
});
