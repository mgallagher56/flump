/**
 * The profile's one read and its one write (E12 S9, plan 9.10), the same `/v1` routes web uses:
 * `GET /user-profile`, cached under `queryKeys.userProfile` (the check-in, Home, More and Settings
 * all read this one query), and `PATCH /user-profile`. The body is parsed with the contract's
 * strict `UpdateProfileRequest` before it is sent; `If-Match` carries the version last read, as
 * web's `useUserProfile` sends it, so a profile changed somewhere else is not overwritten (412).
 */
import { BackendError } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import {
  etagFor,
  UpdateChecklistRequest,
  UpdateProfileRequest,
  UserEmailResponse,
  UserProfileResponse,
} from "@flump/api-contract";
import type { RetirementSavedData } from "@flump/finance-engine/retirement";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef } from "react";
import { useApi } from "./ApiProvider";
import { cannotReach, fieldValues, PROFILE_ROW, valuesReplaced } from "./outbox";
import type { EditFields, Outbox } from "./outbox";
import { useOutboxContext } from "./OutboxProvider";
import { queryKeys } from "./queryKeys";
import { writeAnswer } from "./writeAnswer";

/**
 * The profile fields the app reads, taken from the contract's own definitions, each allowed to be
 * absent, and other fields kept but ignored. Not the whole strict profile: a field added to or
 * dropped from the profile elsewhere (staging runs older than main) must not stop the app, as S2b's
 * account check reads no body for the same reason. An empty answer is a person with no profile yet.
 */
export const AppProfile = UserProfileResponse.pick({
  onboardingCompleted: true,
  setupChecklistCompletedSteps: true,
  setupChecklistDismissed: true,
  checkInDay: true,
  netWorthCountsProperty: true,
  netWorthCountsStudentLoan: true,
  firstName: true,
  lastName: true,
  email: true,
  // Decides whether the UK parts of the app show (`useUkRules`).
  country: true,
  enabledPages: true,
  dashboardWidgets: true,
  dashboardWidgetOrder: true,
  updatedAt: true,
  currency: true,
})
  .partial()
  .extend({
    // The contract defaults a missing phoneTabs to null; keep absent when omitted so {} stays {}.
    phoneTabs: UserProfileResponse.shape.phoneTabs.unwrap().optional(),
    // The same for the quick actions the plus menu shows: null is the defaults, absent stays absent.
    quickActions: UserProfileResponse.shape.quickActions.unwrap().optional(),
    // The intros seen (web and phone share them): an older backend that leaves it out reads as none.
    introsSeen: UserProfileResponse.shape.introsSeen.unwrap().optional(),
    // The parts of "Your year" the person hid (web and phone share them): absent stays absent.
    yourYearHidden: UserProfileResponse.shape.yourYearHidden.unwrap().optional(),
    yearStartMonth: UserProfileResponse.shape.yearStartMonth.unwrap().optional(),
    goalOrder: UserProfileResponse.shape.goalOrder.unwrap().optional(),
    homeDefaultCharts: UserProfileResponse.shape.homeDefaultCharts.unwrap().optional(),
    homeCharts: UserProfileResponse.shape.homeCharts.unwrap().optional(),
    // The pension choice: absent stays absent, so a profile with none saved reads as the app's
    // default (pensions left out) through netWorthBasisFromProfile, as on web.
    netWorthCountsPension: UserProfileResponse.shape.netWorthCountsPension.unwrap().optional(),
    // Clear view in place of Home (web and phone share it): an older backend that leaves it out is off.
    clearView: UserProfileResponse.shape.clearView.unwrap().optional(),
  })
  .loose();
export type AppProfile = ReturnType<typeof AppProfile.parse>;

/** The one fact More and the Making Tax Digital notice gate on (E12 S23 ruling 1). */
const EmploymentFact = UserProfileResponse.pick({ employmentType: true }).partial().loose();

/**
 * The profile's `employmentType` from the cached answer, or null when the profile is missing, the
 * value is null, or it is one this version cannot read (a newer backend's), so the item hides.
 */
export function profileEmploymentType(profile: unknown): string | null {
  const parsed = EmploymentFact.safeParse(profile ?? {});
  return parsed.success ? (parsed.data.employmentType ?? null) : null;
}

/**
 * The person's name as the sidebar's Profile row shows it: first and last name, trimmed,
 * or null when neither is set.
 */
