import { APP_PIN, LOCKED } from "@flump/copy/appLock";
import { APP_PIN_KEY } from "../device/storageKeys";
import { memorySecureStore, nodeCrypto, TEST_PIN } from "../testing/fakeAppLock";
import { createAppPin, isEasyPin, MAX_TRIES, PIN_LENGTH } from "./appPin";

const ACCESSIBLE = 7;
const WRONG = "111222";

function harness() {
  const store = memorySecureStore();
  return { store, pin: createAppPin({ store, accessible: ACCESSIBLE, crypto: nodeCrypto }) };
}

const stored = (h: ReturnType<typeof harness>) => h.store.values.get(APP_PIN_KEY) ?? "";

describe("keeping the PIN", () => {
  it("never writes the digits down, and salts each record afresh", async () => {
    const h = harness();
    expect(await h.pin.save(TEST_PIN)).toBe(true);
    const first = stored(h);
    expect(first).not.toContain(TEST_PIN);
    await h.pin.save(TEST_PIN);
    expect(JSON.parse(stored(h)).hash).not.toBe(JSON.parse(first).hash);
    expect(h.store.setItemAsync).toHaveBeenCalledWith(APP_PIN_KEY, expect.any(String), {
      keychainAccessible: ACCESSIBLE,
    });
  });

  it("starts with biometrics off and every try left, whatever was there", async () => {
    const h = harness();
    expect(await h.pin.read()).toBeNull();
    await h.pin.save(TEST_PIN);
    await h.pin.setBiometrics(true);
    await h.pin.check(WRONG);
    await h.pin.save("804462");
    expect(await h.pin.read()).toEqual({ triesLeft: MAX_TRIES, biometrics: false });
  });

  it.each(["", "not json", "null", "3", "{}", '{"salt":"a","hash":"b"}'])(
    "reads %j as no PIN, which opens nothing",
    async (text) => {
      const h = harness();
      h.store.values.set(APP_PIN_KEY, text);
      expect(await h.pin.read()).toBeNull();
      expect(await h.pin.check(TEST_PIN)).toEqual({ result: "unavailable" });
      expect(await h.pin.change(TEST_PIN)).toBe(false);
      expect(await h.pin.setBiometrics(true)).toBe(false);
    },
  );

  it("a store that fails says so, and never throws but from read", async () => {
    const h = harness();
    await h.pin.save(TEST_PIN);
    h.store.setItemAsync.mockRejectedValue(new Error("full"));
    expect(await h.pin.save(TEST_PIN)).toBe(false);
    expect(await h.pin.change(TEST_PIN)).toBe(false);
    expect(await h.pin.check(TEST_PIN)).toEqual({ result: "unavailable" });
    h.store.getItemAsync.mockRejectedValue(new Error("locked"));
    await expect(h.pin.read()).rejects.toThrow("locked");
  });
});

describe("checking a PIN", () => {
  it("counts wrong tries down, then refuses the right one until the count is reset", async () => {
    const h = harness();
    await h.pin.save(TEST_PIN);
    for (let left = MAX_TRIES - 1; left > 0; left -= 1) {
      expect(await h.pin.check(WRONG)).toEqual({ result: "wrong", triesLeft: left });
    }
    expect(await h.pin.check(WRONG)).toEqual({ result: "tooMany" });
    expect(await h.pin.check(TEST_PIN)).toEqual({ result: "tooMany" });
    await h.pin.resetTries();
    expect(await h.pin.check(TEST_PIN)).toEqual({ result: "right" });
  });

  it("a right one gives every try back", async () => {
    const h = harness();
    await h.pin.save(TEST_PIN);
    await h.pin.check(WRONG);
    await h.pin.check(TEST_PIN);
    expect(await h.pin.read()).toMatchObject({ triesLeft: MAX_TRIES });
  });

  it("the try is on disk before the PIN is compared, so closing the app wins nothing", async () => {
    const h = harness();
    await h.pin.save(TEST_PIN);
    const triesWhenCompared: Array<number> = [];
    const slow = createAppPin({
      store: h.store,
      accessible: ACCESSIBLE,
      crypto: {
        ...nodeCrypto,
        sha256: async (text) => {
          triesWhenCompared.push(JSON.parse(stored(h)).tries);
          return nodeCrypto.sha256(text);
        },
      },
    });
    await slow.check(WRONG);
    expect(triesWhenCompared).toEqual([1]);
  });

  it("tries sent all at once are each counted", async () => {
    const h = harness();
    await h.pin.save(TEST_PIN);
    const answers = await Promise.all(Array.from({ length: 8 }, () => h.pin.check(WRONG)));
    expect(answers.filter((answer) => answer.result === "wrong")).toHaveLength(MAX_TRIES - 1);
    expect(await h.pin.check(TEST_PIN)).toEqual({ result: "tooMany" });
  });
});

describe("clearing", () => {
  it("deletes the record, or empties one that cannot be deleted", async () => {
    const h = harness();
    await h.pin.save(TEST_PIN);
    h.store.deleteItemAsync.mockRejectedValueOnce(new Error("busy"));
    await h.pin.clear();
    expect(stored(h)).toBe("");
    expect(await h.pin.read()).toBeNull();
    await h.pin.save(TEST_PIN);
    await h.pin.clear();
    expect(h.store.values.has(APP_PIN_KEY)).toBe(false);
  });

  it("never throws when the store refuses both", async () => {
    const h = harness();
    h.store.deleteItemAsync.mockRejectedValueOnce(new Error("busy"));
    h.store.setItemAsync.mockRejectedValueOnce(new Error("busy"));
    await expect(h.pin.clear()).resolves.toBeUndefined();
  });
});

it.each([
  ["111111", true],
  ["123456", true],
  ["987654", true],
  ["135791", false],
  ["112233", false],
  [TEST_PIN, false],
])("%s is too easy to guess: %s", (pin, easy) => {
  expect(isEasyPin(pin)).toBe(easy);
});

it("the words name the numbers the code keeps", () => {
  expect(APP_PIN.body).toContain(`${PIN_LENGTH} digits`);
  expect(APP_PIN.spoken("PIN")).toContain(`${PIN_LENGTH} digits`);
  expect(LOCKED.noTries).toContain(`${MAX_TRIES} times`);
  expect(LOCKED.noTriesWith("faceId")).toContain(`${MAX_TRIES} times`);
  expect(APP_PIN.noTries).toContain(`${MAX_TRIES} times`);
  expect(APP_PIN.wrong(1)).toContain("1 try left");
  expect(APP_PIN.wrong(2)).toContain("2 tries left");
});
