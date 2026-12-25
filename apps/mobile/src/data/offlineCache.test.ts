/**
 * Offline reading's cache logic (E12 S7): what is saved, when, and what comes back. The sealed file
 * is an in-memory stand-in here (`cacheStore.test.ts` tests the real one); the household's answers
 * are built by the check-in's test data, each parsed with its contract schema.
 */
import type { QueryClient } from "@tanstack/react-query";
import { OWNER_UNAVAILABLE } from "../auth/tokenStore";
import { household } from "../features/check-in/checkInTestData";
import { OWNER_PLAN, retirementPlanDto } from "../features/retirement/retirementTestData";
import type { CacheStore } from "./cacheStore";
import { fakeApi, testQueryClient } from "./fakeApi";
import {
  CACHE_FORMAT,
  CACHED_READS,
  createOfflineCache,
  isOptionalRead,
  MAX_AGE_MS,
} from "./offlineCache";
import { queryKeys } from "./queryKeys";
import { fetchRetirementPlan } from "./retirementPlan";
import { savedPlan } from "./savedPlansTestData";
import { GROUP, LISBON, LISBON_ACTIVITY, LISBON_SUMMARY } from "./splitCostsTestData";

// 27 November 2026, 12:00 UTC.
const NOW = Date.UTC(2026, 10, 27, 12, 0, 0);
const HOUR = 3_600_000;
const OWNER = async () => "owner_hash_a";

function memoryStore() {
  const state = { text: null as string | null, writes: 0, wipes: 0 };
  const store: CacheStore & typeof state = Object.assign(state, {
    read: jest.fn(async () => state.text),
    write: jest.fn(async (text: string) => {
      state.writes += 1;
      state.text = text;
    }),
    wipe: jest.fn(async () => {
      state.wipes += 1;
      state.text = null;
      return true;
    }),
  });
  return store;
}

const h = household();
const ANSWERS = {
  accounts: h.accounts.map(({ details: _details, ...account }) => account),
  accountDetails: h.details,
  userProfile: h.profile,
  checkIns: h.checkIns,
  budgetEntries: h.budgetEntries,
} as const;
type Name = keyof typeof ANSWERS;
const NAMES = Object.keys(ANSWERS) as Array<Name>;

/** Each read answered as a live fetch does (not by hand), at the clock time given. */
async function fetchAll(queryClient: QueryClient, at: number, names: ReadonlyArray<Name> = NAMES) {
  jest.setSystemTime(at);
  for (const name of names) {
    await queryClient.fetchQuery({
      queryKey: CACHED_READS[name].key,
      queryFn: async () => ANSWERS[name],
    });
  }
}

/** The file as `watch` would write it, built by hand for the restore tests. */
function envelope(
  reads: Partial<Record<Name, { savedAt: number; data: unknown }>>,
  seenAt = Math.max(0, ...Object.values(reads).map((r) => r?.savedAt ?? 0)),
) {
  return JSON.stringify({ format: CACHE_FORMAT, seenAt, reads });
}
const allSavedAt = (savedAt: number, data: Partial<Record<Name, unknown>> = {}) =>
  Object.fromEntries(NAMES.map((n) => [n, { savedAt, data: n in data ? data[n] : ANSWERS[n] }]));

/** Lets the save chain run. */
const settle = () =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["setImmediate", "nextTick"] });
  jest.setSystemTime(NOW);
});
afterEach(() => {
  jest.useRealTimers();
});

describe("what the sealed file may hold", () => {
  it("never the household reads: the other member's figures stay off the phone (E34 C7)", () => {
    const held = Object.values(CACHED_READS).map((read) => JSON.stringify(read.key));
    expect(held).not.toContain(JSON.stringify(queryKeys.household()));
    expect(held).not.toContain(JSON.stringify(queryKeys.householdRetirement()));
    expect(held).not.toContain(JSON.stringify(queryKeys.householdHigherIncome()));
    expect(held).not.toContain(JSON.stringify(queryKeys.householdBudget()));
    expect(held).not.toContain(JSON.stringify(queryKeys.householdCheckIn()));
    expect(held.some((key) => key.includes("household"))).toBe(false);
  });
});