export function profileFullName(
  profile:
    | { readonly firstName?: string | null; readonly lastName?: string | null }
    | null
    | undefined,
): string | null {
  const parts = [profile?.firstName?.trim(), profile?.lastName?.trim()].filter(
    (part): part is string => Boolean(part),
  );
  return parts.length > 0 ? parts.join(" ") : null;
}

/**
 * The Onboarding screen's facts (E12 S15): the saved profile fields onboarding hydrates from
 * when a person returns with "Save and exit" or opens setup again before finishing, each optional,
 * other fields ignored. Kept apart from `AppProfile` so a value only onboarding reads never stops
 * the rest of the app.
 */
const OnboardingProfile = AppProfile.extend(
  UserProfileResponse.pick({
    employmentType: true,
    annualSalary: true,
    monthlyTakeHome: true,
    taxRegion: true,
    birthYear: true,
    studentLoanPlans: true,
    pensionPercent: true,
    isSalarySacrifice: true,
    housingStatus: true,
    monthlyHousingCost: true,
    monthlyOtherOutgoings: true,
    // Finish switches the landlord section on for rental income (web's `pagesToSaveOnFinish`).
    hasRentalIncome: true,
  })
    .partial()
    .loose().shape,
).loose();
export type OnboardingProfile = ReturnType<typeof OnboardingProfile.parse>;

/** Onboarding's profile facts from the cached answer, or null when they do not parse. */
export function parseOnboardingProfile(profile: unknown): OnboardingProfile | null {
  const parsed = OnboardingProfile.safeParse(profile ?? {});
  return parsed.success ? parsed.data : null;
}

/**
 * The Pension screen's facts (E12 S12): the app's own pick and the salary, rates, method and the
 * facts the take-home what-if reads, each optional, other fields ignored. From the same cached
 * answer, so there is still one request; kept apart from `AppProfile`, as the Budget tab's
 * (`parseBudgetProfile`), so a value only these facts hold puts only the Pension screen out of step.
 */
const PensionFacts = UserProfileResponse.pick({
  annualSalary: true,
  pensionPercent: true,
  pensionEmployerPercent: true,
  isSalarySacrifice: true,
  isSalarySacrificeEmployerNi: true,
  employmentType: true,
  taxRegion: true,
  studentLoanPlans: true,
  // The take-home what-if (`takeHomeFacts`, by `profileFactsFromProfile`) also reads a typed
  // take-home.
  monthlyTakeHome: true,
})
  .partial()
  .loose();
/** The profile fields the Pension screen is worked out from: a change to one marks it. */
export const PENSION_PROFILE_FIELDS: ReadonlyArray<string> = Object.keys(PensionFacts.shape);
const PensionProfile = AppProfile.extend(PensionFacts.shape).loose();
export type PensionProfile = ReturnType<typeof PensionProfile.parse>;

/** The Pension screen's profile facts from the cached answer, or null when they do not parse. */
export function parsePensionProfile(profile: unknown): PensionProfile | null {
  const parsed = PensionProfile.safeParse(profile ?? {});
  return parsed.success ? parsed.data : null;
}

/**
 * The Retirement screen's facts (E12 S21): the Pension screen's, with the year of birth and the
 * housing the plan reads (as web's `retirementArgsFromRows`), each optional. Kept apart, as
 * `PensionProfile` is, so a value only these facts hold puts only the Retirement screen out of step.
 */
/**
 * The profile fields the engine's retirement estimate reads (`RetirementSavedData`): checked
 * against that input, so a field the engine starts or stops reading fails the type check here.
 */
const RETIREMENT_INPUTS = {
  birthYear: true,
  housingStatus: true,
  monthlyHousingCost: true,
  employmentType: true,
  annualSalary: true,
  pensionPercent: true,
  pensionEmployerPercent: true,
  isSalarySacrifice: true,
  isSalarySacrificeEmployerNi: true,
  taxRegion: true,
} as const satisfies Record<keyof NonNullable<RetirementSavedData["userProfile"]>, true>;
const RetirementFacts = UserProfileResponse.pick(RETIREMENT_INPUTS).partial().loose();
/** The profile fields the Retirement screen is worked out from: a change to one marks it. */
export const RETIREMENT_PROFILE_FIELDS: ReadonlyArray<string> = Object.keys(RETIREMENT_INPUTS);
const RetirementProfile = PensionProfile.extend(RetirementFacts.shape).loose();
export type RetirementProfile = ReturnType<typeof RetirementProfile.parse>;

