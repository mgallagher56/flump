/**
 * What Flump Plus adds and the words for it, on the website's Plus page and the phone's "Your plan".
 * Prices are not here: the phone's come from its store.
 */
import {
  closedHomeCharts,
  DEFAULT_HOME_CHARTS,
  FEATURE_KEYS,
  HOME_CHART_TYPES,
  SAVED_PLANS_MAX,
  usesUkRules,
} from "@flump/api-contract";
import type { FeatureKey, HomeAreaAccess, HomeChartType } from "@flump/api-contract";
import { FREE_PLAN_LIMITS } from "@flump/business-details";
import { PLAN_NAMES } from "./planNames.js";

/** What Plus adds for this person: a part whose own switch is off for them is not offered. */
export interface PlusBenefitsOn {
  /** The kinds of Home chart that only Plus can add; none while Home charts are off. */
  charts: ReadonlyArray<HomeChartType>;
  plans: boolean;
  goalOrder: boolean;
  connectAi: boolean;
  invoices: boolean;
  receipts: boolean;
}

const isFree = (type: HomeChartType) => DEFAULT_HOME_CHARTS.some((free) => free === type);

const compareRow = (
  isOn: boolean,
  name: string,
  free: string | boolean,
  plus: string | boolean,
): Array<PlusCompareRow> => (isOn ? [{ name, free, plus }] : []);

/** Home offers a person only the charts of the areas they have turned on, for their country. */
export function plusBenefitsOn(
  isFeatureOn: (area: FeatureKey) => boolean,
  person: Pick<HomeAreaAccess, "country" | "enabledPages">,
): PlusBenefitsOn {
  // Tax steps, like Self Assessment, are only for the UK.
  const hasUkTax = usesUkRules(person.country) && isFeatureOn("selfAssessment");
  const invoices = isFeatureOn("workLog");
  const closed = closedHomeCharts({ ...person, features: FEATURE_KEYS.filter(isFeatureOn) });
  const isOpen = (type: HomeChartType) =>
    !closed.includes(type) &&
    (type !== "daysWorked" || invoices) &&
    (type !== "taxSteps" || hasUkTax);
  return {
    charts: isFeatureOn("homeCharts")
      ? HOME_CHART_TYPES.filter((type) => !isFree(type) && isOpen(type))
      : [],
    plans: isFeatureOn("plans"),
    // The order is kept on Year plan.
    goalOrder: isFeatureOn("goalsInOrder") && isFeatureOn("yearPlan"),
    connectAi: isFeatureOn("connectAi"),
    invoices,
    // Self Assessment and Business count towards one yearly limit.
    receipts: hasUkTax || isFeatureOn("business"),
  };
}

const FREE_CHARTS = DEFAULT_HOME_CHARTS.length;
const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const inWords = (count: number) => NUMBERS[count] ?? String(count);

const listed = (parts: ReadonlyArray<string>) =>
  parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : (parts[0] ?? "");

/** The line under the page's name: up to three of the things Plus adds. */
export function plusLead({ charts, plans, connectAi, invoices, receipts }: PlusBenefitsOn): string {
  const parts = [
    charts.length > 0 ? "add your own charts to Home" : null,
    plans ? `keep up to ${SAVED_PLANS_MAX} plans` : null,
    connectAi ? "connect an AI assistant to the figures you have saved" : null,
    invoices ? "issue invoices with no monthly limit" : null,
    receipts ? "attach receipts with no yearly limit" : null,
  ].filter((part) => part !== null);
  const line = listed(parts.slice(0, 3));
  return line === "" ? "" : `${line.charAt(0).toUpperCase()}${line.slice(1)}.`;
}

export const PLUS_PAGE = {
  get: "Get Flump Plus",
  /** Web. The phone's stores have refund rules of their own. */
  refund: "You can change your mind within 14 days of your first payment and get a full refund.",
  example: "The charts and pictures on this page show example figures.",
  everythingElse:
    "Everything else in Flump stays free. Exporting and deleting your data is always free.",
  charts: {
    title: "Charts of your own",
    words: (more: number) =>
      `Everyone gets ${inWords(FREE_CHARTS)} charts on Home. With Plus you can add ${inWords(more)} more kinds and choose what each one counts.`,
    kinds: "Plus adds these kinds",
  },
  plans: {
    title: "More than one plan",
    words: `Set a change beside your own figures and see the next two years. The free plan saves one plan and Plus saves up to ${SAVED_PLANS_MAX}.`,
    goalOrder: "You can also keep your goals in the order you choose.",
    toTry: "Plus adds things you could try",
  },
  connectAi: {
    title: "Answers from your own figures",
    words:
      "Connect an AI assistant such as Claude to the figures you have saved. You choose what it can read. Not every AI app can connect yet, so check yours before you pay.",
  },
  work: {
    title: "If you work for yourself",
    words: ({ connectAi, invoices, receipts }: PlusBenefitsOn): string =>
      [
        invoices && receipts
          ? `On the free plan you can issue ${FREE_PLAN_LIMITS.invoicesPerMonth} invoices a month and attach ${FREE_PLAN_LIMITS.receiptsPerTaxYear} receipts each tax year. Plus has no limit on either.`
          : invoices
            ? `On the free plan you can issue ${FREE_PLAN_LIMITS.invoicesPerMonth} invoices a month. Plus has no limit.`
            : `On the free plan you can attach ${FREE_PLAN_LIMITS.receiptsPerTaxYear} receipts each tax year. Plus has no limit.`,
        connectAi && invoices
          ? "With Connect AI, your assistant can send work log entries for you to check."
          : null,
      ]
        .filter((sentence) => sentence !== null)
        .join(" "),
  },
  compare: "What is on each plan",
  free: "Free",
  included: "Included",
  notIncluded: "Not included",
  choose: "Choose your plan",
} as const;

export interface PlusCompareRow {
  name: string;
  /** What the free plan and Plus have: words, or whether it is there at all. */
  free: string | boolean;
  plus: string | boolean;
}

/** The rows for everyone, then the ones for people who work for themselves. */
export function plusCompareRows(on: PlusBenefitsOn): {
  everyone: Array<PlusCompareRow>;
  work: Array<PlusCompareRow>;
} {
  return {
    everyone: [
      ...compareRow(true, "Accounts, budget, income, savings and debts", true, true),
      ...compareRow(
        on.charts.length > 0,
        "Charts on Home",
        `${FREE_CHARTS} charts`,
        `${FREE_CHARTS + on.charts.length} kinds you can change`,
      ),
      ...compareRow(on.plans, "Saved plans", "1", `Up to ${SAVED_PLANS_MAX}`),
      ...compareRow(on.plans, PLAN_NAMES.thingsToTry, false, true),
      ...compareRow(on.plans, PLAN_NAMES.nextFewYears, false, true),
      ...compareRow(on.goalOrder, "Your goals in the order you choose", false, true),
      ...compareRow(on.connectAi, "Connect AI", false, true),
      ...compareRow(true, "Exporting and deleting your data", true, true),
    ],
    work: [
      ...compareRow(
        on.invoices,
        "Invoices you can issue",
        `${FREE_PLAN_LIMITS.invoicesPerMonth} a month`,
        "No limit",
      ),
      ...compareRow(
        on.receipts,
        "Receipts you can attach",
        `${FREE_PLAN_LIMITS.receiptsPerTaxYear} a tax year`,
        "No limit",
      ),
    ],
  };
}