describe("saving", () => {
  it("saves every read after it succeeds, with the time Flump sent it", async () => {
    const store = memoryStore();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    const stop = cache.watch(queryClient, () => true);
    await fetchAll(queryClient, NOW - HOUR);
    await settle();
    stop();
    const saved = JSON.parse(store.text ?? "{}");
    expect(saved.format).toBe(CACHE_FORMAT);
    expect(Object.keys(saved.reads).sort()).toEqual([...NAMES].sort());
    expect(saved.reads.accounts.savedAt).toBe(NOW - HOUR);
    expect(saved.reads.accounts.data).toEqual(ANSWERS.accounts);
  });

  it("names each read by what it is, with no id, token or name of a person in the names", async () => {
    const store = memoryStore();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    const stop = cache.watch(queryClient, () => true);
    await fetchAll(queryClient, NOW);
    await settle();
    stop();
    const saved = JSON.parse(store.text ?? "{}");
    expect(Object.keys(saved)).toEqual(["format", "seenAt", "reads"]);
    expect(Object.keys(saved.reads).sort()).toEqual(
      ["accountDetails", "accounts", "budgetEntries", "checkIns", "userProfile"].sort(),
    );
  });

  it("saves nothing while the session may not (offline, signing out, signed out)", async () => {
    const store = memoryStore();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    const stop = cache.watch(queryClient, () => false);
    await fetchAll(queryClient, NOW);
    await settle();
    stop();
    expect(store.write).not.toHaveBeenCalled();
  });

  it("never saves a value set by hand (the restore itself), so its time cannot be refreshed", async () => {
    const store = memoryStore();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    const stop = cache.watch(queryClient, () => true);
    queryClient.setQueryData(queryKeys.accounts(), ANSWERS.accounts, { updatedAt: NOW - HOUR });
    await settle();
    stop();
    expect(store.write).not.toHaveBeenCalled();
  });

  it("ignores reads it does not cache, including the account email and the tax records", async () => {
    const store = memoryStore();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    const stop = cache.watch(queryClient, () => true);
    const cachedKeys = Object.values(CACHED_READS).map((read) => JSON.stringify(read.key));
    expect(cachedKeys).not.toContain(JSON.stringify(queryKeys.userEmail()));
    // Ruling 9 (S18): tax records carry free-text names and notes and are never saved offline.
    expect(cachedKeys).not.toContain(JSON.stringify(queryKeys.taxRecords()));
    // The plan (Flump Plus) is read online only, for Settings.
    expect(cachedKeys).not.toContain(JSON.stringify(queryKeys.entitlements()));
    expect(cachedKeys).not.toContain(JSON.stringify(queryKeys.plusSharing()));
    // Other people's email addresses.
    expect(cachedKeys).not.toContain(JSON.stringify(queryKeys.viewAccess()));
    await queryClient.fetchQuery({ queryKey: ["flump", "other"], queryFn: async () => ({ a: 1 }) });
    await queryClient.fetchQuery({
      queryKey: queryKeys.userEmail(),
      queryFn: async () => ["person", "example.com"].join("@"),
    });
    await queryClient.fetchQuery({
      queryKey: queryKeys.taxRecords(),
      queryFn: async () => [{ name: "Rental flat", notes: "Tenant's name" }],
    });
    await settle();
    stop();
    expect(store.write).not.toHaveBeenCalled();
  });

  it("never writes the invoices or invoicing settings to the sealed file, whatever they hold (S23 ruling 6, follow-ups ruling 4)", async () => {
    const store = memoryStore();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    const stop = cache.watch(queryClient, () => true);
    const cachedKeys = Object.values(CACHED_READS).map((read) => JSON.stringify(read.key));
    // The work log list alone joined the cache (owner, 11 December 2026); these two never.
    for (const key of [queryKeys.invoicingSettings(), queryKeys.invoices()]) {
      expect(cachedKeys).not.toContain(JSON.stringify(key));
    }
    // Client names, emails and addresses: shown on the phone, kept in memory only.
    await queryClient.fetchQuery({
      queryKey: queryKeys.invoicingSettings(),
      queryFn: async () => ({ businessName: "Studio North Ltd", vatNumber: "GB123456789" }),
    });
    await queryClient.fetchQuery({
      queryKey: queryKeys.invoices(),
      queryFn: async () => [{ clientName: "Albion Retail", clientAddress: "1 High Street, York" }],
    });
    queryClient.setQueryData(queryKeys.invoices(), [{ clientName: "Changed by a write" }]);
    await settle();
    stop();
    expect(store.write).not.toHaveBeenCalled();
  });

  it("a save planned before a wipe is dropped, never written after it", async () => {
    const store = memoryStore();
    let release: () => void = () => {};
    // The first write waits; while it does, the next successes plan another save.
    jest.mocked(store.write).mockImplementationOnce(
      (text: string) =>
        new Promise<void>((resolve) => {
          release = () => {
            store.text = text;
            resolve();
          };
        }),
    );
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    const stop = cache.watch(queryClient, () => true);
    await fetchAll(queryClient, NOW);
    await cache.wipe();
    release();
    await settle();
    stop();
    // The write in flight landed before the wipe in the real store's queue (cacheStore.test.ts);
    // here what matters is that no save was planned and written after the wipe.
    expect(store.write).toHaveBeenCalledTimes(1);
  });

  it("stops saving once stopped", async () => {
    const store = memoryStore();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    cache.watch(queryClient, () => true)();
    await fetchAll(queryClient, NOW);
    await settle();
    expect(store.write).not.toHaveBeenCalled();
  });
});