/** The Retirement screen's profile facts from the cached answer, or null when they do not parse. */
export function parseRetirementProfile(profile: unknown): RetirementProfile | null {
  const parsed = RetirementProfile.safeParse(profile ?? {});
  return parsed.success ? parsed.data : null;
}

/**
 * The Profile screen's money basics (pay, tax region, year of birth and partner mode) and picture, each
 * optional and other fields ignored so a new field never stops the Profile screen.
 */
const ProfileSummary = AppProfile.extend(
  UserProfileResponse.pick({
    annualSalary: true,
    monthlyTakeHome: true,
    taxRegion: true,
    birthYear: true,
    partnerMode: true,
    avatarUrl: true,
  })
    .partial()
    .extend({
      // The contract defaults a missing partner mode to off; Profile shows it as Not set instead.
      partnerMode: UserProfileResponse.shape.partnerMode.unwrap().optional(),
    })
    .loose().shape,
).loose();
export type ProfileSummary = ReturnType<typeof ProfileSummary.parse>;

/** The Profile screen's money basics from the cached answer, or null when they do not parse. */
export function parseProfileSummary(profile: unknown): ProfileSummary | null {
  const parsed = ProfileSummary.safeParse(profile ?? {});
  return parsed.success ? parsed.data : null;
}

/** What a save may change: the contract's PATCH body. */
export type ProfileUpdate = Omit<UpdateProfileRequest, "homeCharts"> & {
  /** Kinds of chart a newer Flump added are sent back as they were read. */
  homeCharts?: Array<unknown> | null;
};

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

/** `GET /user-profile`. Null when the backend answers with no profile (not set up yet). */
export async function fetchProfile(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<AppProfile | null> {
  // A query's data cannot be undefined, so no body is null.
  return (
    (await need(api).request("/user-profile", { schema: AppProfile, allowEmpty: true, signal })) ??
    null
  );
}

/** Web's `versionEtag`: the `If-Match` for a version, or none when it is missing or not a date. */
export function ifMatchFor(updatedAt: string | null | undefined): string | undefined {
  if (typeof updatedAt !== "string" || Number.isNaN(Date.parse(updatedAt))) {
    return undefined;
  }
  return etagFor(updatedAt);
}

/**
 * `PATCH /user-profile`. Throws before sending a body the contract refuses, or a BackendError. The
 * charts on Home are left for the backend to check: it may know kinds this app does not, and they
 * go back with the rest of the list. `letGo` says the person has signed out since, so a second try
 * is not sent.
 */
export async function patchProfile(
  api: ApiClient | null,
  update: ProfileUpdate,
  updatedAt: string | null | undefined,
  letGo: () => boolean = () => false,
): Promise<AppProfile> {
  const { homeCharts, ...known } = update;
  const body: ProfileUpdate = {
    ...UpdateProfileRequest.parse(known),
    ...(homeCharts !== undefined && { homeCharts }),
  };
  const ifMatch = ifMatchFor(updatedAt);
  const send = (sent: ProfileUpdate) =>
    need(api).request("/user-profile", {
      method: "PATCH",
      body: sent,
      schema: AppProfile,
      ...(ifMatch && { ifMatch }),
    });
  try {
    return await send(body);
  } catch (error) {
    // The month was checked against a pay history that has changed since, or was never read. The
    // pay still saves, from this month, and Income shows that month to change.
    const { payPaidFrom, ...rest } = body;
    const tooEarly = error instanceof BackendError && error.code === "pay_month_too_early";
    if (payPaidFrom && tooEarly && !letGo()) {
      return send(rest);
    }
    throw error;
  }
}

/** The one profile query. `enabled: false` (restored offline) sends nothing. */
export function useProfile({ enabled = true }: { enabled?: boolean } = {}) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.userProfile(),
    queryFn: ({ signal }) => fetchProfile(api, signal),
    enabled,
  });
}

/**
 * `GET /user-profile/email`: resolves the sign-in email on demand for Profile and Settings >
 * Security.
 * Never cached offline (`CACHED_READS`).
 */
