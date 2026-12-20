// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PROJECTION_NOTICE_SHORT, linkedBudgetSource } from "@flump/finance-engine";
import type {
  BreathingRoomFixedReason,
  BudgetRowLink,
  LinkedBudgetSource,
} from "@flump/finance-engine";
import {
  MONEYHELPER_DEBT_ADVICE_URL,
  PROJECTION_NOTICE_MORE_LABEL,
  PROJECTION_NOTICE_TEXT,
  SCENARIO_ANNOUNCEMENT_PREFIX,
  SCENARIO_HIDE_LABEL,
  SCENARIO_RESET_LABEL,
} from "@repo/ui";
import { describe, expect, it } from "vite-plus/test";
import { CONFLICT_MESSAGE } from "~/services/conflict";
import { getCategoryLabel } from "~/types/budget";
import {
  BREATHING_ROOM_DESCRIPTION,
  BREATHING_ROOM_DETAIL,
  BREATHING_ROOM_LABEL,
  MONEY_TO_DRAW_ON_LABEL,
} from "~/utils/breathingRoom";
import { housingTenureLabel } from "../housing/components/HousingDetails/HousingDetails";
import { BUDGET_FREQUENCY_OPTIONS } from "./budgetLabels";
import { ESSENTIAL_SPENDING_HINT } from "./essentialSpending";
import { linkedSourceText } from "./linkedEntries";