describe("restoring", () => {
  it("puts every read back with the time it was saved, and gives the oldest", async () => {
    const store = memoryStore();
    store.text = envelope({
      ...allSavedAt(NOW - 2 * HOUR),
      // The profile was read later than the rest.
      userProfile: { savedAt: NOW - HOUR, data: ANSWERS.userProfile },
    });
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    expect(await cache.restore(queryClient)).toEqual({ savedAt: NOW - 2 * HOUR });
    expect(queryClient.getQueryData(queryKeys.accounts())).toEqual(ANSWERS.accounts);
    expect(queryClient.getQueryState(queryKeys.accounts())?.dataUpdatedAt).toBe(NOW - 2 * HOUR);
    expect(queryClient.getQueryState(queryKeys.userProfile())?.dataUpdatedAt).toBe(NOW - HOUR);
  });

  it("round-trips what watch saved", async () => {
    const store = memoryStore();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const online = testQueryClient();
    const stop = cache.watch(online, () => true);
    await fetchAll(online, NOW - HOUR);
    await settle();
    stop();
    const offline = testQueryClient();
    expect(await cache.restore(offline)).toEqual({ savedAt: NOW - HOUR });
    for (const name of NAMES) {
      expect(offline.getQueryData(CACHED_READS[name].key)).toEqual(ANSWERS[name]);
    }
  });

  it("round-trips custom phoneTabs and quickActions on the cached profile", async () => {
    const store = memoryStore();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const online = testQueryClient();
    const stop = cache.watch(online, () => true);
    const customProfile = {
      ...ANSWERS.userProfile,
      phoneTabs: ["debt", "pension", "mortgage"],
      quickActions: ["checkIn", "addDebt"],
    };
    jest.setSystemTime(NOW - HOUR);
    for (const name of NAMES) {
      await online.fetchQuery({
        queryKey: CACHED_READS[name].key,
        queryFn: async () => (name === "userProfile" ? customProfile : ANSWERS[name]),
      });
    }
    await settle();
    stop();

    const offline = testQueryClient();
    expect(await cache.restore(offline)).toEqual({ savedAt: NOW - HOUR });
    expect(offline.getQueryData(queryKeys.userProfile())).toEqual(customProfile);
  });

  it("keeps a person with no profile yet (null) as null", async () => {
    const store = memoryStore();
    store.text = envelope(allSavedAt(NOW - HOUR, { userProfile: null }));
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    expect(await cache.restore(queryClient)).toEqual({ savedAt: NOW - HOUR });
    expect(queryClient.getQueryData(queryKeys.userProfile())).toBeNull();
  });

  it("is all or nothing: one read missing shows nothing, and the file goes", async () => {
    const store = memoryStore();
    const { budgetEntries: _missing, ...rest } = allSavedAt(NOW - HOUR);
    store.text = envelope(rest);
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    expect(await cache.restore(queryClient)).toBeNull();
    expect(queryClient.getQueryData(queryKeys.accounts())).toBeUndefined();
    expect(store.wipe).toHaveBeenCalledTimes(1);
  });

  it("shows figures saved exactly 7 days ago, but not a millisecond older", async () => {
    const atEdge = memoryStore();
    atEdge.text = envelope(allSavedAt(NOW - MAX_AGE_MS));
    expect(
      await createOfflineCache({ store: atEdge, now: () => NOW, owner: OWNER }).restore(
        testQueryClient(),
      ),
    ).toEqual({ savedAt: NOW - MAX_AGE_MS });

    const tooOld = memoryStore();
    tooOld.text = envelope(allSavedAt(NOW - MAX_AGE_MS - 1));
    expect(
      await createOfflineCache({ store: tooOld, now: () => NOW, owner: OWNER }).restore(
        testQueryClient(),
      ),
    ).toBeNull();
    expect(tooOld.wipe).toHaveBeenCalledTimes(1);
  });

  it("7 days is 604,800,000 ms", () => {
    // 7 days x 24 hours x 60 minutes x 60 seconds x 1000 ms.
    expect(MAX_AGE_MS).toBe(604_800_000);
  });

  it("does not believe a saved time more than 5 minutes ahead of the phone's clock", async () => {
    const near = memoryStore();
    near.text = envelope(allSavedAt(NOW + 5 * 60_000));
    expect(
      await createOfflineCache({ store: near, now: () => NOW, owner: OWNER }).restore(
        testQueryClient(),
      ),
    ).toEqual({ savedAt: NOW + 5 * 60_000 });
    const far = memoryStore();
    far.text = envelope(allSavedAt(NOW + 5 * 60_000 + 1));
    expect(
      await createOfflineCache({ store: far, now: () => NOW, owner: OWNER }).restore(
        testQueryClient(),
      ),
    ).toBeNull();
  });

  it("drops a file of another format, or one that is not JSON", async () => {
    for (const text of [
      JSON.stringify({ format: CACHE_FORMAT + 1, seenAt: NOW, reads: allSavedAt(NOW) }),
      // Format 1, from before the clock guard: no seenAt.
      JSON.stringify({ format: 1, reads: allSavedAt(NOW) }),
      JSON.stringify({ format: CACHE_FORMAT, reads: allSavedAt(NOW) }),
      "not json",
      "null",
    ]) {
      const store = memoryStore();
      store.text = text;
      const queryClient = testQueryClient();
      expect(
        await createOfflineCache({ store, now: () => NOW, owner: OWNER }).restore(queryClient),
      ).toBeNull();
      expect(store.wipe).toHaveBeenCalledTimes(1);
    }
  });

  it("reads an older app's cache through today's contract: unknown fields ignored", async () => {
    const store = memoryStore();
    const withExtra = ANSWERS.accounts.map((a) => ({ ...a, fieldFromLater: "kept out" }));
    store.text = envelope(allSavedAt(NOW - HOUR, { accounts: withExtra }));
    const queryClient = testQueryClient();
    expect(
      await createOfflineCache({ store, now: () => NOW, owner: OWNER }).restore(queryClient),
    ).not.toBeNull();
    const [first] = queryClient.getQueryData<Array<{ id: string; balance: number }>>(
      queryKeys.accounts(),
    ) ?? [{ id: "", balance: Number.NaN }];
    expect(first?.id).toBe(ANSWERS.accounts[0]?.id);
    expect(first?.balance).toBe(ANSWERS.accounts[0]?.balance);
  });

  it("a cached shape that no longer parses is dropped, never shown (an account with no balance)", async () => {
    const store = memoryStore();
    const broken = ANSWERS.accounts.map(({ balance: _balance, ...rest }) => rest);
    store.text = envelope(allSavedAt(NOW - HOUR, { accounts: broken }));
    const queryClient = testQueryClient();
    expect(
      await createOfflineCache({ store, now: () => NOW, owner: OWNER }).restore(queryClient),
    ).toBeNull();
    expect(queryClient.getQueryData(queryKeys.accounts())).toBeUndefined();
    expect(store.wipe).toHaveBeenCalledTimes(1);
  });

  it("never covers a fresher answer already in memory, and counts that answer's own time", async () => {
    const store = memoryStore();
    store.text = envelope(allSavedAt(NOW - 3 * HOUR));
    const queryClient = testQueryClient();
    const fresher = [...ANSWERS.accounts].reverse();
    queryClient.setQueryData(queryKeys.accounts(), fresher, { updatedAt: NOW - 2 * HOUR });
    expect(
      await createOfflineCache({ store, now: () => NOW, owner: OWNER }).restore(queryClient),
    ).toEqual({
      savedAt: NOW - 3 * HOUR,
    });
    expect(queryClient.getQueryData(queryKeys.accounts())).toBe(fresher);
  });

  it("a session that left restoredOffline while the file was read gets nothing put back", async () => {
    const store = memoryStore();
    store.text = envelope(allSavedAt(NOW - HOUR));
    const queryClient = testQueryClient();
    let offline = true;
    let answer: (text: string | null) => void = () => {};
    jest.mocked(store.read).mockImplementationOnce(
      () =>
        new Promise<string | null>((resolve) => {
          answer = resolve;
        }),
    );
    const restoring = createOfflineCache({ store, now: () => NOW, owner: OWNER }).restore(
      queryClient,
      () => offline,
    );
    // The owner is read first; let the file read begin.
    await settle();
    // Sign out began (signingOut) and cleared the query cache; the wipe has not run yet.
    offline = false;
    answer(envelope(allSavedAt(NOW - HOUR)));
    expect(await restoring).toBeNull();
    expect(queryClient.getQueryData(queryKeys.accounts())).toBeUndefined();
  });

  it("with nothing saved, gives null and wipes nothing", async () => {
    const store = memoryStore();
    expect(
      await createOfflineCache({ store, now: () => NOW, owner: OWNER }).restore(testQueryClient()),
    ).toBeNull();
    expect(store.wipe).not.toHaveBeenCalled();
  });

  it("a wipe while reading wins: nothing is put back", async () => {
    const store = memoryStore();
    store.text = envelope(allSavedAt(NOW - HOUR));
    let answer: (text: string | null) => void = () => {};
    jest.mocked(store.read).mockImplementationOnce(
      () =>
        new Promise<string | null>((resolve) => {
          answer = resolve;
        }),
    );
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    const restoring = cache.restore(queryClient);
    await cache.wipe();
    answer(envelope(allSavedAt(NOW - HOUR)));
    expect(await restoring).toBeNull();
    expect(queryClient.getQueryData(queryKeys.accounts())).toBeUndefined();
  });
});

