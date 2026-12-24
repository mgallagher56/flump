/**
 * Setup's writes (E12 S15, plan 9.10i), as web's `useFinishOnboarding` and `useSaveAndExit`, on the
 * same `/v1` routes:
 *
 * - Finish: `PATCH /user-profile` with the engine's `onboardingProfileUpdate` and the sections
 *   (`enabledPages`, `dashboardWidgets`), then every page of `GET /accounts` and
 *   `GET /budget-entries` so a retry
 *   (or a run after a lost answer) skips what an earlier attempt created
 *   or an import already added (`heldSeedKeys`), then the engine's seed jobs
 *   (`buildOnboardingSeedJobs`), each `POST` with an idempotency key kept for the screen's life, and
 *   only when every job saved, `PATCH /user-profile { onboardingCompleted: true }`. A failed lookup
 *   stops there: nothing is created on a guess.
 * - Save and exit: `PATCH /user-profile` with the engine's `draftFromValues`, never
 *   `onboardingCompleted`.
 *
 * What is saved is the engine's: nothing here builds a figure or a payload of its own.
 */
import { BackendError, MAX_PAGES } from "@flump/api-client";
import type { ApiClient, ContractSchema } from "@flump/api-client";
import { setupPagesToSave, setupSectionsToSave, usesUkRules } from "@flump/api-contract";
import type { EnabledKey, SettingsSwitchKey, UpdateProfileRequest } from "@flump/api-contract";
import { splitClosedAccounts } from "@flump/finance-engine/accounts";
import {
  answersFromAccounts,
  buildOnboardingSeedJobs,
  heldSeedKeys,
  inferModules,
  isHomeAccount,
  leftOutAsAnswers,
  leftOutProfileUpdate,
  leftOutTakeHome,
  onboardingProfileUpdate,
} from "@flump/finance-engine/onboarding";
import type {
  LeftOutValues,
  OnboardingProfilePatch,
  OnboardingSeedJob,
  OnboardingSummary,
  OnboardingValues,
} from "@flump/finance-engine/onboarding";
import { useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { useCallback, useMemo, useRef } from "react";
import { introsSeenWith } from "../features/intro/introProfile";
import { postAccount, postMortgageWithProperty } from "./accountWrites";
import { useApi } from "./ApiProvider";
import { AppBudgetEntryList, createBudgetEntry } from "./budget";
import { AppAccountList } from "./checkIn";
import { parseOnboardingProfile, patchProfile } from "./profile";
import type { AppProfile } from "./profile";
import { queryKeys } from "./queryKeys";
import { writeAnswer } from "./writeAnswer";

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

/**
 * Every page of a list, following `X-Next-Cursor` as web's `apiFetchAll`: an earlier attempt's rows
 * may be past the first page. A failed page throws, so nothing is created on a partial list.
 */
async function fetchAll<T>(
  client: ApiClient,
  path: string,
  schema: ContractSchema<Array<T>>,
  query: Record<string, string> = {},
): Promise<Array<T>> {
  const rows: Array<T> = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const result: { data: Array<T>; nextCursor: string | null } = await client.requestPage(path, {
      schema,
      query: cursor ? { ...query, cursor } : query,
    });
    rows.push(...result.data);
    cursor = result.nextCursor;
    if (!cursor) {
      return rows;
    }
  }
  throw new BackendError("bad-response", path);
}

const isConflict = (error: unknown) => error instanceof BackendError && error.status === 412;

/**
 * A 412 means the profile changed since it was read (a lost answer, or another device): read it
 * again, as `useSaveProfile` does, so the next try sends the new version and a finished person is
 * sent home.
 */
async function refreshOnConflict(queryClient: QueryClient, error: unknown): Promise<void> {
  if (isConflict(error)) {
    await queryClient
      .invalidateQueries({ queryKey: queryKeys.userProfile() })
      .catch(() => undefined);
  }
}

