import {
  accountItemKey,
  accountOfItem,
  BusinessOverviewResponse,
  InvoiceListResponse,
  isExtraItem,
  openExtraCards,
  PlanListResponse,
  RetirementPlanResponse,
  SplitGroupListResponse,
  WorkLogEntryListResponse,
} from "@flump/api-contract";
import type { FeatureKey, HomeExtraCard } from "@flump/api-contract";
import { homeAccountCardWords, homeExtraCardWords } from "@flump/copy/homeExtraCards";
import type { HomeExtraCardPage, HomeExtraCardWords } from "@flump/copy/homeExtraCards";
import { selectAccountCards, selectHomeExtraCards } from "@flump/finance-engine/home-extra-cards";
import type {
  HomeExtraCardFigures,
  HomeExtraCardRows,
} from "@flump/finance-engine/home-extra-cards";
import { data } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { openRetirementParts } from "~/features/home-charts/retirementParts";
import { planChangesOf } from "~/features/plans/planDrafts";
import { readUserGoals } from "~/features/savings/goalActions.server";
import { londonDate } from "~/features/snapshot/snapshotModel";
import {
  backendFetch,
  backendFetchAll,
  loadWorkspacePicture,
} from "~/services/backend-client.server";
import { loadRootFeatures } from "~/services/root-features.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";
import type { RolloutFeatures } from "~/utils/rollout";
import type { HomeExtraCardView, HomeExtraCardsLoad } from "./homeExtraCards";

type Workspace = Pick<
  Awaited<ReturnType<typeof loadWorkspacePicture>>,
  "userProfile" | "accounts" | "closedAccounts" | "accountDetails" | "budgetEntries" | "taxRecords"
>;
type LaterRows = Pick<
  HomeExtraCardRows,
  "goals" | "work" | "invoices" | "groups" | "plans" | "business" | "retirement"
>;

/** The snapshot leaves its profile untyped; the cards read it as the engine's rows do. */
type CardProfile = HomeExtraCardRows["profile"] & {
  country?: string | null;
  enabledPages?: ReadonlyArray<string> | null;
  homeLayout?: ReadonlyArray<{ key: string }> | null;
};
const savedProfile = ({ userProfile }: { userProfile: CardProfile | null }) => userProfile;

const PAGE_ROUTE: Readonly<Record<Exclude<HomeExtraCardPage, "plan" | "account">, string>> = {
  income: "/app/take-home",
  budget: "/app/budget",
  yearPlan: "/app/year-plan",
  savings: "/app/savings",
  accounts: "/app/accounts",
  retirement: "/app/retirement",
  workLog: "/app/invoicing",
  selfAssessment: "/app/self-assessment",
  groups: "/app/split-costs",
  business: "/app/business",
};

const routeOf = (page: HomeExtraCardPage, id: string): string =>
  page === "plan"
    ? `/app/plan-a-change/${encodeURIComponent(id)}`
    : page === "account"
      ? `/app/accounts/${encodeURIComponent(id)}`
      : PAGE_ROUTE[page];

const viewOf = (
  item: string,
  card: HomeExtraCardView["card"],
  { link, ...words }: HomeExtraCardWords,
  id: string,
): HomeExtraCardView => ({
  ...words,
  item,
  card,
  link: { to: routeOf(link.page, id), label: link.label },
});

