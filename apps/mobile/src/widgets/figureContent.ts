import type { QuickActionKey } from "@flump/api-contract";
import { BREATHING_ROOM_WORDS } from "@flump/copy/budgetShared";
import { STRIP } from "@flump/copy/home";
import { PHONE } from "@flump/product";
import {
  FIGURE_WIDGETS_COPY,
  goalTarget,
  NEXT_CHECK_IN_COPY,
  partialLine,
  updatedLine,
  WIDGET_STATES_COPY,
  WORK_TIMER_WIDGET_COPY,
} from "../copy/homeWidgets";
import { EMPTY_VIEW, WIDGET_SETTINGS_URL } from "./figureResting";
import type { FigureView, FigureWidget } from "./figureResting";
import { quickAddProps } from "./quickAddContent";

/** The figures One figure and Overview choose from. */
export const WIDGET_FIGURES = ["breathingRoom", "netWorth", "leftOver", "owed"] as const;
export type WidgetFigure = (typeof WIDGET_FIGURES)[number];

/**
 * Each figure's name where its amount does not show. "Balance each month" stands in for left over
 * and short, as on Home while amounts are hidden, so the name never says which it is.
 */
export const WIDGET_FIGURE_LABELS: Readonly<Record<WidgetFigure, string>> = {
  breathingRoom: BREATHING_ROOM_WORDS.label,
  netWorth: "Net worth",
  leftOver: STRIP.hiddenLabel,
  owed: STRIP.owed,
};

/** What the person picked for the widgets, on this phone. */
export interface WidgetChoices {
  /** Figures may show on widgets. Off until turned on (owner, 23 December 2026). */
  readonly figures: boolean;
  readonly oneFigure: WidgetFigure;
  readonly overviewMain: WidgetFigure;
  readonly overviewSecond: WidgetFigure;
  /** Overview's buttons; null follows the person's quick actions. */
  readonly firstButton: QuickActionKey | null;
  readonly secondButton: QuickActionKey | null;
  /** The savings goal shown, by id; null shows the first. */
  readonly goalId: string | null;
  /** The goal's own name on its widget. Off until turned on. */
  readonly goalName: boolean;
  /** The timer's client on its widget. Off until turned on. */
  readonly clientName: boolean;
}

export const DEFAULT_WIDGET_CHOICES: WidgetChoices = {
  figures: false,
  oneFigure: "breathingRoom",
  overviewMain: "netWorth",
  overviewSecond: "breathingRoom",
  firstButton: null,
  secondButton: null,
  goalId: null,
  goalName: false,
  clientName: false,
};

/**
 * A figure in the app's own words; "none" when the person has no such figure yet; "inApp" when one
 * figure cannot say it (its area is closed, or it leaves something out that a page explains).
 */
export type WidgetFigureText =
  | {
      readonly label: string;
      readonly value: string;
      /** It leaves out something of the person's, which its page names. */
      readonly partial?: boolean;
    }
  | "none"
  | "inApp";

/** One savings goal, in the app's own words. */
export interface WidgetGoal {
  readonly id: string;
  readonly name: string;
  readonly saved: string;
  readonly target: string | null;
  /** 0 to 100, or null without an amount to reach. */
  readonly percent: number | null;
}

/** The running timer, none, or not known (it could not be read, or its area is closed). */
export type WidgetTimer =
  | { readonly time: string; readonly day: string; readonly client: string | null }
  | "none"
  | "unknown";

/** The person's money and work: only ever in hand while it may show. */
export interface WidgetMoney {
  readonly figures: Readonly<Record<WidgetFigure, WidgetFigureText>>;
  /** Null when goals could not be read, or their area is closed. */
  readonly goals: ReadonlyArray<WidgetGoal> | null;
  readonly timer: WidgetTimer;
  /** The day each was read: "22 Dec". Empty for what has not been. */
  readonly updated: { readonly figures: string; readonly goals: string; readonly timer: string };
}

