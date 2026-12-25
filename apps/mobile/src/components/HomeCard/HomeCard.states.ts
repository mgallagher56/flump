import { UNVERIFIED_LEAD } from "@flump/copy/calculators";
import { HOME_CARD, balanceCardWords, budgetCardWords, taxCardWords } from "@flump/copy/homeCards";
import { HOME_LINE_BADGE } from "@flump/copy/homeLines";
import { HERO } from "@flump/copy/selfAssessment";
import { createElement } from "react";
import { HomeLineGraph } from "../HomeLineGraph/HomeLineGraph";
import { homeLineGraphStates } from "../HomeLineGraph/HomeLineGraph.states";
import type { HomeCardProps } from "./HomeCard";

const words = ({ line, link }: ReturnType<typeof budgetCardWords>) => ({
  line,
  link: { label: link.label, onPress: () => undefined },
});

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const homeCardStates = {
  amount: {
    ...HOME_CARD.savings,
    ...words(balanceCardWords("savings", true)),
    icon: "piggy-bank",
    tone: "sage",
    figure: 21_050,
    working: {
      kind: "sum",
      figureLabel: "savings and investments",
      parts: [
        { labelKey: "a", label: "easy access savings", sign: "+", amount: 13_550 },
        { labelKey: "b", label: "stocks and shares ISA", sign: "+", amount: 7500 },
      ],
      total: 21_050,
      resultLabel: "savings and investments",
    },
    testID: "home-card-savings",
  },
  graph: {
    ...HOME_CARD.debt,
    line: "£16,048 left in Dec 2027",
    lineBadge: HOME_LINE_BADGE,
    link: { label: "Open cards and loans", onPress: () => undefined },
    icon: "credit-card",
    tone: "apricot",
    figure: "January 2030",
    children: createElement(HomeLineGraph, homeLineGraphStates.newDebt),
    testID: "home-card-graph",
  },
  estimate: {
    ...HOME_CARD.tax,
    ...words(taxCardWords({ known: true, notes: [], notice: null, missing: [], hasRecords: true })),
    icon: "receipt",
    tone: "violet",
    figure: 1240,
    estimate: { label: HERO.estimateLabel, sentence: UNVERIFIED_LEAD },
    testID: "home-card-tax",
  },
  date: {
    ...HOME_CARD.debt,
    line: "Not paid off at the minimum payments you have added.",
    link: { label: "Open cards and loans", onPress: () => undefined },
    icon: "credit-card",
    tone: "apricot",
    figure: "January 2030",
    testID: "home-card-debt",
  },
  notSet: {
    ...HOME_CARD.budget,
    ...words(budgetCardWords({ known: false, monthsOfCover: null, notice: null })),
    icon: "wallet",
    tone: "rose",
    figure: null,
    testID: "home-card-budget",
  },
} satisfies Record<string, HomeCardProps>;