/** What a retry of Finish keeps from the attempts before it, for the screen's life. */
export interface FinishMemory {
  /** Jobs already saved (`account:<name>`, `entry:<name>`), from this screen or found saved. */
  seeded: Set<string>;
  /** One idempotency key per job, the same on every retry. */
  keys: Map<string, string>;
}

export function newFinishMemory(): FinishMemory {
  return { seeded: new Set(), keys: new Map() };
}

/**
 * How Finish ended. `saved`: everything, `onboardingCompleted` included. `failed`: something did
 * not save; `profileSaved` says whether the answers are on the account already (web's partial).
 */
export type FinishResult = { status: "saved" } | { status: "failed"; profileSaved: boolean };

export interface FinishInput {
  values: OnboardingValues;
  summary: OnboardingSummary;
  modules: ReadonlyArray<EnabledKey>;
  /**
   * False while Budget is not open to this person yet (rollout flags): then no budget entry is
   * made, since no page could show it. The values already leave out other closed areas' answers.
   */
  budgetOpen?: boolean;
  /** Whether Home could be seen before set-up (`hadHomeBeforeSetup`), so a section may be hidden. */
  sawHome?: boolean;
}

const keyFor = (memory: FinishMemory, name: string, make: () => string): string => {
  const existing = memory.keys.get(name);
  if (existing) {
    return existing;
  }
  const created = make();
  memory.keys.set(name, created);
  return created;
};

function writeProfile(queryClient: QueryClient, saved: AppProfile): Promise<void> {
  return writeAnswer<AppProfile | null>(queryClient, queryKeys.userProfile(), (previous) => ({
    ...(previous ?? {}),
    ...saved,
  }));
}

/** The engine's patch as the contract's PATCH body (its `employmentType` union is the same). */
const asUpdate = (patch: OnboardingProfilePatch): UpdateProfileRequest => patch;

/**
 * One seed job, skipping what is already saved, as web's: the mortgage and its home in one call,
 * or only the missing one when an earlier attempt saved the other (by name, or any Property).
 */
async function runJob(
  client: ApiClient,
  job: OnboardingSeedJob,
  memory: FinishMemory,
  hasProperty: boolean,
  makeKey: () => string,
): Promise<void> {
  if (!job.enabled) {
    return;
  }
  if (job.endpoint === "/accounts/mortgage-with-property") {
    const mortgageSaved = memory.seeded.has(job.key);
    if (mortgageSaved && hasProperty) {
      return;
    }
    if (mortgageSaved) {
      const homeOnly = {
        ...job.payload.property,
        type: "Property",
        accountSubtype: "home",
        isCurrent: true,
      };
      await postAccount(client, homeOnly, keyFor(memory, `${job.key}:home`, makeKey));
    } else if (hasProperty) {
      const mortgageOnly = { ...job.payload.mortgage, type: "Mortgage" };
      await postAccount(client, mortgageOnly, keyFor(memory, `${job.key}:mortgage`, makeKey));
    } else {
      await postMortgageWithProperty(client, job.payload, keyFor(memory, job.key, makeKey));
    }
    memory.seeded.add(job.key);
    return;
  }
  if (memory.seeded.has(job.key)) {
    return;
  }
  if (hasProperty && job.endpoint === "/accounts" && job.payload.type === "Property") {
    return;
  }
  if (job.endpoint === "/accounts") {
    await postAccount(client, job.payload, keyFor(memory, job.key, makeKey));
  } else {
    await createBudgetEntry(client, job.payload, keyFor(memory, job.key, makeKey));
  }
  memory.seeded.add(job.key);
}

