import { createSignInDevicePass } from "./signInDevicePass";
import { SIGN_IN_DEVICE_KEY } from "./storageKeys";

const options = { keychainAccessible: 7 };

const fail = () => {
  throw new Error("locked");
};

const DAY = 24 * 60 * 60_000;

const memoryStore = () => {
  const saved = new Map<string, string>();
  return {
    saved,
    getItem: jest.fn((key: string) => saved.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => void saved.set(key, value)),
    deleteItemAsync: jest.fn(async (key: string) => void saved.delete(key)),
  };
};

it("keeps the pass under its key, on this phone only, and clears it", async () => {
  const store = memoryStore();
  const pass = createSignInDevicePass(store, 7, () => 1000);
  expect(pass.read()).toBeNull();
  await pass.save("sealed");
  expect(pass.read()).toBe("sealed");
  expect(store.setItemAsync).toHaveBeenCalledWith(SIGN_IN_DEVICE_KEY, "1000:sealed", options);
  await pass.clear();
  expect(pass.read()).toBeNull();
});

it("removes the pass when the app starts 180 days after it was saved, not before", async () => {
  const store = memoryStore();
  await createSignInDevicePass(store, 7, () => 0).save("sealed");
  expect(createSignInDevicePass(store, 7, () => 180 * DAY - 1).read()).toBe("sealed");
  createSignInDevicePass(store, 7, () => 180 * DAY);
  expect(store.saved.size).toBe(0);
});

it("a store that fails never stops a sign-in", async () => {
  const pass = createSignInDevicePass(
    { getItem: fail, setItemAsync: async () => fail(), deleteItemAsync: async () => fail() },
    7,
  );
  expect(pass.read()).toBeNull();
  await expect(pass.save("sealed")).resolves.toBeUndefined();
  await expect(pass.clear()).resolves.toBeUndefined();
});