/** What Overview keeps while figures are hidden: its buttons and the check-in date hold none. */
export interface WidgetDay {
  /** "1 January", "Ready now", or null when check-ins are not in use. */
  readonly nextCheckIn: string | null;
  /** Every quick action open to the person, their saved ones first. */
  readonly actions: ReadonlyArray<QuickActionKey>;
}

export type FigureViews = Readonly<Record<FigureWidget, FigureView>>;

/**
 * What the widgets may show now. "off": not turned on. "hidden": Hide amounts is on.
 * "open": the figures themselves.
 */
export type WidgetGate = "off" | "hidden" | "open";

const FIGURE_URL: Readonly<Record<WidgetFigure, string>> = {
  breathingRoom: `${PHONE.scheme}://page/budget`,
  netWorth: `${PHONE.scheme}://`,
  leftOver: `${PHONE.scheme}://page/budget`,
  owed: `${PHONE.scheme}://page/debt`,
};
const GOALS_URL = `${PHONE.scheme}://page/savings`;
const TIMER_URL = `${PHONE.scheme}://page/invoicing`;

/** A view with words in place of its figure. */
const words = (title: string, value: string, foot: string, openUrl: string): FigureView => ({
  ...EMPTY_VIEW,
  title,
  value,
  foot,
  openUrl,
});
const hiddenView = (title: string, url: string) =>
  words(title, WIDGET_STATES_COPY.hidden, WIDGET_STATES_COPY.hiddenFoot, url);
const inAppView = (title: string, url: string) =>
  words(title, WIDGET_STATES_COPY.inApp, WIDGET_STATES_COPY.hiddenFoot, url);
const noneView = (title: string, url: string) =>
  words(title, WIDGET_STATES_COPY.none, WIDGET_STATES_COPY.noneFoot, url);
const offView = (title: string) =>
  words(title, WIDGET_STATES_COPY.off, WIDGET_STATES_COPY.offFoot, WIDGET_SETTINGS_URL);

/** Overview's two buttons: the picks still open to the person, filled up from their quick actions. */
export function overviewButtons(
  choices: Pick<WidgetChoices, "firstButton" | "secondButton">,
  actions: ReadonlyArray<QuickActionKey>,
): Array<QuickActionKey> {
  const open = (key: QuickActionKey | null) => (key && actions.includes(key) ? key : undefined);
  const picked = open(choices.secondButton);
  const first = open(choices.firstButton) ?? actions.find((key) => key !== picked);
  const second = picked === first ? undefined : picked;
  return [first, second ?? actions.find((key) => key !== first)].filter((key) => key !== undefined);
}

function figureView(key: WidgetFigure, money: WidgetMoney): FigureView {
  const text = money.figures[key];
  if (text === "none") {
    return noneView(WIDGET_FIGURE_LABELS[key], FIGURE_URL[key]);
  }
  if (text === "inApp") {
    return inAppView(WIDGET_FIGURE_LABELS[key], FIGURE_URL[key]);
  }
  return {
    ...words(
      text.label,
      text.value,
      text.partial ? partialLine(money.updated.figures) : updatedLine(money.updated.figures),
      FIGURE_URL[key],
    ),
    personal: true,
  };
}

function goalView(choices: WidgetChoices, { goals, updated }: WidgetMoney): FigureView {
  const title = FIGURE_WIDGETS_COPY.savingsGoal.title;
  if (goals === null) {
    return inAppView(title, GOALS_URL);
  }
  const picked = goals.find(({ id }) => id === choices.goalId);
  const goal = picked ?? goals[0];
  // The first goal stands in for a picked one since deleted, without the name nobody chose to show.
  const named = choices.goalName && (picked !== undefined || choices.goalId === null);
  if (!goal) {
    return noneView(title, GOALS_URL);
  }
  return {
    ...words(named ? goal.name : title, goal.saved, updatedLine(updated.goals), GOALS_URL),
    personal: true,
    target: goal.target === null ? "" : goalTarget(goal.target),
    percent: goal.percent ?? -1,
  };
}

