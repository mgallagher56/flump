import { spacing, textStyles } from "@flump/tokens/native";
import { createElement } from "react";
import { NetWorthTrendBars } from "../NetWorthTrendBars/NetWorthTrendBars";
import { netWorthTrendBarsStates } from "../NetWorthTrendBars/NetWorthTrendBars.states";
import {
  TREND_FILL_MAX_WIDTH,
  trendFillHeight,
} from "../NetWorthTrendBars/NetWorthTrendBars.styles";
import type { HeroFigureProps } from "./HeroFigure";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const heroFigureStates = {
  default: { label: "Net worth", value: 48_250, caption: "Recorded in October" },
  withoutCaption: { label: "Net worth", value: 48_250 },
  notSet: { label: "Net worth", value: null, caption: null },
  debt: { label: "Net worth", value: -6400, caption: "Recorded in October" },
  changeUp: {
    label: "Net worth",
    value: 52_100,
    change: { direction: "up", text: "£320 since October", spoken: "up £320 since October" },
  },
  changeDown: {
    label: "Net worth, including your home estimate",
    value: -6400,
    change: {
      direction: "down",
      text: "£1,250 since October",
      spoken: "down £1,250 since October",
    },
  },
  sameAsLastMonth: {
    label: "Net worth",
    value: 52_100,
    change: { direction: "flat", text: "Same as October", spoken: "same as October" },
  },
  /** Net worth history: the change smaller beside net worth, its months under both. */
  changeBeside: {
    label: "Net worth",
    value: 123_514,
    changeBeside: {
      direction: "down",
      text: "£3,000 since October",
      spoken: "down £3,000 since October",
    },
  },
  withBars: {
    label: "Net worth",
    value: 52_100,
    change: { direction: "up", text: "£320 since October", spoken: "up £320 since October" },
    children: createElement(NetWorthTrendBars, netWorthTrendBarsStates.sevenMonths),
  },
  /** Home's hero: the pages net worth leads to, in its foot. */
  withLinks: {
    label: "Net worth",
    value: 52_100,
    change: { direction: "up", text: "£320 since October", spoken: "up £320 since October" },
    children: createElement(NetWorthTrendBars, netWorthTrendBarsStates.sevenMonths),
    links: [
      { label: "Your accounts", onPress: () => {} },
      { label: "See how it has changed", onPress: () => {} },
    ],
  },
  empty: {
    label: "Net worth",
    value: null,
    emptyPrompt: "Add an account to see your net worth.",
    emptyAction: { label: "Add an account on the website", onPress: () => {} },
  },
  signedChange: {
    label: "Net worth change",
    value: 2575,
    signed: true,
    caption: "September to October 2026.",
  },
  noEarlierMonth: {
    label: "Monthly change",
    value: null,
    notSetLabel: "No earlier month",
    emptyPrompt: "No earlier month to compare with yet.",
  },
  /** Web's Take-home pay hero (S13): the answer is an estimate, labelled inside the hero. */
  estimate: {
    label: "Monthly take-home pay",
    value: 2107,
    caption: "After tax and deductions",
    estimateLabel: "Unverified estimate",
  },
  /**
   * Web's Retirement plan hero (S21): the engine's rounded estimate in words, labelled inside the
   * hero, with web's `explain` behind an InfoTip beside the label (ruling 3).
   */
  retirement: {
    label: "Estimated yearly income from age 65",
    value: null,
    text: "~£24,600",
    caption: "Your target: £30,000 a year.",
    estimateLabel: "Unverified estimate",
    explain:
      "Built from the accounts that count towards retirement, your State Pension details and your housing in retirement, after income tax, in today's prices, middle growth case.",
  },
  /** Pay's hero while a change to the pay details waits on this phone (12 December 2026). */
  notSentYet: {
    label: "Monthly take-home pay",
    value: 2107,
    caption: "After tax and deductions",
    estimateLabel: "Unverified estimate",
    status: "Not sent yet",
  },
  /** With no figure: the state line under the prompt, beside the one action. */
  notSentYetNoFigure: {
    label: "Monthly take-home pay",
    value: null,
    emptyPrompt: "Add your yearly salary to see your take-home pay.",
    status: "Not sent yet",
  },
  loading: {
    label: "Net worth",
    value: null,
    loading: true,
    loadingLabel: "Loading your net worth",
  },
} satisfies Record<string, HeroFigureProps>;

/**
 * On a wide page (tablet plan, piece 3; the gallery shows them as on one): Home's trend bars as the
 * hero's aside, beside the figure, and the loading blocks with the aside's room kept beside them.
 * On a phone the same props draw the bars under the figure, as `withBars`.
 */
export const heroFigureWideStates = {
  barsBeside: {
    label: "Net worth",
    value: 52_100,
    change: { direction: "up", text: "£320 since October", spoken: "up £320 since October" },
    aside: createElement(NetWorthTrendBars, { ...netWorthTrendBarsStates.sevenMonths, fill: true }),
  },
  loadingBeside: {
    label: "Net worth",
    value: null,
    loading: true,
    loadingLabel: "Loading your net worth",
    // The bars at their largest, with the readout's line, at the normal text size: 112 + 4 + 16.8.
    loadingSlotHeight: trendFillHeight(
      { spacing, textStyles, textScale: 1 },
      TREND_FILL_MAX_WIDTH,
      1,
    ),
    loadingSlotAside: true,
  },
} satisfies Record<string, HeroFigureProps>;
