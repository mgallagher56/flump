import type { QuickActionKey } from "@flump/api-contract";

/**
 * The phone's home screen widgets (F4): their names in the phone's widget picker, and their words.
 * The product's name is typed out, not read from `@flump/copy/brand`: src/widgets/quickAddResting.ts
 * reads this file where no package can be loaded. quickAdd.test.ts holds it to the brand's.
 */
export const QUICK_ADD_WIDGET_COPY = {
  /** The widget's name in the picker. */
  title: "Quick add",
  /** What the picker says about it. */
  description: "Your quick actions, one tap from your home screen.",
  /** Signed out, or with no quick actions picked. */
  open: "Open Flump",
  openHint: "Your quick actions show here when you are signed in.",
} as const;

/** A quick action's words on a widget button, which holds two short lines. */
export const QUICK_ACTION_SHORT_LABELS: Readonly<Record<QuickActionKey, string>> = {
  addAccount: "Add account",
  addExpense: "Add expense",
  logWork: "Log work",
  checkIn: "Check-in",
  addDebt: "Add debt",
  addPensionPot: "Add pension",
  addSavingsAccount: "Add savings",
};

/** The widgets that can show figures: their names and what the phone's widget list says of them. */
export const FIGURE_WIDGETS_COPY = {
  oneFigure: { title: "One figure", description: "One figure you choose, such as net worth." },
  workTimer: { title: "Work timer", description: "Whether your work timer is running." },
  savingsGoal: { title: "Savings goal", description: "How much is saved towards one goal." },
  overview: { title: "Overview", description: "Two figures, your next check-in and two buttons." },
} as const;

/** What the widgets say in place of a figure. */
export const WIDGET_STATES_COPY = {
  /** App lock or Hide amounts is on. */
  hidden: "Hidden",
  hiddenFoot: "Open Flump to see it",
  /** Figures on widgets are off, or nobody is signed in. */
  off: "Off",
  offFoot: "Turn on in Flump, Settings",
  /** On, but the person has no such figure yet. */
  none: "Not set",
  noneFoot: "Add it in Flump",
  /** Flump cannot say it in one figure, or has not read it. */
  inApp: "In Flump",
} as const;

export const WORK_TIMER_WIDGET_COPY = {
  since: (time: string) => `Since ${time}`,
  running: (day: string) => `Running from ${day}`,
  client: (name: string, day: string) => `${name}, from ${day}`,
  idle: "No timer running",
  /** Both open the Work log, where the timer is started and stopped. */
  start: "Start",
  stop: "Stop",
  open: "Open",
} as const;

export const NEXT_CHECK_IN_COPY = { label: "Next check-in", due: "Ready now" } as const;
/** "What you owe" with no debts saved. */
export const OWED_COPY = { none: "None added" } as const;

export const updatedLine = (day: string): string => `Updated ${day}`;
export const goalTarget = (amount: string): string => `of ${amount}`;

/**
 * Settings, Home screen: what the widgets show. The words say "home screen", as the copy guide keeps
 * "widget" out of the app.
 */
export const WIDGET_SETTINGS_COPY = {
  title: "Home screen",
  show: "Show figures on your home screen",
  showHint:
    "Off until you turn it on. Your home screen can be read without opening Flump, by anyone who can see your phone.",
  hiddenNow: "App lock or Hide amounts is on, so your home screen says Hidden in place of figures.",
  hiddenRule:
    "Your home screen says Hidden in place of figures while App lock or Hide amounts is on.",
  add: "To add one of these, press and hold an empty part of your home screen, then look for Flump.",
  figure: "Figure",
  goal: "Goal",
  firstGoal: "Your first goal",
  goalName: "Show the goal's name",
  clientName: "Show the client's name",
  timerHint: "Start and Stop open Flump, which saves the time to your work log.",
  mainFigure: "Main figure",
  secondFigure: "Second figure",
  firstButton: "First button",
  secondButton: "Second button",
  previewLabel: (widget: string) => `${widget} preview`,
} as const;