/** Only what the cards asked for read. What could not be read is null, and its card is not drawn. */
async function loadLaterRows(
  cards: ReadonlyArray<HomeExtraCard>,
  features: ReadonlyArray<FeatureKey>,
  accessToken: string,
  signal: AbortSignal,
): Promise<LaterRows> {
  const forCard = <T>(card: HomeExtraCard, read: () => Promise<T>): Promise<T | null> =>
    cards.includes(card) ? read().catch((): null => null) : Promise.resolve(null);
  const [goals, work, invoices, groups, plans, business, retirement] = await Promise.all([
    forCard("goals", () => readUserGoals(accessToken, signal)),
    forCard("workLog", () =>
      backendFetchAll("/work-logs", {
        accessToken,
        signal,
        schema: WorkLogEntryListResponse,
        items: (page) => page.entries,
      }),
    ),
    forCard("workLog", () =>
      backendFetchAll("/invoices", {
        accessToken,
        signal,
        schema: InvoiceListResponse,
        items: (page) => page.invoices,
      }),
    ),
    forCard("groupExpenses", () =>
      backendFetch("/split-groups", { accessToken, signal, schema: SplitGroupListResponse }),
    ),
    forCard("savedPlan", () =>
      backendFetch("/plans", { accessToken, signal, schema: PlanListResponse }),
    ),
    forCard("business", () =>
      backendFetch("/business", { accessToken, signal, schema: BusinessOverviewResponse }),
    ),
    forCard("retirementIncome", () =>
      backendFetch("/retirement-plan", { accessToken, signal, schema: RetirementPlanResponse }),
    ),
  ]);
  return {
    goals,
    work,
    invoices,
    groups: groups?.groups ?? null,
    plans:
      plans?.plans.map((plan) => ({
        id: plan.id,
        name: plan.name,
        changes: planChangesOf(plan),
      })) ?? null,
    business: business?.business
      ? { name: business.business.name, costs: business.costs, payments: business.payments }
      : null,
    retirement: retirement && {
      plan: retirement.plan,
      parts: openRetirementParts(features),
    },
  };
}

/** Which saved thing a card's page is about. */
const idOf = (figures: HomeExtraCardFigures): string =>
  figures.key === "savedPlan" ? figures.id : "";

/** The cards with something to show, worded: those asked for, or every one open to the person. */
async function extraCardViews(
  workspace: Workspace,
  features: ReadonlyArray<FeatureKey>,
  asked: ReadonlyArray<string> | "every",
  accessToken: string,
  signal: AbortSignal,
): Promise<Array<HomeExtraCardView>> {
  const profile = savedProfile(workspace);
  const { accounts } = workspace;
  const open = openExtraCards({
    features,
    enabledPages: profile?.enabledPages,
    country: profile?.country,
  });
  const cards = asked === "every" ? open : open.filter((card) => asked.includes(card));
  const followed = features.includes("accountsList")
    ? asked === "every"
      ? accounts.flatMap(({ id }) => (typeof id === "string" ? [id] : []))
      : asked.flatMap((item) => accountOfItem(item) ?? [])
    : [];
  const rows: HomeExtraCardRows = {
    profile,
    accounts,
    closedAccounts: workspace.closedAccounts,
    accountDetails: workspace.accountDetails,
    budgetEntries: workspace.budgetEntries,
    taxRecords: workspace.taxRecords,
    ...(await loadLaterRows(cards, features, accessToken, signal)),
    countsTarget: features.includes("breathingRoomTarget"),
    opensYearPlan: features.includes("yearPlan"),
    now: new Date(),
  };
  return [
    ...selectHomeExtraCards(cards, rows).map((figures) =>
      viewOf(figures.key, figures.key, homeExtraCardWords(figures), idOf(figures)),
    ),
    ...selectAccountCards(followed, rows, londonDate()).map((figures) =>
      viewOf(
        accountItemKey(figures.accountId),
        "account",
        homeAccountCardWords(figures),
        figures.accountId,
      ),
    ),
  ];
}

/** The added cards on the person's Home. Nothing more is read when they have added none. */
export async function loadCardsOnHome(
  workspace: Workspace,
  features: RolloutFeatures,
  accessToken: string,
  signal: AbortSignal,
): Promise<Array<HomeExtraCardView>> {
  const added = (savedProfile(workspace)?.homeLayout ?? [])
    .map(({ key }) => key)
    .filter(isExtraItem);
  return added.length > 0 && features
    ? extraCardViews(workspace, features, added, accessToken, signal)
    : [];
}

/** Every card the person could add, with their own figures. Asked for when they change the page. */
export async function loadHomeExtraCards(args: LoaderFunctionArgs) {
  const accessToken = requireAccessToken(await getAuthSession(args, { ensureSignedIn: true }));
  const { signal } = args.request;
  const [workspace, features] = await Promise.all([
    loadWorkspacePicture(args),
    loadRootFeatures(accessToken, signal),
  ]);
  if (!features) {
    throw data(null, { status: 503 });
  }
  const answer: HomeExtraCardsLoad = {
    cards: await extraCardViews(workspace, features, "every", accessToken, signal),
  };
  return Response.json(answer, { headers: { "Cache-Control": "private, no-store" } });
}