/**
 * The mobile Budget tab says what web's Budget page says (E12 S10, plan 9.10b). The app keeps its
 * words in `apps/mobile/src/copy/budget.ts`; this test, run by web's suite so a web-only change
 * fails at once, pins them to web's own constants, functions and inline words. The mobile file sits
 * outside this project, so it is loaded by path (as `homeCopyParity.test.tsx`). Where a web link
 * opens a page the app does not have yet, the app's words are web's with "on the website".
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

type Words = Record<string, string>;
interface MobileBudget {
  BUDGET: Words;
  EMPTY: Words;
  OVERVIEW: Words;
  CATEGORIES: Words;
  BREATHING_ROOM: Words;
  MONEY_LASTS: Words;
  BASIS: Words;
  SCENARIO: Words;
  RUNWAY: Words;
  DEBT_HELP: Words;
  EDITOR: Words;
  FREQUENCY_OPTIONS: ReadonlyArray<{ value: string; label: string }>;
  safeToSpendLine(monthly: number): string;
  equationSpoken(isShort: boolean): string;
  categoryLabel(category: string): string;
  housingTenureLabel(status: string | null): string | undefined;
  linkedSourceText(source: LinkedBudgetSource | null): string | undefined;
  breathingRoomSource(cash: number, essentials: number): string;
  moneyLastsSummary(phrase: string): string;
  basisSubtitle(accounts: number, counted: number, spending: number): string;
  spendingHint(category: string, monthly: number, reason: BreathingRoomFixedReason | null): string;
  runwaySummarySaved(cash: number, essentials: number): string;
  runwaySummaryModified(cover: string): string;
  runwayAnnouncement(cover: string): string;
  addToLabel(category: string): string;
  deleteTitle(name: string): string;
  deleteMessage(name: string, amount: number, frequency: string): string;
}

const load = async () =>
  (await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/budget.ts", MOBILE_SRC))
  )) as MobileBudget;

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const container = source("../../containers/budget/BudgetContainer.tsx");
const overview = source("./components/BudgetOverview/BudgetOverview.tsx");
const list = source("./components/BudgetCategoryList/BudgetCategoryList.tsx");
const breathing = source("./components/BreathingRoom/BreathingRoom.tsx");
const runway = source("./components/RunwayCalculator/RunwayCalculator.tsx");
const editor = source("./components/BudgetEditor/BudgetEditor.tsx");
const dialog = source("./components/BudgetEntryDialog/BudgetEntryDialog.tsx");
const debtHelp = readFileSync(
  new URL("../../../../../packages/ui/src/patterns/DebtHelpLink/DebtHelpLink.tsx", import.meta.url),
  "utf8",
);

describe("the mobile Budget tab says what web's Budget page says", () => {
  it("the page header and the empty budget", async () => {
    const { BUDGET, EMPTY } = await load();
    expect(container).toContain(`title="${BUDGET.title}"`);
    // Web is ahead of the app here (owner, 20 Dec 2026; parity log row of that date): the app
    // still says "Your income, spending and how long your money lasts."
    expect(container).toContain(
      'subtitle="Monthly income and spending, and how long your savings last."',
    );
    expect(container).toContain(`title="${EMPTY.title}"`);
    expect(container).toContain(`description="${EMPTY.description}"`);
    // S15: the app opens its own setup wizard, so the words are web's own.
    expect(container).toContain(`${EMPTY.action}\n`);
    expect((await load()).CATEGORIES.addCommonItems).toBe(EMPTY.action);
  });

  it("the overview's labels, prompts and sub-lines", async () => {
    const m = await load();
    const o = m.OVERVIEW;
    // Web is ahead of the app (owner, 20 Dec 2026; parity log): no "each month" in the three
    // titles, no captions under the two cards and no safe to spend line under the hero.
    expect(overview).toContain('label={isShort ? "Short" : "Left over"}');
    expect(overview).toContain(`emptyPrompt={notSetPrompt ?? "${o.emptyPrompt}"}`);
    expect(overview).toContain(`${o.takeHomeNotSet}{" "}`);
    expect(overview).toContain(`"${o.housingNotSet} Add it in your housing details below."`);
    expect(overview).toContain(">\n          Add your salary\n");
    expect(o.addSalary).toBe("Add your salary on the website");
    expect(overview).not.toContain("to see what you have each month after essential spending.");
    expect(overview).not.toContain(`"${o.addEssentialsLine}"`);
    expect(overview).toContain('label="Money in"');
    expect(overview).toContain('label="Going out"');
    expect(overview).not.toContain("subtext=");
    expect(overview).toContain(`title: "${o.supportingPrompt}"`);
  });

  it("the overview's working buttons, with no safe-to-spend sentence on web", () => {
    // Web took safe to spend off the Budget page (owner, 20 Dec 2026); the app still shows it.
    expect(overview).not.toContain("Safe to spend before flexible spending");
    // W5 replaced the E16 equation chip with FigureWorking on Left over, Money in, and Going out.
    expect(overview).not.toContain('data-testid="budget-equation"');
    expect(overview).toContain("working={heroWorking}");
    expect(overview).toContain("working={budgetWorkings?.income ?? undefined}");
    expect(overview).toContain(
      "working={goingOut !== null ? budgetWorkings?.goingOut : undefined}",
    );
  });

  it("where your money goes: the heading, the labels, the tenure and the source lines", async () => {
    const m = await load();
    expect(list).toContain(`title="${m.CATEGORIES.title}"`);
    // Web is ahead of the app (owner, 20 Dec 2026; parity log).
    expect(list).toContain('description="Regular spending by category"');
    expect(list).toContain(`${m.CATEGORIES.editBudget}\n`);
    for (const category of ["housing", "bills", "expenses", "savings", "income", "debt", "pets"]) {
      expect(m.categoryLabel(category)).toBe(getCategoryLabel(category));
    }
    for (const status of ["renting", "mortgage", "own_outright", "living_with_family", null]) {
      expect(m.housingTenureLabel(status)).toBe(housingTenureLabel(status as never));
    }
    const accounts = [
      { id: "isa", name: "Stocks ISA", type: "Investment" },
      { id: "card", name: "Credit card", type: "Credit Card" },
    ];
    const entries: Array<{ linked: BudgetRowLink; linkAccountId?: string; notSet?: true }> = [
      { linked: "housing", notSet: true },
      { linked: "take_home" },
      { linked: "savings", linkAccountId: "isa" },
      { linked: "savings", linkAccountId: "isa", notSet: true },
      { linked: "debt", linkAccountId: "card", notSet: true },
      { linked: "debt", linkAccountId: "gone" },
    ];
    for (const entry of entries) {
      expect(m.linkedSourceText(linkedBudgetSource(entry, accounts))).toBe(
        linkedSourceText(entry, accounts),
      );
    }
  });

  it("Breathing room and what it counts", async () => {
    const m = await load();
    expect(m.BREATHING_ROOM.label).toBe(BREATHING_ROOM_LABEL);
    expect(m.BREATHING_ROOM.description).toBe(BREATHING_ROOM_DESCRIPTION);
    expect(m.BREATHING_ROOM.detail).toBe(BREATHING_ROOM_DETAIL);
    expect(m.BREATHING_ROOM.moneyToDrawOn).toBe(MONEY_TO_DRAW_ON_LABEL);
    expect(breathing).toContain(`emptyPrompt="${m.BREATHING_ROOM.emptyPrompt}"`);
    expect(breathing).toContain(`${m.BREATHING_ROOM.viewSavings}\n`);
    // Web dropped the source line under the card and keeps the link in the info pop-up (owner,
    // 20 Dec 2026); the app still shows the line.
    expect(breathing).not.toContain('From your savings of{" "}');
    // One collapsible section (choices B and C): its title and its closed summary, both ways.
    expect(breathing).toContain(`MONEY_LASTS_TITLE = "${m.MONEY_LASTS.title}"`);
    expect(m.MONEY_LASTS.summaryUnsaved).toBe(
      `Add your essential spending to see your ${BREATHING_ROOM_LABEL}.`,
    );
    expect(breathing).toContain(
      "`Add your essential spending to see your ${BREATHING_ROOM_LABEL}.`",
    );
    expect(breathing).toContain("`${BREATHING_ROOM_LABEL}: ${breathingRoomPhrase(saved.months)}.`");
    expect(m.moneyLastsSummary("about 5 months")).toBe(`${BREATHING_ROOM_LABEL}: about 5 months.`);
    expect(breathing).toContain('persistKey="budget.money-lasts"');
    expect(
      readFileSync(
        new URL(
          "../../../../mobile/src/components/BreathingRoom/BreathingRoom.tsx",
          import.meta.url,
        ),
        "utf8",
      ),
    ).toContain('PERSIST_KEY = "budget.money-lasts"');
    // Web took out "What Breathing room counts" (owner, 20 Dec 2026); the app still has it.
    expect(breathing).not.toContain("BreathingRoomBasis");
  });

  it("the what-if zone, its notice and the debt help line", async () => {
    const m = await load();
    expect(m.SCENARIO.reset).toBe(SCENARIO_RESET_LABEL);
    expect(m.SCENARIO.announcementPrefix).toBe(SCENARIO_ANNOUNCEMENT_PREFIX);
    expect(m.SCENARIO.hide).toBe(SCENARIO_HIDE_LABEL);
    expect(m.SCENARIO.notice).toBe(PROJECTION_NOTICE_TEXT);
    expect(m.SCENARIO.noticeShort).toBe(PROJECTION_NOTICE_SHORT);
    expect(m.SCENARIO.noticeMore).toBe(PROJECTION_NOTICE_MORE_LABEL);
    const r = m.RUNWAY;
    expect(runway).toContain(`title="${r.title}"`);
    expect(runway).toContain(`showLabel="${r.show}"`);
    expect(runway).toContain(`intro="${r.intro}"`);
    expect(runway).toContain(`"${r.basisUnsaved}"`);
    expect(runway).toContain(`"${r.summaryUnsaved}"`);
    expect(runway).toContain(`label="${r.lump}"`);
    expect(runway).toContain(`${r.lumpHint}\n`);
    // Web is ahead of the app (owner, 20 Dec 2026; parity log): "Spending reduction", and no
    // account or income switches, as the estimate uses the saved figure's own.
    expect(runway).toContain('label="Spending reduction"');
    expect(runway).not.toContain(`title="${r.options}"`);
    expect(runway).not.toContain(`label="${r.accounts}"`);
    expect(runway).not.toContain(`label="${r.income}"`);
    expect(runway).toContain(`label="${r.result}"`);
    expect(runway).toContain(`saved ? "${r.noEndDate}" : "${r.notSet}"`);
    expect(runway).toContain(
      "`Starting from your savings of ${formatGbp(saved.liquidCash)} and essentials of ${formatGbp(saved.monthlyEssentials)} a month.`",
    );
    expect(m.runwaySummarySaved(4500, 1675)).toBe(
      "Starting from your savings of £4,500 and essentials of £1,675 a month.",
    );
    expect(runway).toContain("`Your illustration: Breathing room, ${coverLabel}.`");
    expect(m.runwaySummaryModified("about 2 months")).toBe(
      "Your illustration: Breathing room, about 2 months.",
    );
    expect(runway).toContain("`Breathing room, ${coverLabel}`");
    expect(m.runwayAnnouncement("about 2 months")).toBe("Breathing room, about 2 months");
    expect(m.DEBT_HELP.url).toBe(MONEYHELPER_DEBT_ADVICE_URL);
    expect(debtHelp).toContain(`${m.DEBT_HELP.lead}{" "}`);
    expect(debtHelp).toContain(`aria-label="${m.DEBT_HELP.label}"`);
    expect(debtHelp).toContain(`${m.DEBT_HELP.link}\n`);
  });

  it("the editor's labels, buttons, confirmation and messages", async () => {
    const m = await load();
    const e = m.EDITOR;
    for (const label of [e.name, e.amount, e.frequency]) {
      expect(dialog).toContain(`label="${label}"`);
    }
    expect(dialog).toContain(`"${e.editTitle}"`);
    expect(dialog).toContain(`label="${e.essential}"`);
    // What Essential means: one constant on web (wizard, editor), the switch's hint on mobile.
    expect(e.essentialHint).toBe(ESSENTIAL_SPENDING_HINT);
    expect(editor).toContain("{ESSENTIAL_SPENDING_HINT}");
    expect(dialog).toContain(`"${e.save}"`);
    expect(dialog).toContain(`${e.cancel}\n`);
    // The dialog lists web's one set of frequency options, which mobile mirrors in order.
    expect(m.FREQUENCY_OPTIONS).toEqual(BUDGET_FREQUENCY_OPTIONS);
    expect(dialog).toContain("BUDGET_FREQUENCY_OPTIONS.map(");
    expect(editor).toContain(`${e.heading}\n`);
    expect(editor).toContain(`${e.finish}\n`);
    expect(editor).toContain(`INCOME ? "${e.moneyIn}"`);
    expect(editor).toContain(`${e.noEntries}</p>`);
    expect(editor).toContain(
      `category === INCOME ? "${e.addIncome}" : \`Add to \${label.toLowerCase()}\``,
    );
    expect(m.addToLabel("bills")).toBe("Add to bills");
    expect(m.addToLabel("income")).toBe("Add income");
    expect(editor).toContain(`confirmLabel="${e.deleteEntry}"`);
    expect(editor).toContain('title={`Delete ${toRemove?.name ?? "entry"}?`}');
    expect(m.deleteTitle("Rent")).toBe("Delete Rent?");
    expect(editor).toContain("will be deleted from your budget. This cannot be undone.");
    expect(editor).toContain('{ value: "monthly", label: "a month" }');
    expect(editor).toContain('{ value: "annual", label: "a year" }');
    expect(editor).toContain('{ value: "weekly", label: "a week" }');
    expect(m.deleteMessage("Rent", 950, "monthly")).toBe(
      "Rent, £950 a month, will be deleted from your budget. This cannot be undone.",
    );
    expect(m.deleteMessage("Insurance", 360, "annual")).toBe(
      "Insurance, £360 a year, will be deleted from your budget. This cannot be undone.",
    );
    expect(editor).toContain(`toast({ title: "${e.saved}" })`);
    expect(editor).toContain(`toast({ title: "${e.deleted}" })`);
    for (const message of [e.addFailed, e.saveFailed, e.deleteFailed]) {
      expect(container).toContain(`"${message}"`);
    }
    expect(e.conflict).toBe(CONFLICT_MESSAGE);
  });
});
