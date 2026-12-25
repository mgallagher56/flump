/**
 * Offline reading (E12 S7; plan 4.6, O4 and O5 seam 4): the last good answers of the reads Home,
 * Accounts, an account's page and the net worth history are built from, kept sealed on this phone
 * (`cacheStore.ts`) for at most 7 days, and put back into the query cache when the app opens with
 * no connection. Read-only: nothing here sends a request or saves a change.
 *
 * Rules it keeps:
 * - Saved after a read succeeds while someone is signed in and online (`canSave`). Each save writes
 *   every read held in memory, so a read restored from the cache is written again beside a fresh
 *   one, but always with its own `dataUpdatedAt`, which a restore sets to the saved time: a figure's
 *   time is always when Flump last sent it, and a restore alone never makes it look newer.
 * - The phone's clock is not trusted to go forward: the file keeps the latest time this phone has
 *   seen (`seenAt`), and a clock earlier than that is treated as too old, so turning the clock back
 *   does not stretch the 7 days. While saved figures are on screen their age is checked again each
 *   minute (`isFresh`). What this cannot catch: a phone kept offline whose clock is honest reads for
 *   the full 7 days, and one whose clock is held at a time after the last use keeps reading.
 * - Loaded back only through the same contract parsing as a live answer (`parseResponse` with the
 *   read's own schema), so a cache from an older app is read with today's defaults, and one that
 *   no longer parses is dropped, never shown.
 * - All or nothing for the required reads: the figures show offline only when every one is saved
 *   and none is older than 7 days. A partial picture (accounts without their months) could show a
 *   wrong net worth. An optional read (the retirement plan, S21 ruling 1) is put back only when it
 *   too is saved, fresh and still parses; when it is not, it alone is skipped, the rest restore,
 *   and only the page that needs it shows `Offline`. When it is put back it keeps its own time and
 *   never counts towards the oldest, which is the required reads' alone: an old plan neither ages
 *   nor wipes what every other screen shows. Its page judges it (`OfflineReading`'s `ownSavedAt`):
 *   that page's notice gives the older of the two, and past 7 days the plan alone goes.
 * - Each save parses every read through its own schema first and leaves out one that fails, so a
 *   value set by hand reaches the file only as the read's schema keeps it (a plan never with
 *   `userId`).
 * - Never over a fresher answer already in memory.
 * - The names inside the file are the reads' own (`accounts`), never a token or a person's name. A
 *   Split costs group is one read each, so its name also has the group's random id.
 * - Sealed for the signed-in person (`owner`, a hash of their `sub`): no owner, no cache.
 */
import { parseResponse } from "@flump/api-client";
import type { ContractSchema } from "@flump/api-client";
import { FeatureListResponse } from "@flump/api-contract";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { OWNER_UNAVAILABLE } from "../auth/tokenStore";
import type { CacheOwner } from "../auth/tokenStore";
import { AppBudgetEntryList } from "./budget";
import type { CacheStore } from "./cacheStore";
import { AppAccountDetailList, AppAccountList, AppCheckIns } from "./checkIn";
import { AppWorkLogEntryList } from "./invoicing";
import { isLocalRow } from "./outbox";
import { AppProfile } from "./profile";
import { queryKeys } from "./queryKeys";
import { AppRetirementPlan } from "./retirementPlan";
import { KeptSavedPlans } from "./savedPlans";
import { KeptSplitGroup, KeptSplitGroups } from "./splitCosts";

/** Kept this long, then dropped (O4: "7 days"). */
export const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/** A saved time this far ahead of the phone's clock is not believed. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;
/** Bumped when the file's shape changes; any other version is dropped. 2: `seenAt`. */
export const CACHE_FORMAT = 2;

interface CachedRead {
  key: QueryKey;
  /** Skipped, not fatal, when missing, too old or no longer parsing (S21 ruling 1). */
  optional?: true;
  /** The same schema the live read parses with. */
  schema: ContractSchema<unknown>;
}

