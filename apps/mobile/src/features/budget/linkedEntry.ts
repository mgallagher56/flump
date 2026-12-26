/**
 * What a linked line's sheet offers and what its Save sends, as web's `LinkedEntryRow` decides it:
 * the figure is a saved fact, so it is changed where that fact is kept.
 */
import type { CreateBudgetEntryRequest, UpdateBudgetEntryRequest } from "@flump/api-contract";
import { addAccountAmount, EDITOR, housingFormWords, OVERVIEW } from "@flump/copy/budget";
import {
  accountLineSource,
  housingLineSource,
  mortgageLineSource,
  openFigurePage,
  takeHomeLineSource,
} from "@flump/copy/budgetEdit";
import type { LinkedLineSource } from "@flump/copy/budgetEdit";
import { PAY } from "@flump/copy/pay";
import {
  isBudgetAccountLink,
  linkedAccountFor,
  linkedBudgetEntry,
} from "@flump/finance-engine/budget";
import type { BudgetDatesValues, BudgetLinkableAccount } from "@flump/finance-engine/budget";
import { savedOwnership } from "../../components/EntryOwnershipField/EntryOwnershipField";
import type {
  LinkedEntryValues,
  LinkedEntryView,
} from "../../components/LinkedEntryForm/LinkedEntryForm";
import type { AppBudgetEntry } from "../../data/budget";
import { changedDates, savedDates } from "./entryDates";
import type { BudgetPageRow } from "./useBudgetData";

/** A line Flump makes from a saved fact. */
export type LinkedLine = Extract<BudgetPageRow, { linked?: unknown }>;

export interface LinkedLineFacts {
  /** The saved entry the line stands in for, when the person linked one. */
  stored: AppBudgetEntry | null;
  housingStatus: string | null;
  /** The whole rent, or what is paid towards a household, as saved. */
  monthlyHousingCost: number | null;
  accounts: ReadonlyArray<BudgetLinkableAccount>;
  partnerMode: boolean;
  ukRules: boolean;
}

/** The pages a figure is kept on. */
export interface LinkedLinePages {
  income: () => void;
  mortgage: () => void;
  account: (id: string) => void;
}

const said = ({ before, page = "", after = "" }: LinkedLineSource) => `${before}${page}${after}`;

/** Whether Save would change the figure: compared in pence, as both are shown. */
const differs = (amount: number, saved: number | null): boolean =>
  saved === null || Math.round(amount * 100) !== Math.round(saved * 100);

export function linkedEntryView(
  line: LinkedLine,
  facts: LinkedLineFacts,
  pages: LinkedLinePages,
): LinkedEntryView {
  const { stored, housingStatus, ukRules } = facts;
  const notSet = line.notSet === true;
  const figure = notSet ? null : line.amount;
  const dated = { title: line.name, dates: stored ? savedDates(stored) : undefined };
  const base = {
    ...dated,
    ...(line.linked !== "take_home" && { paymentDay: stored?.paymentDay ?? null }),
  };
  if (line.linked === "take_home") {
    const page = PAY.title;
    return {
      ...base,
      source: said(takeHomeLineSource(notSet, page, ukRules)),
      ...(notSet ? { figure } : { field: { label: EDITOR.amount, initial: figure } }),
      link: {
        label: notSet
          ? ukRules
            ? OVERVIEW.addSalaryInApp
            : OVERVIEW.addTakeHome
          : openFigurePage(page),
        onPress: pages.income,
      },
    };
  }
  if (isBudgetAccountLink(line.linked)) {
    const account = linkedAccountFor(line, facts.accounts);
    return {
      ...base,
      source: said(
        accountLineSource(line.linked, account?.name ?? null, notSet, account?.name ?? ""),
      ),
      figure,
      link: account
        ? {
            label: notSet ? addAccountAmount(line.linked) : openFigurePage(account.name),
            onPress: () => pages.account(account.id),
          }
        : undefined,
    };
  }
  if (housingStatus === "mortgage") {
    const source = mortgageLineSource(notSet);
    return {
      ...base,
      source: said(source),
      figure,
      link: {
        label: source.page ? openFigurePage(source.page) : OVERVIEW.addMortgagePayment,
        onPress: pages.mortgage,
      },
    };
  }
  const words = housingFormWords(housingStatus, !notSet);
  const shared = stored?.ownership === "joint";
  return {
    ...base,
    source: housingLineSource(
      notSet
        ? "notSet"
        : housingStatus === "living_with_family"
          ? "household"
          : shared
            ? "shared"
            : "rent",
      shared,
    ),
    // A shared rent shows the person's share; the whole rent is changed under Housing, as on web.
    ...(shared && !notSet
      ? { figure }
      : {
          field: {
            label: words?.field ?? EDITOR.amount,
            hint: words?.hint,
            initial: notSet ? null : facts.monthlyHousingCost,
          },
        }),
    // Only a rent is shared: a household contribution is already the person's own payment.
    ownership:
      stored && housingStatus === "renting" && (facts.partnerMode || shared)
        ? savedOwnership(stored)
        : undefined,
  };
}