describe("the clock guard", () => {
  const DAY = 24 * HOUR;

  it("a clock turned back before the latest time seen reads as too old, and the file goes", async () => {
    const store = memoryStore();
    // Saved 1 hour ago; the phone was last used 2 days later than that... then turned back.
    store.text = envelope(allSavedAt(NOW - HOUR), NOW + 2 * DAY);
    expect(
      await createOfflineCache({ store, now: () => NOW, owner: OWNER }).restore(testQueryClient()),
    ).toBeNull();
    expect(store.wipe).toHaveBeenCalledTimes(1);
  });

  it("a clock within 5 minutes behind the latest time seen is still believed", async () => {
    const store = memoryStore();
    store.text = envelope(allSavedAt(NOW - HOUR), NOW + 5 * 60_000);
    expect(
      await createOfflineCache({ store, now: () => NOW, owner: OWNER }).restore(testQueryClient()),
    ).toEqual({ savedAt: NOW - HOUR });
  });

  it("age is judged from the latest time seen, not a clock set earlier", async () => {
    const store = memoryStore();
    // Saved 6 days 23 hours before the latest time seen: in time by that measure only just.
    const seen = NOW + 2 * 60_000;
    store.text = envelope(allSavedAt(seen - 7 * DAY + HOUR), seen);
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    expect(await cache.restore(testQueryClient())).toEqual({ savedAt: seen - 7 * DAY + HOUR });
    // 7 days 1 ms after the saved time, by the latest time seen: too old.
    const old = memoryStore();
    old.text = envelope(allSavedAt(seen - 7 * DAY - 1), seen);
    expect(
      await createOfflineCache({ store: old, now: () => NOW, owner: OWNER }).restore(
        testQueryClient(),
      ),
    ).toBeNull();
  });

  it("a restore writes the latest time seen back into the file, so the next start catches a turned-back clock", async () => {
    const store = memoryStore();
    store.text = envelope(allSavedAt(NOW - DAY), NOW - DAY);
    await createOfflineCache({ store, now: () => NOW, owner: OWNER }).restore(testQueryClient());
    expect(JSON.parse(store.text ?? "{}").seenAt).toBe(NOW);
    // Next start with the clock set back to just after the save.
    const later = createOfflineCache({ store, now: () => NOW - DAY + HOUR, owner: OWNER });
    expect(await later.restore(testQueryClient())).toBeNull();
  });

  it("a restore alone never makes a figure look newer: its savedAt is written back unchanged", async () => {
    const store = memoryStore();
    store.text = envelope(allSavedAt(NOW - 3 * HOUR));
    await createOfflineCache({ store, now: () => NOW, owner: OWNER }).restore(testQueryClient());
    expect(JSON.parse(store.text ?? "{}").reads.accounts.savedAt).toBe(NOW - 3 * HOUR);
  });

  it("restored figures saved again beside a fresh read keep their own saved time", async () => {
    const store = memoryStore();
    store.text = envelope(allSavedAt(NOW - 3 * HOUR));
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    await cache.restore(queryClient);
    const stop = cache.watch(queryClient, () => true);
    jest.setSystemTime(NOW);
    await queryClient.fetchQuery({
      queryKey: CACHED_READS.checkIns.key,
      queryFn: async () => ANSWERS.checkIns,
      staleTime: 0,
    });
    await settle();
    stop();
    const saved = JSON.parse(store.text ?? "{}");
    expect(saved.reads.checkIns.savedAt).toBe(NOW);
    expect(saved.reads.accounts.savedAt).toBe(NOW - 3 * HOUR);
  });

  it("isFresh: true up to 7 days after the saved time, false 1 ms later or with the clock turned back", async () => {
    let clock = NOW;
    const store = memoryStore();
    store.text = envelope(allSavedAt(NOW - HOUR));
    const cache = createOfflineCache({ store, now: () => clock, owner: OWNER });
    await cache.restore(testQueryClient());
    const savedAt = NOW - HOUR;
    clock = savedAt + MAX_AGE_MS;
    expect(cache.isFresh(savedAt)).toBe(true);
    clock = savedAt + MAX_AGE_MS + 1;
    expect(cache.isFresh(savedAt)).toBe(false);
    // Turned back to just after the save: the latest time seen is past the limit already.
    clock = savedAt + HOUR;
    expect(cache.isFresh(savedAt)).toBe(false);
  });
});

