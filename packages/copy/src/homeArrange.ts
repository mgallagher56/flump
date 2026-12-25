import type { HomeChartType, HomeSectionKey } from "@flump/api-contract";

/** The words of "Change this page" on Home: moving, resizing, adding and taking off. */
export const HOME_ARRANGE = {
  start: "Change this page",
  done: "Done",
  hint: "Drag a card or chart to move it. Your changes save as you go.",
  /** The phone's list of rows, each with a handle. */
  hintRows: "Drag a row by its handle to move it. Press its name for more choices.",
  bar: "Changing this page",
  notReady: "This could not open. Check your connection and try again.",
  add: "Add a card or chart",
  addCard: "Add a card",
  addHint: "Each one is drawn from your own figures.",
  noneLeft: "You have taken every card and chart off this page. Add the ones you want to see.",
  cards: "Cards",
  charts: "Charts",
  loadingCards: "Loading the rest of your cards.",
  cardsNotLoaded: "We could not load the rest of your cards. Reload the page to try again.",
  cardsNotLoadedApp: "We could not load some of your cards. Pull down on Home to load them again.",
  notLoaded: "We could not load this one.",
  waiting: "This shows on Home once you add figures for it.",
  toTop: "Move to the top",
  earlier: "Move one earlier",
  later: "Move one later",
  toEnd: "Move to the end",
  takeOff: "Take off Home",
  resetOrder: "Reset to default order",
  orderReset: "Your cards and charts are back in the default order.",
  chartsNotLoaded: "We could not load your charts. Reload the page to try again.",
  saveFailed: "We could not save that change. Your page is as it was before. Try again.",
  handle: (name: string): string => `Move ${name}`,
  /** One row of the phone's list, read out with its place. */
  place: (name: string, place: number, of: number): string => `${name}, ${place} of ${of}`,
  placeHint: "Opens its choices",
  widerPlain: "Make it wider",
  narrowerPlain: "Make it narrower",
  menu: (name: string): string => `Where to move ${name}`,
  wider: (name: string): string => `Make ${name} wider`,
  narrower: (name: string): string => `Make ${name} narrower`,
  takeOffNamed: (name: string): string => `Take ${name} off Home`,
  moved: (name: string, place: number, of: number): string => `${name} is now ${place} of ${of}.`,
  added: (name: string): string => `${name} is on Home.`,
  taken: (name: string): string => `${name} is off Home.`,
  madeWider: (name: string): string => `${name} is wider.`,
  madeNarrower: (name: string): string => `${name} is narrower.`,
} as const;

export type HomeArea = "netWorth" | "budget" | "savings" | "debt" | "tax";

/** The areas "Add a card or chart" can be narrowed to, in order. */
export const HOME_AREA_NAMES: Readonly<Record<HomeArea | "all", string>> = {
  all: "All",
  netWorth: "Net worth",
  budget: "Budget and income",
  savings: "Savings and retirement",
  debt: "Debt and borrowing",
  tax: "Tax and work",
};

export const HOME_CARD_AREA: Readonly<Record<HomeSectionKey, HomeArea>> = {
  budget: "budget",
  debt: "debt",
  mortgage: "debt",
  pension: "savings",
  retirement: "savings",
  savings: "savings",
  tax: "tax",
};

export const HOME_CHART_AREA: Readonly<Record<HomeChartType, HomeArea>> = {
  pie: "budget",
  bar: "budget",
  inAndOut: "budget",
  line: "netWorth",
  steps: "netWorth",
  ownAndOwe: "netWorth",
  blocks: "netWorth",
  thenAndNow: "netWorth",
  goalMarks: "savings",
  datesAhead: "budget",
  taxSteps: "tax",
  daysWorked: "tax",
  paySplit: "budget",
  billMonths: "budget",
  debtPath: "debt",
  retirementIncome: "savings",
  pensionPath: "savings",
  homePath: "debt",
  allowances: "savings",
  invoiceMonths: "tax",
};