/** Every read offline reading needs, by the name it has in the file. */
export const CACHED_READS = {
  accounts: { key: queryKeys.accounts(), schema: AppAccountList },
  accountDetails: { key: queryKeys.accountDetails(), schema: AppAccountDetailList },
  // Null is a person with no profile yet, as `fetchProfile` gives it.
  userProfile: { key: queryKeys.userProfile(), schema: AppProfile.nullable() },
  checkIns: { key: queryKeys.checkIns(), schema: AppCheckIns },
  budgetEntries: { key: queryKeys.budgetEntries(), schema: AppBudgetEntryList },
  // Only the Retirement page reads it; the shell fetches it quietly (S21 ruling 1). Its schema
  // drops the person's id, so the file never holds it.
  retirementPlan: { key: queryKeys.retirementPlan(), schema: AppRetirementPlan, optional: true },
  // Only the Work log page reads it, so it is optional too: read offline, and added to and changed
  // there (owner, 11 December 2026, overriding S23 ruling 6 for this list alone). The invoices and
  // the invoicing settings stay off the phone.
  workLogs: { key: queryKeys.workLogs(), schema: AppWorkLogEntryList, optional: true },
  // The rollout flags: optional, so a phone that never saved them still restores the rest and shows
  // every area the person chose (flags unknown), as when the read fails online.
  features: { key: queryKeys.features(), schema: FeatureListResponse, optional: true },
  // The Split costs groups (owner, 22 December 2026), read offline and added to there.
  splitGroups: { key: queryKeys.splitGroups(), schema: KeptSplitGroups, optional: true },
  savedPlans: { key: queryKeys.savedPlans(), schema: KeptSavedPlans, optional: true },
} satisfies Record<string, CachedRead>;

/** One Split costs group's name in the file: there is a read for each group held. */
type GroupName = `splitGroup:${string}`;
const GROUP_PREFIX = "splitGroup:";
const groupName = (id: string): GroupName => `${GROUP_PREFIX}${id}`;
const isGroupName = (name: string): name is GroupName => name.startsWith(GROUP_PREFIX);

/**
 * A row added on this phone and not yet given an id by Flump (a `local-` id, which no read's schema
 * accepts). Such rows wait in the outbox's own file and are shown again when the read is put back;
 * left in a list, the whole list would fail its schema and leave the file.
 */
function isPhoneOnlyRow(row: unknown): boolean {
  const id: unknown = typeof row === "object" && row !== null && "id" in row ? row.id : undefined;
  return isLocalRow(id);
}

type FixedName = keyof typeof CACHED_READS;
type ReadName = FixedName | GroupName;
const isReadName = (name: string): name is FixedName => Object.hasOwn(CACHED_READS, name);
const READ_NAMES = Object.keys(CACHED_READS).filter(isReadName);
const readOf = (name: ReadName): CachedRead =>
  isGroupName(name)
    ? {
        key: queryKeys.splitGroup(name.slice(GROUP_PREFIX.length)),
        schema: KeptSplitGroup,
        optional: true,
      }
    : CACHED_READS[name];

/**
 * The groups to keep: each one in the list held. One the person has left, or that was deleted, is
 * not in the list, so it leaves the file with the next save.
 */
function heldGroups(queryClient: QueryClient): Array<GroupName> {
  const listed = KeptSplitGroups.safeParse(queryClient.getQueryData(queryKeys.splitGroups()));
  return listed.success ? listed.data.map((group) => groupName(group.id)) : [];
}
/** The key of every read the cache can put back. */
export const CACHED_READ_KEYS: ReadonlyArray<QueryKey> = READ_NAMES.map(
  (name) => CACHED_READS[name].key,
);
const isOptional = (name: ReadName): boolean => readOf(name).optional === true;
/** What every group's key begins with. */
const GROUP_KEY = JSON.stringify(queryKeys.splitGroup("").slice(0, -1));
const isGroupKey = (key: QueryKey) => JSON.stringify(key.slice(0, -1)) === GROUP_KEY;
const OPTIONAL_KEYS = new Set(
  READ_NAMES.filter(isOptional).map((name) => JSON.stringify(CACHED_READS[name].key)),
);

/**
 * Whether `key` is an optional read's (the retirement plan): its time never counts towards the
 * saved figures' oldest, since only its own page judges its age.
 */
export const isOptionalRead = (key: QueryKey): boolean =>
  OPTIONAL_KEYS.has(JSON.stringify(key)) || isGroupKey(key);

/** What the file holds. */
interface Envelope {
  format: number;
  /** The latest time this phone's clock has shown while the cache was in use. */
  seenAt: number;
  reads: Partial<Record<ReadName, { savedAt: number; data: unknown }>>;
}

/**
 * What was put back: the oldest saved time among the required reads, for the "last updated" line
 * and the 7-day check. An optional read's time is its query's own.
 */
export interface SavedFigures {
  savedAt: number;
}