/** Finish, as web's `useFinishOnboarding.finish`. Never throws. */
export async function finishOnboarding(
  api: ApiClient | null,
  queryClient: QueryClient,
  { values, summary, modules, budgetOpen = true, sawHome = false }: FinishInput,
  memory: FinishMemory,
  makeKey: () => string = () => Crypto.randomUUID(),
): Promise<FinishResult> {
  let profileSaved = false;
  try {
    const current = queryClient.getQueryData<AppProfile | null>(queryKeys.userProfile());
    // Balances (cash, pension pot, cards, mortgage) are saved as account rows below, not here.
    const saved = await patchProfile(
      api,
      {
        ...asUpdate(
          onboardingProfileUpdate(values, summary, {
            firstRun: !current?.onboardingCompleted,
            ukRules: usesUkRules(current?.country),
          }),
        ),
        enabledPages: [...modules],
        // Less any section the person had hidden while Home was open before set-up (web's).
        // No dashboardWidgetOrder: the section order is the person's own.
        dashboardWidgets: setupSectionsToSave(modules, current, sawHome),
      },
      current?.updatedAt,
    );
    profileSaved = true;
    await writeProfile(queryClient, saved);

    const client = need(api);
    const [everyAccount, entries] = await Promise.all([
      fetchAll(client, "/accounts", AppAccountList, { details: "none" }),
      fetchAll(client, "/budget-entries", AppBudgetEntryList),
    ]);
    // A closed account is no longer held: its name or its home never stands in for today's.
    const accounts = splitClosedAccounts(everyAccount).open;
    // Any saved property but a buy-to-let one is the home, whatever it is called.
    const hasProperty = accounts.some(isHomeAccount);

    const jobs = buildOnboardingSeedJobs({
      cash: values.cashSavings ?? 0,
      pensionPot: values.pensionPot ?? 0,
      mortgageBalance: values.mortgageBalance ?? 0,
      propertyValue: values.propertyValue ?? 0,
      unsecuredDebt: values.unsecuredDebt ?? 0,
      monthlyTakeHome: summary.monthlyTakeHome,
      housingStatus: values.housingStatus,
      monthlyHousing: summary.monthlyHousing,
      otherOutgoings: summary.otherOutgoings,
    });
    // What an earlier attempt saved, or an import already added, is not added again (web's).
    for (const key of heldSeedKeys(jobs, accounts, entries)) {
      memory.seeded.add(key);
    }
    // Every job runs even if one fails, so a retry only repeats what is missing.
    const results = await Promise.allSettled(
      jobs
        .filter((job) => budgetOpen || job.endpoint !== "/budget-entries")
        .map((job) => runJob(client, job, memory, hasProperty, makeKey)),
    );
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.accountDetails() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.budgetEntries() }),
    ]).catch(() => undefined);
    if (results.some((result) => result.status === "rejected")) {
      return { status: "failed", profileSaved };
    }

    // Only now is setup finished: a failed job leaves the flag false, so the person stays here.
    const completed = await patchProfile(api, { onboardingCompleted: true }, saved.updatedAt);
    await writeProfile(queryClient, completed);
    return { status: "saved" };
  } catch (error) {
    await refreshOnConflict(queryClient, error);
    return { status: "failed", profileSaved };
  }
}

export interface FinishAfterFileInput {
  typed: LeftOutValues;
  budgetOpen: boolean;
  picked: ReadonlyArray<SettingsSwitchKey>;
  sawHome: boolean;
}

