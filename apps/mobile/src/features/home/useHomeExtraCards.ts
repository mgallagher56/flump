import { accountItemKey, accountOfItem, openExtraCards } from "@flump/api-contract";
import type { HomeExtraCard } from "@flump/api-contract";
import { homeAccountCardWords, homeExtraCardWords } from "@flump/copy/homeExtraCards";
import type { HomeExtraCardWords } from "@flump/copy/homeExtraCards";
import { selectAccountCards, selectHomeExtraCards } from "@flump/finance-engine/home-extra-cards";
import type { HomeExtraCardRows } from "@flump/finance-engine/home-extra-cards";
import { useMemo } from "react";
import { useAccountGoalsQuery } from "../../data/accountGoals";
import { useBusiness } from "../../data/business";
import { isFeatureOn } from "../../data/features";
import { useInvoicesQuery, useWorkLogsQuery } from "../../data/invoicing";
import { useRetirementPlan } from "../../data/retirementPlan";
import { useSavedPlans } from "../../data/savedPlans";
import { useSplitGroups } from "../../data/splitCosts";
import { londonToday } from "../check-in/useCheckInData";
import { savedRetirement } from "./savedRetirement";
import type { HomeChartInputs } from "./useHomeChartData";

/** A card the person can have on Home beside the section cards, in words. */
export interface HomeExtraCardView extends HomeExtraCardWords {
  /** Its place in the person's order (`HomeLayoutItem.key`). */
  item: string;
  card: HomeExtraCard | "account";
  /** Which saved plan or account its page is about. */
  id: string;
}

export interface HomeExtraCards {
  /** Those with something to show, or none until `waits` is over. */
  cards: Array<HomeExtraCardView>;
  /** The figures some of them need have not been read yet. */
  waits: boolean;
  /** Those that could not be read, so are not in `cards`. */
  failed: ReadonlyArray<HomeExtraCard>;
}

interface Read {
  data?: unknown;
  error: unknown;
}

const unanswered = ({ data, error }: Read) => data === undefined && !error;
const didFail = ({ data, error }: Read) => data === undefined && Boolean(error);

/**
 * The cards beside the sections: those the person has on Home, or every one open to them while they
 * change the page. Only what those cards need is read.
 */
export function useHomeExtraCards({
  rows,
  taxRecords,
  features,
  offline,
  asked,
}: Pick<HomeChartInputs, "rows" | "taxRecords" | "features" | "offline"> & {
  /** The items on Home, or "every" one there is. */
  asked: ReadonlyArray<string> | "every";
}): HomeExtraCards {
  const { profile } = rows;
  const open = useMemo(
    () =>
      openExtraCards({
        features: features ?? [],
        enabledPages: profile?.enabledPages,
        country: profile?.country,
      }),
    [features, profile?.enabledPages, profile?.country],
  );
  const cards = asked === "every" ? open : open.filter((card) => asked.includes(card));
  const wants = (card: HomeExtraCard) => cards.includes(card);
  const reads = (card: HomeExtraCard) => ({ enabled: !offline && wants(card) });
  const goals = useAccountGoalsQuery(reads("goals"));
  const work = useWorkLogsQuery(reads("workLog"));
  const invoices = useInvoicesQuery(reads("workLog"));
  const groups = useSplitGroups(reads("groupExpenses"));
  const plans = useSavedPlans(reads("savedPlan"));
  const business = useBusiness(reads("business"));
  const retirement = useRetirementPlan(reads("retirementIncome"));
  const taxRead: Read = {
    data: taxRecords.data,
    // Offline nothing is asked for, so records not held stay unknown.
    error: taxRecords.status === "failed" || (offline && taxRecords.data === undefined),
  };
  // What each card needs beyond Home's own rows. A payment on account is one of the next dates, so
  // that card would name a later one without the tax records.
  const needs: Partial<Record<HomeExtraCard, ReadonlyArray<Read>>> = {
    goals: [goals],
    workLog: [work, invoices],
    groupExpenses: [groups],
    savedPlan: [plans],
    business: [business],
    retirementIncome: [retirement],
    taxPot: [taxRead],
    nextDates: [taxRead],
  };
  const waits = !offline && cards.some((card) => needs[card]?.some(unanswered));
  if (waits) {
    return { cards: [], waits, failed: [] };
  }
  const failed = cards.filter((card) => needs[card]?.some(didFail));

  const everyRow: HomeExtraCardRows = {
    ...rows,
    taxRecords: taxRecords.data,
    goals: goals.data ?? null,
    work: work.data?.map((entry) => ({ ...entry, date: entry.date.slice(0, 10) })) ?? null,
    invoices: invoices.data ?? null,
    groups: groups.groups ?? null,
    plans: plans.data ?? null,
    business: business.data?.business
      ? {
          name: business.data.business.name,
          costs: business.data.costs,
          payments: business.data.payments,
        }
      : null,
    retirement: savedRetirement(retirement.data, features),
    countsTarget: isFeatureOn(features, "breathingRoomTarget"),
    opensYearPlan: isFeatureOn(features, "yearPlan"),
    now: rows.today,
  };
  const followed = !isFeatureOn(features, "accountsList")
    ? []
    : asked === "every"
      ? (rows.accounts ?? []).flatMap(({ id }) => (typeof id === "string" ? [id] : []))
      : asked.flatMap((item) => accountOfItem(item) ?? []);
  return {
    cards: [
      ...selectHomeExtraCards(
        cards.filter((card) => !failed.includes(card)),
        everyRow,
      ).map((figures) => ({
        ...homeExtraCardWords(figures),
        item: figures.key,
        card: figures.key,
        id: figures.key === "savedPlan" ? figures.id : "",
      })),
      ...selectAccountCards(followed, everyRow, londonToday(rows.today).today).map((figures) => ({
        ...homeAccountCardWords(figures),
        item: accountItemKey(figures.accountId),
        card: "account" as const,
        id: figures.accountId,
      })),
    ],
    waits,
    failed: offline ? [] : failed,
  };
}