export interface OfflineCache {
  /**
   * Puts the saved reads into `queryClient`, where it holds none, and gives their oldest time; null
   * when there is nothing usable. Called only from inside the signed-in shell, so never while the
   * app lock covers the app.
   */
  restore(queryClient: QueryClient, stillWanted?: () => boolean): Promise<SavedFigures | null>;
  /** Saves the reads after every successful one while `canSave()`. Returns the way to stop. */
  watch(queryClient: QueryClient, canSave: () => boolean): () => void;
  /**
   * Whether figures saved at `savedAt` may still show now: within 7 days of the later of the clock
   * and the latest time seen, and the clock not turned back past that time.
   */
  isFresh(savedAt: number): boolean;
  /** Forgets everything, and stops any save not yet started. Never throws. */
  wipe(): Promise<void>;
}

const keyOf = (key: QueryKey) => JSON.stringify(key);
const CACHED_KEYS = new Map(READ_NAMES.map((name) => [keyOf(CACHED_READS[name].key), name]));
const isCachedKey = (key: QueryKey) => CACHED_KEYS.has(keyOf(key)) || isGroupKey(key);

/** One saved read parsed as a live answer is, or null when it is missing, too old or out of step. */
function usableRead(
  envelope: Envelope,
  name: ReadName,
  now: number,
): { savedAt: number; data: unknown } | null {
  const saved = envelope.reads[name];
  if (typeof saved !== "object" || saved === null) {
    return null;
  }
  const { savedAt } = saved;
  if (typeof savedAt !== "number" || !Number.isFinite(savedAt)) {
    return null;
  }
  if (savedAt > now + CLOCK_SKEW_MS || now - savedAt > MAX_AGE_MS) {
    return null;
  }
  const schema: ContractSchema<unknown> = readOf(name).schema;
  const parsed = parseResponse(schema, saved.data);
  return parsed.success ? { savedAt, data: parsed.data } : null;
}

/**
 * Each read parsed as a live answer is, or null when any required read is missing, too old or out
 * of step. An optional read that is not usable is left out alone.
 */
function usableReads(
  envelope: Envelope,
  now: number,
): Map<ReadName, { savedAt: number; data: unknown }> | null {
  const out = new Map<ReadName, { savedAt: number; data: unknown }>();
  for (const name of [...READ_NAMES, ...Object.keys(envelope.reads).filter(isGroupName)]) {
    const read = usableRead(envelope, name, now);
    if (read) {
      out.set(name, read);
    } else if (!isOptional(name)) {
      return null;
    }
  }
  return out;
}

function parseEnvelope(text: string): Envelope | null {
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== "object" || value === null) {
      return null;
    }
    const { format, seenAt, reads } = value as {
      format?: unknown;
      seenAt?: unknown;
      reads?: unknown;
    };
    if (format !== CACHE_FORMAT || typeof reads !== "object" || reads === null) {
      return null;
    }
    if (typeof seenAt !== "number" || !Number.isFinite(seenAt)) {
      return null;
    }
    return { format, seenAt, reads };
  } catch {
    return null;
  }
}