export async function finishAfterFile(
  api: ApiClient | null,
  queryClient: QueryClient,
  { typed, budgetOpen, picked, sawHome }: FinishAfterFileInput,
  memory: FinishMemory,
  makeKey: () => string = () => Crypto.randomUUID(),
): Promise<FinishResult> {
  let profileSaved = false;
  try {
    const client = need(api);
    const [everyAccount, entries] = await Promise.all([
      fetchAll(client, "/accounts", AppAccountList, { details: "none" }),
      fetchAll(client, "/budget-entries", AppBudgetEntryList),
    ]);
    const accounts = splitClosedAccounts(everyAccount).open;
    const current = queryClient.getQueryData<AppProfile | null>(queryKeys.userProfile());
    const profile = parseOnboardingProfile(current);
    const ukRules = usesUkRules(profile?.country);
    const answers = leftOutAsAnswers(typed, ukRules);
    const modules = setupPagesToSave(
      inferModules(
        { ...answers, ...answersFromAccounts(accounts) },
        { hasRentalIncome: profile?.hasRentalIncome ?? false, country: profile?.country },
      ),
      picked,
    );
    const saved = await patchProfile(
      api,
      {
        ...asUpdate(leftOutProfileUpdate(typed, ukRules)),
        enabledPages: [...modules],
        dashboardWidgets: setupSectionsToSave(modules, current, sawHome),
      },
      current?.updatedAt,
    );
    profileSaved = true;
    await writeProfile(queryClient, saved);

    const monthlyTakeHome = leftOutTakeHome(typed, profile, { ukRules });
    if (budgetOpen && monthlyTakeHome > 0) {
      const jobs = buildOnboardingSeedJobs({
        cash: 0,
        pensionPot: 0,
        mortgageBalance: 0,
        propertyValue: 0,
        unsecuredDebt: 0,
        monthlyTakeHome,
        housingStatus: null,
        monthlyHousing: 0,
        otherOutgoings: 0,
      }).filter((job) => job.endpoint === "/budget-entries" && job.enabled);
      for (const key of heldSeedKeys(jobs, accounts, entries)) {
        memory.seeded.add(key);
      }
      for (const job of jobs) {
        await runJob(client, job, memory, false, makeKey);
      }
      await queryClient
        .invalidateQueries({ queryKey: queryKeys.budgetEntries() })
        .catch(() => undefined);
    }

    const completed = await patchProfile(api, { onboardingCompleted: true }, saved.updatedAt);
    await writeProfile(queryClient, completed);
    return { status: "saved" };
  } catch (error) {
    await refreshOnConflict(queryClient, error);
    return { status: "failed", profileSaved };
  }
}

/** "Save and exit", as web's `useSaveAndExit`: the draft and that set-up was left, never `onboardingCompleted`. */
export async function saveOnboardingDraft(
  api: ApiClient | null,
  queryClient: QueryClient,
  draft: UpdateProfileRequest,
): Promise<"saved" | "failed"> {
  try {
    const current = queryClient.getQueryData<AppProfile | null>(queryKeys.userProfile());
    const saved = await patchProfile(
      api,
      {
        ...draft,
        // An older backend sends no `introsSeen` and could not save it.
        ...(current?.introsSeen && { introsSeen: introsSeenWith(current, "setup") }),
      },
      current?.updatedAt,
    );
    await writeProfile(queryClient, saved);
    return "saved";
  } catch (error) {
    await refreshOnConflict(queryClient, error);
    return "failed";
  }
}

export interface OnboardingWrites {
  finish(input: FinishInput): Promise<FinishResult>;
  finishAfterFile(input: FinishAfterFileInput): Promise<FinishResult>;
  saveDraft(draft: UpdateProfileRequest): Promise<"saved" | "failed">;
}

/** Setup's two writes, with Finish's memory kept for the screen's life (web's refs). */
export function useOnboardingWrites(): OnboardingWrites {
  const api = useApi();
  const queryClient = useQueryClient();
  const memory = useRef<FinishMemory>(newFinishMemory());
  const finish = useCallback(
    (input: FinishInput) => finishOnboarding(api, queryClient, input, memory.current),
    [api, queryClient],
  );
  const afterFile = useCallback(
    (input: FinishAfterFileInput) => finishAfterFile(api, queryClient, input, memory.current),
    [api, queryClient],
  );
  const saveDraft = useCallback(
    (draft: UpdateProfileRequest) => saveOnboardingDraft(api, queryClient, draft),
    [api, queryClient],
  );
  return useMemo(
    () => ({ finish, finishAfterFile: afterFile, saveDraft }),
    [finish, afterFile, saveDraft],
  );
}
