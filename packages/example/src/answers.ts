/**
 * What the `/v1` reads answer for an example: the whole app runs on these with nothing sent to
 * Flump. Each body is parsed with its contract schema as it is built.
 */
import {
  AccountDetailListResponse,
  AccountGoalListResponse,
  AccountListResponse,
  AI_DATA_SETS,
  AiDataAccessResponse,
  CheckInRemindersResponse,
  EntitlementsResponse,
  FeatureListResponse,
  HouseholdResponse,
  ImportBatchListResponse,
  McpConnectionListResponse,
  NewsEmailsResponse,
  PayHistoryListResponse,
  PayHoursListResponse,
  PlusSharingResponse,
  SnapshotCheckInsResponse,
  UserEmailResponse,
  WorkTimerResponse,
} from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import type { ExampleId } from "@flump/copy/example";
import { EXAMPLE_AI_APP } from "@flump/copy/example";
import {
  calculateNewStatePensionAnnual,
  getUkCalendarDate,
  takeHomeTaxYearOn,
} from "@flump/finance-engine";
import {
  EXAMPLE_PEOPLE,
  exampleAccounts,
  exampleBudget,
  householdFacts,
  pagesOn,
} from "./people.js";
import { savedBudget, savedProfile, savedRetirementPlan, savedStore } from "./savedFigures.js";

/**
 * The areas an example has figures for. An area open to everyone but not listed stays closed in an
 * example, so a new one never shows there empty: add it with its answers.
 */
const EXAMPLE_AREAS: ReadonlySet<FeatureKey> = new Set([
  "pay",
  "budget",
  "checkIn",
  "calculators",
  "savings",
  "savingsGoals",
  "accountsList",
  "netWorthHistory",
  "debt",
  "mortgage",
  "mortgageEstimates",
  "pension",
  "retirement",
  "connectAi",
  "allowances",
  "breathingRoomTarget",
  "plus",
]);

/** Always the same id for the same row, so a page that is open keeps its place on a new read. */
function idsOf(id: ExampleId): () => string {
  const person = Object.keys(EXAMPLE_PEOPLE).indexOf(id) + 1;
  let count = 0;
  return () => {
    count += 1;
    return `e0000000-0000-4000-8000-${String(person).padStart(2, "0")}${String(count).padStart(10, "0")}`;
  };
}

/** Each read's body by its path. `open` holds the areas open to everyone; `now` dates the history. */
export function exampleAnswers(
  id: ExampleId,
  { now, open }: { now: Date; open: ReadonlyArray<FeatureKey> },
): ReadonlyMap<string, unknown> {
  const person = EXAMPLE_PEOPLE[id];
  const { household } = person;
  const userId = `example-${id}`;
  const newId = idsOf(id);
  const at = now.toISOString();
  const store = savedStore(userId, now, newId, exampleAccounts(person));
  const savings = store.accounts.find((account) => account.type === "Saving");
  const thisYear = Number(getUkCalendarDate(now).slice(0, 4));
  const bodies = {
    "/features": FeatureListResponse.parse({
      features: open.filter((key) => EXAMPLE_AREAS.has(key)),
    }),
    "/user-profile": savedProfile(userId, now, newId, {
      ...householdFacts(household),
      birthYear: thisYear - person.age,
      enabledPages: pagesOn(person),
      setupChecklistDismissed: true,
      introsSeen: ["tour", "setup", "tax", "mortgage", "landlord", "invoicing"],
    }),
    "/user-profile/email": UserEmailResponse.parse({ email: null }),
    "/user-profile/pay-history": PayHistoryListResponse.parse({ entries: [] }),
    "/user-profile/pay-hours": PayHoursListResponse.parse({ entries: [], loggedHoursAWeek: null }),
    "/accounts": AccountListResponse.parse(store.accounts),
    "/account-details": AccountDetailListResponse.parse(store.details),
    "/account-goals": AccountGoalListResponse.parse({
      goals: savings
        ? [
            {
              id: newId(),
              accountId: savings.id,
              ...person.goal,
              targetDate: null,
              createdAt: at,
              updatedAt: at,
            },
          ]
        : [],
    }),
    "/snapshots/check-ins": SnapshotCheckInsResponse.parse({
      latestCompletedMonth: store.latestCompletedMonth,
      latestStartedMonth: store.latestStartedMonth,
    }),
    "/budget-entries": savedBudget(userId, now, newId, exampleBudget(person, store.accounts)),
    "/retirement-plan": savedRetirementPlan(userId, {
      id: newId(),
      retirementAge: person.retirement.retirementAge,
      planToAge: 90,
      // Born after 5 April 1978, so 68. A forecast of the full new State Pension, as GOV.UK gives it: no
      // years held, which nobody of this age could have 35 of.
      statePensionAge: 68,
      statePensionAnnualForecastGbp: calculateNewStatePensionAnnual(35, takeHomeTaxYearOn(now)),
      target: { kind: "typed", yearlyAmount: person.retirement.targetYearly },
      createdAt: at,
      updatedAt: at,
    }),
    // Flump Plus is on, so its pages show filled in. They carry the "Flump Plus" tag.
    "/me/entitlements": EntitlementsResponse.parse({ plus: true, until: null, source: null }),
    "/plus-sharing": PlusSharingResponse.parse({
      paysForTwo: false,
      canMoveTo: [],
      secondPerson: null,
      invitation: null,
      paidForByOther: null,
    }),
    "/ai-data-access": AiDataAccessResponse.parse({
      dataSets: AI_DATA_SETS.filter((set) => set !== "debt"),
      showPersonalDetails: false,
      version: 1,
      updatedAt: at,
    }),
    "/mcp-connections": McpConnectionListResponse.parse([
      {
        id: newId(),
        clientId: "example",
        clientName: EXAMPLE_AI_APP,
        status: "approved",
        allowProposals: true,
        lastUsedAt: at,
        totalToolCalls: 12,
        createdAt: at,
        approvedAt: at,
        revokedAt: null,
        updatedAt: at,
      },
    ]),
    "/mcp-tokens": [],
    "/check-in-reminders": CheckInRemindersResponse.parse({ available: false, optedIn: false }),
    "/news-emails": NewsEmailsResponse.parse({ available: false, subscribed: false }),
    "/household": HouseholdResponse.parse({ household: null, invitation: null }),
    "/imports": ImportBatchListResponse.parse([]),
    "/tax-records": [],
    "/work-timer": WorkTimerResponse.parse({ timer: null }),
  };
  return new Map(Object.entries(bodies));
}