export interface LinkedLineChanges {
  add?: CreateBudgetEntryRequest;
  /** What to save on the entry the line stands in for. */
  row?: { id: string; update: UpdateBudgetEntryRequest };
  /** The housing payment to save on the profile. */
  housing?: number;
}

/**
 * Only what was changed, so a Save never puts an old value back over another device's. What an
 * earlier Save of the same sheet `sent` is sent again even when typed back to what it was: part of
 * that Save may have been stored. Pay typed back is the link again, not a typed figure.
 */
export function linkedLineChanges(
  line: LinkedLine,
  facts: Pick<LinkedLineFacts, "stored" | "monthlyHousingCost">,
  { amount, ownership, dates, paymentDay }: LinkedEntryValues,
  sent: LinkedLineChanges = {},
): LinkedLineChanges {
  const { stored } = facts;
  const notSet = line.notSet === true;
  const update: UpdateBudgetEntryRequest = {
    ...(stored && dates && changedDates(dates, savedDates(stored))),
  };
  if (ownership && stored) {
    const was = savedOwnership(stored);
    if (ownership.ownership !== was.ownership || ownership.sharePercent !== was.sharePercent) {
      Object.assign(update, ownership);
    }
  }
  if (stored && paymentDay !== undefined && paymentDay !== (stored.paymentDay ?? null)) {
    update.paymentDay = paymentDay;
  }
  const values: UpdateBudgetEntryRequest = {
    ...dates,
    ...ownership,
    ...(paymentDay !== undefined && { paymentDay }),
  };
  const again = Object.entries(values).filter(([key]) => key in (sent.row?.update ?? {}));
  Object.assign(update, Object.fromEntries(again));
  const changes: LinkedLineChanges = {};
  if (!stored && paymentDay && line.linked === "housing") {
    changes.add = {
      ...linkedBudgetEntry("housing", null, line.endMonth),
      name: line.name,
      paymentDay,
    };
  }
  if (amount !== undefined && line.linked === "take_home") {
    if (differs(amount, notSet ? null : line.amount)) {
      if (stored) {
        Object.assign(update, { amount, frequency: "monthly", linkKind: null });
      } else {
        const { linkKind: _link, ...own } = linkedBudgetEntry("take_home", null, line.endMonth);
        changes.add = { ...own, amount };
      }
    } else if (sent.row?.update.amount !== undefined) {
      Object.assign(update, { amount: 0, linkKind: "take_home" });
    }
  } else if (
    amount !== undefined &&
    (sent.housing !== undefined || differs(amount, notSet ? null : facts.monthlyHousingCost))
  ) {
    changes.housing = amount;
  }
  if (stored?.id && Object.keys(update).length > 0) {
    changes.row = { id: stored.id, update };
  }
  return changes;
}

/** The entry's form values once its line is unlinked: the figure shown, monthly and theirs. */
export function ownEntryFrom(line: LinkedLine, stored: AppBudgetEntry) {
  return {
    amount: line.notSet ? null : line.amount,
    frequency: "monthly" as const,
    ownership: savedOwnership(line),
    dates: { ...savedDates(stored), amountChanges: [] } satisfies BudgetDatesValues,
  };
}