export function createOfflineCache(deps: {
  store: CacheStore;
  now(): number;
  /**
   * The signed-in person, hashed (`Session.cacheOwner`): null turns the cache off and drops the
   * file; `OWNER_UNAVAILABLE` (the store could not be read now) leaves the file alone.
   */
  owner(): Promise<CacheOwner>;
}): OfflineCache {
  /** Bumped by every wipe: a save planned before it is dropped. */
  let generation = 0;
  /** The latest time seen, from the file and from the clock since. */
  let highWater = 0;

  /** The time to judge age by, or null when the clock was turned back past the latest seen. */
  function trustedNow(): number | null {
    const now = deps.now();
    if (now < highWater - CLOCK_SKEW_MS) {
      return null;
    }
    highWater = Math.max(highWater, now);
    return highWater;
  }

  async function restore(
    queryClient: QueryClient,
    stillWanted: () => boolean = () => true,
  ): Promise<SavedFigures | null> {
    const startedAt = generation;
    const owner = await deps.owner();
    // The store could not say whose it is right now: keep the file for a later start.
    if (owner === OWNER_UNAVAILABLE) {
      return null;
    }
    if (!owner) {
      // Nobody to seal for: whatever is there can never be shown.
      await forget();
      return null;
    }
    const text = await deps.store.read(owner);
    if (!text || startedAt !== generation) {
      return null;
    }
    const envelope = parseEnvelope(text);
    if (envelope) {
      highWater = Math.max(highWater, envelope.seenAt);
    }
    const now = envelope ? trustedNow() : null;
    const reads = envelope && now !== null ? usableReads(envelope, now) : null;
    if (!envelope || !reads) {
      // Too old (or the clock turned back), from another format, or no longer parsing: it will
      // never be shown, so it goes, and the latest time seen starts again from the clock.
      await forget();
      return null;
    }
    // Asked again right before the figures go in, with no await after: a sign-out (or a session
    // end) that began while the file was read already cleared the query cache, and nothing may
    // be put back into it.
    if (startedAt !== generation || !stillWanted()) {
      return null;
    }
    let oldest = Number.POSITIVE_INFINITY;
    for (const [name, { savedAt, data }] of reads) {
      const key = readOf(name).key;
      const live = queryClient.getQueryState(key);
      // An optional read's time stays its own (its query's `dataUpdatedAt`): only its page judges
      // it, so an old plan never ages, or wipes, the figures every other screen shows.
      const counts = !isOptional(name);
      // A fresher answer is already in memory: keep it, and its own time.
      if (live?.data !== undefined) {
        oldest = counts ? Math.min(oldest, live.dataUpdatedAt) : oldest;
        continue;
      }
      queryClient.setQueryData(key, data, { updatedAt: savedAt });
      oldest = counts ? Math.min(oldest, savedAt) : oldest;
    }
    // The latest time seen goes back into the file, so a clock turned back before the next start
    // is caught then. The store runs this before any later wipe.
    try {
      // Only what was usable goes back, as parsed: an optional read that was skipped (too old, or no
      // longer parsing) leaves the file, and nothing a read's schema drops is ever kept.
      const kept: Envelope["reads"] = Object.fromEntries(reads);
      await deps.store.write(
        JSON.stringify({ ...envelope, seenAt: highWater, reads: kept }),
        owner,
      );
    } catch {
      // A locked or full store: the time in memory still guards this run.
    }
    return { savedAt: oldest };
  }

  function isFresh(savedAt: number): boolean {
    const now = trustedNow();
    return now !== null && now - savedAt <= MAX_AGE_MS;
  }

  function watch(queryClient: QueryClient, canSave: () => boolean): () => void {
    let saving = false;
    let again = false;
    /** The wipe count when the latest save was asked for: a wipe since then drops it. */
    let askedAt = generation;

    async function save() {
      if (saving) {
        again = true;
        return;
      }
      saving = true;
      try {
        do {
          again = false;
          if (!canSave()) {
            return;
          }
          const planned = askedAt;
          const reads: Envelope["reads"] = {};
          for (const name of [...READ_NAMES, ...heldGroups(queryClient)]) {
            const state = queryClient.getQueryState(readOf(name).key);
            if (state?.status !== "success" || state.data === undefined) {
              continue;
            }
            if (deps.now() - state.dataUpdatedAt > MAX_AGE_MS) {
              // A group is held for as long as the app is open. Too old to put back, too old to keep.
              continue;
            }
            // Through the read's own schema first: a value set by hand (`setQueryData`) is sealed
            // only as the schema keeps it (a plan never with `userId`), and one it refuses is left
            // out of the file.
            const schema: ContractSchema<unknown> = readOf(name).schema;
            // A list is sealed as Flump sent it, without the rows only this phone has.
            const read: unknown = state.data;
            const sent: unknown = Array.isArray(read)
              ? read.filter((row: unknown) => !isPhoneOnlyRow(row))
              : read;
            const parsed = parseResponse(schema, sent);
            if (parsed.success) {
              reads[name] = { savedAt: state.dataUpdatedAt, data: parsed.data };
            }
          }
          if (Object.keys(reads).length === 0 || planned !== generation) {
            return;
          }
          try {
            const owner = await deps.owner();
            if (typeof owner !== "string" || !owner) {
              return;
            }
            if (planned !== generation || !canSave()) {
              return;
            }
            const seenAt = Math.max(highWater, deps.now());
            highWater = seenAt;
            await deps.store.write(JSON.stringify({ format: CACHE_FORMAT, seenAt, reads }), owner);
          } catch {
            // The store is locked or full: the next successful read tries again.
          }
        } while (again);
      } finally {
        saving = false;
      }
    }

    return queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "success") {
        return;
      }
      // A value set by hand (`setQueryData`: the restore itself, a write's answer) is not a read.
      if (event.action.manual) {
        return;
      }
      if (!isCachedKey(event.query.queryKey)) {
        return;
      }
      askedAt = generation;
      void save();
    });
  }

  /**
   * The file and its key go, and the latest time seen starts again from the clock: with no file
   * there is nothing left to guard, and a clock once set ahead then corrected must not keep
   * offline reading off until the real date passes the wrong one.
   */
  async function forget() {
    highWater = deps.now();
    try {
      await deps.store.wipe();
    } catch {
      // `CacheStore.wipe` never throws; a stand-in might.
    }
  }

  async function wipe() {
    generation += 1;
    await forget();
  }

  return { restore, watch, isFresh, wipe };
}