describe("the owner", () => {
  it("with no owner, nothing is read and the file goes", async () => {
    const store = memoryStore();
    store.text = envelope(allSavedAt(NOW - HOUR));
    const cache = createOfflineCache({ store, now: () => NOW, owner: async () => null });
    expect(await cache.restore(testQueryClient())).toBeNull();
    expect(store.read).not.toHaveBeenCalled();
    expect(store.wipe).toHaveBeenCalledTimes(1);
  });

  it("reads and saves for the owner it is given", async () => {
    const store = memoryStore();
    store.text = envelope(allSavedAt(NOW - HOUR));
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    await cache.restore(testQueryClient());
    expect(store.read).toHaveBeenCalledWith("owner_hash_a");
    const queryClient = testQueryClient();
    const stop = cache.watch(queryClient, () => true);
    await fetchAll(queryClient, NOW);
    await settle();
    stop();
    expect(jest.mocked(store.write).mock.calls.at(-1)?.[1]).toBe("owner_hash_a");
  });

  it("with no owner, nothing is saved", async () => {
    const store = memoryStore();
    const cache = createOfflineCache({ store, now: () => NOW, owner: async () => null });
    const queryClient = testQueryClient();
    const stop = cache.watch(queryClient, () => true);
    await fetchAll(queryClient, NOW);
    await settle();
    stop();
    expect(store.write).not.toHaveBeenCalled();
  });
});

describe("after the clock was set ahead, then corrected", () => {
  it("the wipe starts the latest time seen again from the clock, so new figures show", async () => {
    const DAY = 24 * HOUR;
    const store = memoryStore();
    // Last used with the clock 10 days ahead.
    store.text = envelope(allSavedAt(NOW + 10 * DAY), NOW + 10 * DAY);
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    expect(await cache.restore(testQueryClient())).toBeNull();
    expect(store.wipe).toHaveBeenCalledTimes(1);
    // Online again: fresh figures saved at the corrected time, then an offline start an hour on.
    const online = testQueryClient();
    const stop = cache.watch(online, () => true);
    await fetchAll(online, NOW);
    await settle();
    stop();
    expect(JSON.parse(store.text ?? "{}").seenAt).toBe(NOW);
    const later = createOfflineCache({ store, now: () => NOW + HOUR, owner: OWNER });
    expect(await later.restore(testQueryClient())).toEqual({ savedAt: NOW });
  });

  it("the same cache, still open, shows the new figures too", async () => {
    const DAY = 24 * HOUR;
    let clock = NOW;
    const store = memoryStore();
    store.text = envelope(allSavedAt(NOW + 10 * DAY), NOW + 10 * DAY);
    const cache = createOfflineCache({ store, now: () => clock, owner: OWNER });
    expect(await cache.restore(testQueryClient())).toBeNull();
    const online = testQueryClient();
    const stop = cache.watch(online, () => true);
    await fetchAll(online, NOW);
    await settle();
    stop();
    clock = NOW + HOUR;
    expect(await cache.restore(testQueryClient())).toEqual({ savedAt: NOW });
  });
});