export async function fetchUserEmail(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<string | null> {
  const result = await need(api).request("/user-profile/email", {
    schema: UserEmailResponse,
    signal,
  });
  return result.email;
}

/** The account email query, read through `useAccountEmail`. `enabled: false` (offline) sends nothing. */
export function useUserEmail({ enabled = true }: { enabled?: boolean } = {}) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.userEmail(),
    queryFn: ({ signal }) => fetchUserEmail(api, signal),
    enabled,
  });
}

/**
 * The email the person signs in with, for Profile and Security: the read above, else the one the
 * profile carries. `loading` is true only while neither has answered; offline nothing is read.
 */
export function useAccountEmail({ enabled = true }: { enabled?: boolean } = {}): {
  email: string | null;
  loading: boolean;
} {
  const profile = useProfile({ enabled });
  const userEmail = useUserEmail({ enabled });
  const email = userEmail.data || profile.data?.email || null;
  return { email, loading: enabled && !email && (userEmail.isPending || profile.isPending) };
}

/**
 * Two changes of pay kept on the phone go as one. When the first said when it began and the second
 * put right its amount, the month still stands and nothing Flump holds was a mistake; Flump takes
 * only one of the two. (The other way round they stay two: `apart` in outboxKinds.ts.)
 */
function withOnePayNote(body: ProfileUpdate): ProfileUpdate {
  const { payCorrection, ...rest } = body;
  return payCorrection === undefined || (payCorrection && rest.payPaidFrom === undefined)
    ? body
    : rest;
}

/**
 * A change as Flump is sent it. How often pay arrives is two fields, kept and compared together, so
 * pay twice a month saved elsewhere is seen; "not twice a month" is left out where it was not twice
 * a month before, since it says nothing new and an older backend knows no such field. A frequency
 * kept by an older app without the second field says so over twice a month, which Flump would
 * otherwise keep.
 */
export function profileBody(
  change: ProfileUpdate,
  replaced: EditFields | null | undefined,
): ProfileUpdate {
  const body = withOnePayNote(change);
  if (replaced?.paidTwiceAMonth === true) {
    return body.payFrequency !== undefined && body.paidTwiceAMonth === undefined
      ? { ...body, paidTwiceAMonth: false }
      : body;
  }
  if (body.paidTwiceAMonth !== false) {
    return body;
  }
  const { paidTwiceAMonth: _said, ...rest } = body;
  return rest;
}

/**
 * How a save ended: saved (Flump has it, and the answer is in the query), kept (kept on the phone
 * and shown, to send when Flump answers: offline, or Flump could not be reached), conflict (changed
 * somewhere else: nothing saved, the profile read again) or failed (nothing changed).
 */
type SaveResult = "saved" | "kept" | "conflict" | "failed";
export type SaveProfile = (
  update: ProfileUpdate,
  options?: { online?: boolean; onFailed?: (error: unknown) => void },
) => Promise<SaveResult>;

export async function profileLanded(
  queryClient: QueryClient,
  saved: AppProfile,
  movesRetirement: boolean,
): Promise<void> {
  await writeAnswer<AppProfile | null>(queryClient, queryKeys.userProfile(), (previous) => ({
    ...(previous ?? {}),
    ...saved,
  }));
  if (movesRetirement) {
    queryClient
      .invalidateQueries({ queryKey: queryKeys.householdRetirement() })
      .catch(() => undefined);
  }
}

const isConflict = (error: unknown) => error instanceof BackendError && error.status === 412;

/**
 * Whether the person's profile is still in memory. It goes as they sign out, before the pages they
 * had open are taken away, so a page saving on the way out asks this first.
 */
export function useProfileHeld(): () => boolean {
  const queryClient = useQueryClient();
  return useCallback(
    () => queryClient.getQueryData(queryKeys.userProfile()) !== undefined,
    [queryClient],
  );
}

/**
 * Saves profile fields, one save at a time and in order, so each sends the version the one before
 * it returned and two quick changes never read as a change made somewhere else (as web's queue).
 * The answer is written into the profile query, so every screen reading it follows at once. A save
 * the person signed out during is let go: nothing more is sent, kept or written, as what is in
 * memory next is the next person's.
 */