function timerView(choices: WidgetChoices, { timer, updated }: WidgetMoney): FigureView {
  const title = FIGURE_WIDGETS_COPY.workTimer.title;
  const copy = WORK_TIMER_WIDGET_COPY;
  if (timer === "unknown") {
    return { ...inAppView(title, TIMER_URL), button: copy.open };
  }
  if (timer === "none") {
    return {
      ...words(title, copy.idle, updatedLine(updated.timer), TIMER_URL),
      button: copy.start,
    };
  }
  const foot =
    choices.clientName && timer.client
      ? copy.client(timer.client, timer.day)
      : copy.running(timer.day);
  return {
    ...words(title, copy.since(timer.time), foot, TIMER_URL),
    personal: true,
    button: copy.stop,
  };
}

const isPartial = ({ foot }: FigureView) => foot.startsWith(partialLine("").trimEnd());

/** Overview around its main figure: the second figure, the next check-in and the buttons. */
function overviewView(
  main: FigureView,
  second: FigureView,
  choices: WidgetChoices,
  day: WidgetDay | null,
): FigureView {
  const nextCheckIn = day?.nextCheckIn ?? null;
  return {
    ...main,
    // Dated by whichever is a real figure, and one that leaves something out says so.
    foot: isPartial(second) || (second.personal && !main.personal) ? second.foot : main.foot,
    // The rows count too: a figure in either place is the person's.
    personal: main.personal || second.personal,
    rows: [
      { label: second.title, value: second.value },
      ...(nextCheckIn === null ? [] : [{ label: NEXT_CHECK_IN_COPY.label, value: nextCheckIn }]),
    ],
    actions: quickAddProps(overviewButtons(choices, day?.actions ?? [])).actions,
  };
}

/** Open, with nothing read yet: every figure is left to the app. */
const UNREAD: WidgetMoney = {
  figures: { breathingRoom: "inApp", netWorth: "inApp", leftOver: "inApp", owed: "inApp" },
  goals: null,
  timer: "unknown",
  updated: { figures: "", goals: "", timer: "" },
};

/** What every figure widget is handed. Only an open gate shows a figure. */
export function figureViews(
  gate: WidgetGate,
  choices: WidgetChoices,
  day: WidgetDay | null,
  read: WidgetMoney | null,
): FigureViews {
  const { oneFigure, overviewMain, overviewSecond } = choices;
  if (gate === "off") {
    return {
      oneFigure: offView(FIGURE_WIDGETS_COPY.oneFigure.title),
      savingsGoal: offView(FIGURE_WIDGETS_COPY.savingsGoal.title),
      workTimer: offView(FIGURE_WIDGETS_COPY.workTimer.title),
      overview: offView(FIGURE_WIDGETS_COPY.overview.title),
    };
  }
  if (gate === "hidden") {
    const hidden = (key: WidgetFigure) => hiddenView(WIDGET_FIGURE_LABELS[key], FIGURE_URL[key]);
    return {
      oneFigure: hidden(oneFigure),
      savingsGoal: hiddenView(FIGURE_WIDGETS_COPY.savingsGoal.title, GOALS_URL),
      workTimer: {
        ...hiddenView(FIGURE_WIDGETS_COPY.workTimer.title, TIMER_URL),
        button: WORK_TIMER_WIDGET_COPY.open,
      },
      overview: overviewView(hidden(overviewMain), hidden(overviewSecond), choices, day),
    };
  }
  const money = read ?? UNREAD;
  return {
    oneFigure: figureView(oneFigure, money),
    savingsGoal: goalView(choices, money),
    workTimer: timerView(choices, money),
    overview: overviewView(
      figureView(overviewMain, money),
      figureView(overviewSecond, money),
      choices,
      day,
    ),
  };
}