describe("an owner that cannot be read just now", () => {
  it("neither reads nor throws the file away", async () => {
    const store = memoryStore();
    store.text = envelope(allSavedAt(NOW - HOUR));
    const cache = createOfflineCache({
      store,
      now: () => NOW,
      owner: async () => OWNER_UNAVAILABLE,
    });
    expect(await cache.restore(testQueryClient())).toBeNull();
    expect(store.read).not.toHaveBeenCalled();
    expect(store.wipe).not.toHaveBeenCalled();
    expect(store.text).not.toBeNull();
  });

  it("saves nothing", async () => {
    const store = memoryStore();
    const cache = createOfflineCache({
      store,
      now: () => NOW,
      owner: async () => OWNER_UNAVAILABLE,
    });
    const queryClient = testQueryClient();
    const stop = cache.watch(queryClient, () => true);
    await fetchAll(queryClient, NOW);
    await settle();
    stop();
    expect(store.write).not.toHaveBeenCalled();
  });
});

/** The five reads saved at `savedAt`, with the plan's entry laid over them when there is one. */
function withPlan(savedAt: number, plan: { savedAt: number; data: unknown } | undefined): string {
  const reads = plan ? { ...allSavedAt(savedAt), retirementPlan: plan } : allSavedAt(savedAt);
  return JSON.stringify({ format: CACHE_FORMAT, seenAt: savedAt, reads });
}