export function useSaveProfile(): SaveProfile {
  const api = useApi();
  const queryClient = useQueryClient();
  const outbox = useOutboxContext();
  const later = outbox?.offline ? outbox.outbox : null;
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  return useCallback<SaveProfile>(
    (update, { online = false, onFailed } = {}) => {
      const key = queryKeys.userProfile();
      const cache = queryClient.getQueryCache();
      const asked = cache.find({ queryKey: key });
      // Signing out drops the query; the next person's profile is a new one.
      const signedOut = () => asked !== undefined && cache.find({ queryKey: key }) !== asked;
      const run = async (): Promise<SaveResult> => {
        if (signedOut()) {
          return "failed";
        }
        if (online && outbox?.outbox.waitsFor(PROFILE_ROW)) {
          await outbox.outbox.flush();
          if (signedOut()) {
            return "failed";
          }
        }
        if (online && (later || outbox?.outbox.waitsFor(PROFILE_ROW))) {
          return "failed";
        }
        const current = queryClient.getQueryData<AppProfile | null>(key);
        // Offline, or with a change to the profile still waiting: kept on the phone (11 December
        // 2026), shown at once, and sent in turn when Flump answers, never overtaking.
        const waiting = later ?? (outbox?.outbox.waitsFor(PROFILE_ROW) ? outbox.outbox : null);
        // Kept with the version read, so a change whose answer was lost merges as already there.
        const keep = async (into: Outbox): Promise<SaveResult> => {
          const parsed = UpdateProfileRequest.safeParse(update);
          if (!parsed.success) {
            return "failed";
          }
          try {
            await into.update({
              kind: "profile.update",
              target: PROFILE_ROW,
              body: parsed.data,
              // A profile read before Flump had the tax pot's choice has it off, never unknown.
              base: valuesReplaced(
                { taxPotPaymentsOnAccount: false, ...fieldValues(current) },
                parsed.data,
              ),
              version: current?.updatedAt ?? null,
            });
          } catch {
            return "failed";
          }
          return "kept";
        };
        if (waiting) {
          const result = await keep(waiting);
          if (result === "kept" && !later) {
            void waiting.flush();
          }
          return result;
        }
        try {
          const saved = await patchProfile(
            api,
            profileBody(update, fieldValues(current)),
            current?.updatedAt,
            signedOut,
          );
          if (signedOut()) {
            return "failed";
          }
          // Fields an older backend leaves out of its answer keep what was read.
          await profileLanded(
            queryClient,
            saved,
            Object.keys(update).some((field) => RETIREMENT_PROFILE_FIELDS.includes(field)),
          );
          return "saved";
        } catch (error) {
          if (signedOut()) {
            return "failed";
          }
          // Flump could not be reached (the network may be up): kept to send when it answers.
          if (!online && outbox && cannotReach(error)) {
            return keep(outbox.outbox);
          }
          if (!isConflict(error)) {
            onFailed?.(error);
            return "failed";
          }
          // The saved profile is read again, so the control shows it and the next save sends it.
          await queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined);
          return "conflict";
        }
      };
      const result = queue.current.then(run, run);
      queue.current = result.catch(() => undefined);
      return result;
    },
    [api, later, outbox, queryClient],
  );
}

/** `PATCH /user-profile/checklist`: marks a checklist step or dismisses the checklist (no If-Match). */
export async function patchChecklist(
  api: ApiClient | null,
  update: UpdateChecklistRequest,
): Promise<AppProfile> {
  const body = UpdateChecklistRequest.parse(update);
  return need(api).request("/user-profile/checklist", {
    method: "PATCH",
    body,
    schema: AppProfile,
  });
}

export interface ChecklistMutations {
  markStep: (step: string, completed: boolean) => Promise<void>;
  dismiss: () => Promise<void>;
}

/**
 * Checklist step and dismiss writes for Home and the Budget wizard (E12 S15), writing the
 * updated profile straight into the one profile query.
 */
export function useChecklistMutations(): ChecklistMutations {
  const api = useApi();
  const queryClient = useQueryClient();
  const key = queryKeys.userProfile();
  const apply = useCallback(
    async (update: UpdateChecklistRequest): Promise<void> => {
      const saved = await patchChecklist(api, update);
      await writeAnswer<AppProfile | null>(queryClient, key, (previous) => ({
        ...(previous ?? {}),
        ...saved,
      }));
    },
    [api, key, queryClient],
  );
  return useMemo(
    () => ({
      markStep: (step: string, completed: boolean) => apply({ step, completed }),
      dismiss: () => apply({ dismissed: true }),
    }),
    [apply],
  );
}
