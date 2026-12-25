/**
 * What the `/v1` reads answer for an example: the whole app runs on these with nothing sent to
 * Flump. Each body is parsed with its contract schema as it is built.
 */
import {
  AccountDetailListResponse,
  AccountGoalListResponse,
  AccountListResponse,
  AccountResponse,
  AI_DATA_SETS,
  AiDataAccessResponse,
  BankConnectionCapabilityResponse,
  BankConnectionListResponse,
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
  ViewAccessListResponse,
  WorkspaceResponse,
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
import { EXAMPLE_ID_START } from "./ids.js";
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
    return `${EXAMPLE_ID_START}${String(person).padStart(2, "0")}${String(count).padStart(10, "0")}`;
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
  const accounts = store.accounts.map((account) => ({
    ...account,
    details: store.details.filter(({ accountId }) => accountId === account.id),
  }));
  const savings = store.accounts.find((account) => account.type === "Saving");
  const goals = savings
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
    : [];
  const thisYear = Number(getUkCalendarDate(now).slice(0, 4));
  const profile = savedProfile(userId, now, newId, {
    ...householdFacts(household),
    birthYear: thisYear - person.age,
    enabledPages: pagesOn(person),
    setupChecklistDismissed: true,
    introsSeen: ["tour", "setup", "tax", "mortgage", "landlord", "invoicing"],
  });
  const budget = savedBudget(userId, now, newId, exampleBudget(person, store.accounts));
  const bodies = {
    "/features": FeatureListResponse.parse({
      features: open.filter((key) => EXAMPLE_AREAS.has(key)),
    }),
    "/user-profile": profile,
    "/user-profile/email": UserEmailResponse.parse({ email: null }),
    "/user-profile/pay-history": PayHistoryListResponse.parse({ entries: [] }),
    "/user-profile/pay-hours": PayHoursListResponse.parse({ entries: [], loggedHoursAWeek: null }),
    "/accounts": AccountListResponse.parse(accounts),
    // The website's one read of the four lists together.
    "/workspace": WorkspaceResponse.parse({
      profile,
      accounts: { items: accounts, nextCursor: null },
      budgetEntries: { items: budget, nextCursor: null },
      taxRecords: { items: [], nextCursor: null },
    }),
    "/bank-connections": BankConnectionListResponse.parse([]),
    "/bank-connections/capability": BankConnectionCapabilityResponse.parse({ enabled: false }),
    "/account-details": AccountDetailListResponse.parse(store.details),
    "/account-goals": AccountGoalListResponse.parse({ goals }),
    "/snapshots/check-ins": SnapshotCheckInsResponse.parse({
      latestCompletedMonth: store.latestCompletedMonth,
      latestStartedMonth: store.latestStartedMonth,
    }),
    "/budget-entries": budget,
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
    "/view-access": ViewAccessListResponse.parse({ items: [], taxYears: [] }),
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
  // The website reads one account, and its goals, by themselves.
  const oneAccount = accounts.flatMap((account): Array<[string, unknown]> => [
    [`/accounts/${account.id}`, AccountResponse.parse(account)],
    [
      `/accounts/${account.id}/goals`,
      AccountGoalListResponse.parse({
        goals: goals.filter(({ accountId }) => accountId === account.id),
      }),
    ],
  ]);
  return new Map([...Object.entries(bodies), ...oneAccount]);
}