describe("the retirement plan, an optional read (S21 ruling 1)", () => {
  /** The plan as the API answers it, with the person's id, and as the app keeps it, without. */
  const PLAN_DTO = retirementPlanDto(h.profile.userId, OWNER_PLAN);
  const { userId: _userId, ...PLAN } = PLAN_DTO;
  const DAY = 24 * HOUR;

  it("is in the cache, marked optional, under the plan's own name", () => {
    expect(CACHED_READS.retirementPlan.key).toEqual(queryKeys.retirementPlan());
    expect(CACHED_READS.retirementPlan.optional).toBe(true);
    const optional = Object.entries(CACHED_READS)
      .filter(([, read]) => "optional" in read)
      .map(([name]) => name);
    expect(optional).toEqual([
      "retirementPlan",
      "workLogs",
      "features",
      "splitGroups",
      "savedPlans",
    ]);
  });

  it("an envelope without the plan still restores the five", async () => {
    const store = memoryStore();
    store.text = withPlan(NOW - HOUR, undefined);
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    expect(await cache.restore(queryClient)).toEqual({ savedAt: NOW - HOUR });
    for (const name of NAMES) {
      expect(queryClient.getQueryData(CACHED_READS[name].key)).toEqual(ANSWERS[name]);
    }
    expect(queryClient.getQueryData(queryKeys.retirementPlan())).toBeUndefined();
    expect(store.wipe).not.toHaveBeenCalled();
  });

  it("a usable plan comes back with its own time, which never counts towards the oldest", async () => {
    const store = memoryStore();
    store.text = withPlan(NOW - HOUR, { savedAt: NOW - 3 * HOUR, data: PLAN });
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    // The plan, 3 hours old, is older than the five (1 hour): the shared time stays the five's, so
    // Home and the rest give 1 hour; only the Retirement page reads the plan's own 3 hours.
    expect(await cache.restore(queryClient)).toEqual({ savedAt: NOW - HOUR });
    expect(queryClient.getQueryData(queryKeys.retirementPlan())).toEqual(PLAN);
    expect(queryClient.getQueryState(queryKeys.retirementPlan())?.dataUpdatedAt).toBe(
      NOW - 3 * HOUR,
    );
  });

  it("a plan already in memory keeps its own time, which never counts towards the oldest", async () => {
    const store = memoryStore();
    store.text = withPlan(NOW - HOUR, { savedAt: NOW - 3 * HOUR, data: PLAN });
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    queryClient.setQueryData(queryKeys.retirementPlan(), PLAN, { updatedAt: NOW - 5 * HOUR });
    expect(await cache.restore(queryClient)).toEqual({ savedAt: NOW - HOUR });
    expect(queryClient.getQueryState(queryKeys.retirementPlan())?.dataUpdatedAt).toBe(
      NOW - 5 * HOUR,
    );
  });

  it("a plan past 7 days drops only the plan: the five restore and the file keeps them alone", async () => {
    const store = memoryStore();
    // 7 days and 1 ms old; the five were read an hour ago.
    store.text = withPlan(NOW - HOUR, { savedAt: NOW - 7 * DAY - 1, data: PLAN });
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    expect(await cache.restore(queryClient)).toEqual({ savedAt: NOW - HOUR });
    expect(queryClient.getQueryData(queryKeys.retirementPlan())).toBeUndefined();
    expect(queryClient.getQueryData(queryKeys.accounts())).toEqual(ANSWERS.accounts);
    expect(store.wipe).not.toHaveBeenCalled();
    expect(Object.keys(JSON.parse(store.text ?? "{}").reads).sort()).toEqual([...NAMES].sort());
  });

  it("a plan exactly 7 days old still comes back (the edge)", async () => {
    const store = memoryStore();
    store.text = withPlan(NOW - HOUR, { savedAt: NOW - 7 * DAY, data: PLAN });
    const queryClient = testQueryClient();
    await createOfflineCache({ store, now: () => NOW, owner: OWNER }).restore(queryClient);
    expect(queryClient.getQueryData(queryKeys.retirementPlan())).toEqual(PLAN);
  });

  it.each([
    ["a field it cannot read", { ...PLAN, retirementAge: "65" }],
    ["not an object", "plan"],
    ["null", null],
  ])("an unparseable plan (%s) drops only the plan", async (_name, data) => {
    const store = memoryStore();
    store.text = withPlan(NOW - HOUR, { savedAt: NOW - HOUR, data });
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    expect(await cache.restore(queryClient)).toEqual({ savedAt: NOW - HOUR });
    expect(queryClient.getQueryData(queryKeys.retirementPlan())).toBeUndefined();
    expect(queryClient.getQueryData(queryKeys.budgetEntries())).toEqual(ANSWERS.budgetEntries);
    expect(JSON.parse(store.text ?? "{}").reads.retirementPlan).toBeUndefined();
  });

  it.each([
    ["no savedAt", { data: PLAN }],
    ["a savedAt that is not a number", { savedAt: "yesterday", data: PLAN }],
    [
      "a savedAt more than 5 minutes ahead of the clock",
      { savedAt: NOW + 5 * 60_000 + 1, data: PLAN },
    ],
  ])("a plan entry with %s drops only the plan", async (_name, entry) => {
    const store = memoryStore();
    store.text = JSON.stringify({
      format: CACHE_FORMAT,
      seenAt: NOW - HOUR,
      reads: { ...allSavedAt(NOW - HOUR), retirementPlan: entry },
    });
    const queryClient = testQueryClient();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    expect(await cache.restore(queryClient)).toEqual({ savedAt: NOW - HOUR });
    expect(queryClient.getQueryData(queryKeys.retirementPlan())).toBeUndefined();
  });

  it("a required read missing still shows nothing, even with a usable plan", async () => {
    const store = memoryStore();
    const { checkIns: _missing, ...rest } = allSavedAt(NOW - HOUR);
    store.text = JSON.stringify({
      format: CACHE_FORMAT,
      seenAt: NOW - HOUR,
      reads: { ...rest, retirementPlan: { savedAt: NOW - HOUR, data: PLAN } },
    });
    const queryClient = testQueryClient();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    expect(await cache.restore(queryClient)).toBeNull();
    expect(queryClient.getQueryData(queryKeys.retirementPlan())).toBeUndefined();
    expect(store.wipe).toHaveBeenCalledTimes(1);
  });

  it("userId is never in the file: the plan read through the API is saved without it", async () => {
    const store = memoryStore();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    const stop = cache.watch(queryClient, () => true);
    const api = fakeApi({ "GET /retirement-plan": () => ({ plan: PLAN_DTO }) });
    await fetchAll(queryClient, NOW - HOUR);
    await queryClient.fetchQuery({
      queryKey: queryKeys.retirementPlan(),
      queryFn: ({ signal }) => fetchRetirementPlan(api.client, signal),
    });
    await settle();
    stop();
    const text = store.text ?? "";
    const saved = JSON.parse(text);
    expect(saved.reads.retirementPlan.data).toEqual(PLAN);
    expect(saved.reads.retirementPlan.data).not.toHaveProperty("userId");
    expect(JSON.stringify(saved.reads.retirementPlan)).not.toContain(h.profile.userId);
  });

  it("a plan set by hand with a userId is sealed without it", async () => {
    const store = memoryStore();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    const stop = cache.watch(queryClient, () => true);
    // Set by hand (not a read, so it starts no save), carrying the API's userId.
    queryClient.setQueryData(queryKeys.retirementPlan(), PLAN_DTO, { updatedAt: NOW - HOUR });
    // A live read then saves everything held in memory, the hand-set plan included.
    await fetchAll(queryClient, NOW);
    await settle();
    stop();
    const saved = JSON.parse(store.text ?? "{}");
    expect(saved.reads.retirementPlan).toEqual({ savedAt: NOW - HOUR, data: PLAN });
    expect(JSON.stringify(saved.reads.retirementPlan)).not.toContain(h.profile.userId);
  });

  it("a hand-set value its schema refuses is left out of the file; the rest are sealed", async () => {
    const store = memoryStore();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    const stop = cache.watch(queryClient, () => true);
    queryClient.setQueryData(queryKeys.retirementPlan(), { ...PLAN, retirementAge: "65" });
    await fetchAll(queryClient, NOW);
    await settle();
    stop();
    const saved = JSON.parse(store.text ?? "{}");
    expect(saved.reads.retirementPlan).toBeUndefined();
    expect(Object.keys(saved.reads).sort()).toEqual([...NAMES].sort());
  });

  it("a plan in a file that carries a userId comes back, and goes back into the file, without it", async () => {
    const store = memoryStore();
    store.text = withPlan(NOW - HOUR, { savedAt: NOW - HOUR, data: PLAN_DTO });
    const queryClient = testQueryClient();
    await createOfflineCache({ store, now: () => NOW, owner: OWNER }).restore(queryClient);
    expect(queryClient.getQueryData(queryKeys.retirementPlan())).toEqual(PLAN);
    const plan = JSON.parse(store.text ?? "{}").reads.retirementPlan;
    expect(plan.data).not.toHaveProperty("userId");
    expect(plan.savedAt).toBe(NOW - HOUR);
  });
});

describe("the work log list, an optional read (owner, 11 December 2026)", () => {
  const ENTRY = {
    id: "22222222-2222-4222-8222-222222222201",
    date: "2026-11-18",
    description: "Design review",
    hoursWorked: 2,
    hourlyRate: 80,
    amount: 160,
    clientName: "Britannia Media Ltd",
    incomeSource: "self-employed",
    invoiceId: null,
    notes: null,
    createdAt: "2026-11-18T17:00:00.000Z",
    updatedAt: "2026-11-18T17:00:00.000Z",
  };

  it("is sealed after its read, with a field the app does not read dropped, and comes back as read", async () => {
    const store = memoryStore();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    const stop = cache.watch(queryClient, () => true);
    await fetchAll(queryClient, NOW - HOUR);
    await queryClient.fetchQuery({
      queryKey: queryKeys.workLogs(),
      queryFn: async () => [{ ...ENTRY, userId: "someone" }],
    });
    await settle();
    stop();
    const saved = JSON.parse(store.text ?? "{}");
    expect(saved.reads.workLogs.data).toEqual([ENTRY]);
    const restored = testQueryClient();
    await createOfflineCache({ store, now: () => NOW, owner: OWNER }).restore(restored);
    expect(restored.getQueryData(queryKeys.workLogs())).toEqual([ENTRY]);
  });

  it("a row added on this phone and not yet given an id is left out, and the list is still sealed", async () => {
    const store = memoryStore();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const queryClient = testQueryClient();
    const stop = cache.watch(queryClient, () => true);
    // As the outbox shows a waiting add: in the list under its local id.
    const added = { ...ENTRY, id: "local-add-1", description: "Kept on the phone" };
    queryClient.setQueryData(queryKeys.budgetEntries(), [
      ...ANSWERS.budgetEntries,
      {
        id: "local-add-2",
        category: "expenses",
        amount: 30,
        frequency: "monthly",
        isIncome: false,
      },
    ]);
    await fetchAll(
      queryClient,
      NOW,
      NAMES.filter((name) => name !== "budgetEntries"),
    );
    await queryClient.fetchQuery({
      queryKey: queryKeys.workLogs(),
      queryFn: async () => [added, ENTRY],
    });
    await settle();
    stop();
    const saved = JSON.parse(store.text ?? "{}");
    expect(saved.reads.workLogs.data).toEqual([ENTRY]);
    // The required budget read stays in the file, so the figures still show offline.
    expect(saved.reads.budgetEntries.data).toEqual(ANSWERS.budgetEntries);
  });
});

async function restored(store: ReturnType<typeof memoryStore>) {
  const queryClient = testQueryClient();
  jest.setSystemTime(NOW);
  const figures = await createOfflineCache({ store, now: () => NOW, owner: OWNER }).restore(
    queryClient,
  );
  return { figures, queryClient };
}

describe("the saved plans, an optional read", () => {
  it("come back as read, and take nothing with them when they cannot be read", async () => {
    const plan = savedPlan();
    const store = memoryStore();
    const queryClient = testQueryClient();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const stop = cache.watch(queryClient, () => true);
    await fetchAll(queryClient, NOW);
    await queryClient.fetchQuery({
      queryKey: queryKeys.savedPlans(),
      queryFn: async () => [plan],
    });
    await settle();
    stop();
    const kept = await restored(store);
    expect(kept.queryClient.getQueryData(queryKeys.savedPlans())).toEqual([plan]);

    store.text = (store.text ?? "").replace(plan.updatedAt, "yesterday");
    const damaged = await restored(store);
    expect(damaged.queryClient.getQueryData(queryKeys.savedPlans())).toBeUndefined();
    expect(damaged.queryClient.getQueryData(queryKeys.budgetEntries())).toEqual(
      ANSWERS.budgetEntries,
    );
  });
});

describe("the Split costs groups, optional reads (owner, 22 December 2026)", () => {
  const READ = { group: LISBON, activity: LISBON_ACTIVITY };
  const name = `splitGroup:${GROUP}`;

  async function saved(groups: ReadonlyArray<unknown>, at = NOW) {
    const store = memoryStore();
    const queryClient = testQueryClient();
    const cache = createOfflineCache({ store, now: () => NOW, owner: OWNER });
    const stop = cache.watch(queryClient, () => true);
    await fetchAll(queryClient, NOW);
    jest.setSystemTime(at);
    await queryClient.fetchQuery({
      queryKey: queryKeys.splitGroups(),
      queryFn: async () => groups,
    });
    await queryClient.fetchQuery({
      queryKey: queryKeys.splitGroup(GROUP),
      queryFn: async () => READ,
    });
    await settle();
    stop();
    return store;
  }

  it("the list and each group held come back as read", async () => {
    const { queryClient } = await restored(await saved([LISBON_SUMMARY]));
    expect(queryClient.getQueryData(queryKeys.splitGroups())).toEqual([LISBON_SUMMARY]);
    expect(queryClient.getQueryData(queryKeys.splitGroup(GROUP))).toEqual(READ);
  });

  it("a group no longer in the list, left or deleted, is not kept", async () => {
    const store = await saved([]);
    expect(Object.keys(JSON.parse(store.text ?? "{}").reads)).not.toContain(name);
    const { queryClient } = await restored(store);
    expect(queryClient.getQueryData(queryKeys.splitGroup(GROUP))).toBeUndefined();
  });

  it("a group past 7 days goes alone, and never ages or stops the other figures", async () => {
    const store = await saved([LISBON_SUMMARY], NOW - MAX_AGE_MS - 1);
    // Held in memory for as long as the app is open, and still not written again.
    expect(Object.keys(JSON.parse(store.text ?? "{}").reads)).not.toContain(name);
    const { figures, queryClient } = await restored(store);
    expect(figures).toEqual({ savedAt: NOW });
    expect(queryClient.getQueryData(queryKeys.splitGroup(GROUP))).toBeUndefined();
    expect(isOptionalRead(queryKeys.splitGroup(GROUP))).toBe(true);
    expect(isOptionalRead(queryKeys.accounts())).toBe(false);
  });
});
