import { QUICK_ACTION_KEYS } from "@flump/api-contract";
import type { QuickActionKey } from "@flump/api-contract";
import { STRIP } from "@flump/copy/home";
import { breathingRoomValue, isFigureKnown } from "@flump/finance-engine/budget";
import { getUkCalendarDate, isCheckInDue, nextCheckInDate } from "@flump/finance-engine/check-in";
import { selectHomeStripFromRows } from "@flump/finance-engine/home-strip";
import type { HomeStrip } from "@flump/finance-engine/home-strip";
import { goalTitle } from "@flump/finance-engine/savings";
import type { SavingsGoalView } from "@flump/finance-engine/savings";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { useSession, useWidgetFigures } from "../auth/SessionProvider";
import { formatWholePounds } from "../components/Money/Money";
import { NEXT_CHECK_IN_COPY } from "../copy/homeWidgets";
import type { RolloutFeatures } from "../data/features";
import { useFeatures } from "../data/features";
import { profileEmploymentType, useProfile } from "../data/profile";
import { queryKeys } from "../data/queryKeys";
import { useWorkTimer } from "../data/workTimer";
import { useToday } from "../device/useToday";
import { useBudgetData } from "../features/budget/useBudgetData";
import type { BudgetDataState } from "../features/budget/useBudgetData";
import type { CheckInInputs } from "../features/check-in/useCheckInData";
import { useHomeData } from "../features/home/useHomeData";
import type { HomeDataState } from "../features/home/useHomeData";
import { useSavingsGoals } from "../features/savings/useSavingsGoals";
import { isPageShown, isAreaOpen } from "../navigation/pageSwitches";
import { isQuickActionAvailable, resolveMobileQuickActions } from "../navigation/quickActions";
import { DEFAULT_WIDGET_CHOICES, WIDGET_FIGURE_LABELS } from "./figureContent";
import type {
  WidgetFigure,
  WidgetFigureText,
  WidgetGoal,
  WidgetMoney,
  WidgetTimer,
} from "./figureContent";
import type { WidgetFigures, WidgetFiguresState } from "./widgetFigures";

const noSubscribe = () => () => undefined;
const OFF: WidgetFiguresState = {
  ready: false,
  choices: DEFAULT_WIDGET_CHOICES,
  gate: "off",
  day: null,
  money: null,
};
const offState = () => OFF;

/** What the widgets may show and the person's picks, following each change. */
export function useWidgetFiguresState(figures: WidgetFigures | undefined): WidgetFiguresState {
  return useSyncExternalStore(
    figures ? figures.subscribe : noSubscribe,
    figures ? figures.getState : offState,
  );
}

/**
 * Reads the saved choices whoever is signed in, so turning Hide amounts on hides the figures offline
 * too, and follows the rollout flag. True while the figures are worth reading: signed in, the area
 * open and figures on. Flags not read yet leave the widgets as they were.
 */
export function useWidgetFiguresOn(): boolean {
  const figures = useWidgetFigures();
  const signedIn = useSession()?.state.status === "signedIn";
  const { gate } = useWidgetFiguresState(figures);
  const enabled = figures !== undefined && signedIn;
  const open = useFeatures({ enabled })?.includes("homeWidget");
  useEffect(() => {
    void figures?.start();
    // Tries again after a store that could not be read (a locked iPhone); otherwise it does nothing.
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void figures?.start();
      }
    });
    return () => subscription.remove();
  }, [figures]);
  useEffect(() => {
    if (enabled && open !== undefined) {
      figures.setOpen(open);
    }
  }, [enabled, figures, open]);
  return enabled && open === true && gate !== "off";
}

/** Whether this build has home screen widgets and their area is open: Settings then lists them. */
export function useWidgetsAvailable(): boolean {
  const figures = useWidgetFigures();
  const features = useFeatures({ enabled: false });
  return figures !== undefined && features?.includes("homeWidget") === true;
}

/** Home's first card as a widget says it: a figure that leaves something out is left to the app. */
function leftOverText({ first, ratesNotice }: HomeStrip): WidgetFigureText {
  if (first.kind === "leftOver" || first.kind === "short") {
    return first.leavesOut === null && ratesNotice === null
      ? {
          label: first.kind === "short" ? STRIP.short : STRIP.leftOver,
          value: formatWholePounds(first.figure),
        }
      : "inApp";
  }
  return first.kind === "refused" ? "inApp" : "none";
}

const named = (key: WidgetFigure, value: string): WidgetFigureText => ({
  label: WIDGET_FIGURE_LABELS[key],
  value,
});

type OpenAreas = Readonly<Record<"budget" | "debt" | "goals" | "timer", boolean>>;

/**
 * The figures in the app's words, or null while they are still being read or could not be: then the
 * widgets keep what they last said, with its date. Every figure is the engine's, as Home and Budget
 * show it.
 */
export function widgetFigureTexts(
  home: HomeDataState,
  strip: HomeStrip | null,
  budget: BudgetDataState,
  open: Pick<OpenAreas, "budget" | "debt">,
): WidgetMoney["figures"] | null {
  if (home.status === "notSetUp") {
    return { breathingRoom: "none", netWorth: "none", leftOver: "none", owed: "none" };
  }
  if (home.status !== "ready" || (budget.status !== "ready" && budget.status !== "notSetUp")) {
    return null;
  }
  const cover = budget.status === "ready" ? budget.page.monthsOfCover : null;
  const owed = (): WidgetFigureText => {
    if (strip === null || !open.debt) {
      return "inApp";
    }
    return strip.second.kind === "owed"
      ? named("owed", formatWholePounds(strip.second.figure))
      : "inApp";
  };
  return {
    netWorth: home.hero
      ? {
          label: WIDGET_FIGURE_LABELS.netWorth,
          value: formatWholePounds(home.hero.netWorth),
          partial: home.hero.leftOut.length > 0,
        }
      : "none",
    leftOver: strip === null || !open.budget ? "inApp" : leftOverText(strip),
    owed: home.hero ? owed() : "none",
    breathingRoom: !open.budget
      ? "inApp"
      : cover !== null && isFigureKnown(cover)
        ? named("breathingRoom", breathingRoomValue(cover.value.months))
        : "none",
  };
}

/** One goal as Savings words it: never more saved than the amount to reach. */
export function widgetGoal(view: SavingsGoalView): WidgetGoal {
  const { target } = view;
  return {
    id: view.id,
    name: goalTitle(view),
    saved: formatWholePounds(target === null ? view.saved : Math.min(view.saved, target)),
    target: target === null ? null : formatWholePounds(target),
    percent: view.percent,
  };
}

/** "22 Dec" on this phone's calendar. */
const shortDay = (date: Date) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(date);

/** The next check-in as Overview says it. */
export function nextCheckInText(
  inputs: Pick<CheckInInputs, "checkInDay" | "latestCompletedMonth">,
  today: string,
): string {
  const schedule = {
    today,
    checkInDay: inputs.checkInDay,
    lastRecordedMonth: inputs.latestCompletedMonth,
  };
  if (isCheckInDue(schedule)) {
    return NEXT_CHECK_IN_COPY.due;
  }
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${nextCheckInDate(schedule)}T00:00:00Z`));
}

/** What is open to a profile: Overview's actions, saved ones first, and the areas the figures need. */
function openTo(
  profile: NonNullable<ReturnType<typeof useProfile>["data"]>,
  features: NonNullable<RolloutFeatures>,
): { actions: Array<QuickActionKey>; areas: OpenAreas } {
  const facts = {
    selfEmployed: profileEmploymentType(profile) === "self-employed",
    features,
    country: profile.country,
  };
  const saved = resolveMobileQuickActions(profile, features);
  const others = QUICK_ACTION_KEYS.filter(
    (key) => !saved.includes(key) && isQuickActionAvailable(profile.enabledPages, key, facts),
  );
  return {
    actions: [...saved, ...others],
    areas: {
      budget: isPageShown(profile.enabledPages, "budget", facts),
      debt: isPageShown(profile.enabledPages, "debt", facts),
      goals:
        isPageShown(profile.enabledPages, "savings", facts) && isAreaOpen(facts, "savingsGoals"),
      timer: isPageShown(profile.enabledPages, "invoicing", facts),
    },
  };
}

/** The reads each kind of figure is worked out from; saved copies of them can be days old offline. */
const SHARED_READS = [queryKeys.accounts(), queryKeys.accountDetails(), queryKeys.userProfile()];
const FIGURE_READS = [...SHARED_READS, queryKeys.budgetEntries()];
const GOAL_READS = [...SHARED_READS, queryKeys.accountGoals()];
const TIMER_READS = [queryKeys.workTimer()];

/**
 * The day the oldest of these reads was answered, so a widget never dates old figures as today's.
 * Empty while one has no answer: nothing worked out from it shows then.
 */
function useReadDay(reads: ReadonlyArray<ReadonlyArray<string>>): string {
  const queryClient = useQueryClient();
  const subscribe = useCallback(
    (listener: () => void) => queryClient.getQueryCache().subscribe(listener),
    [queryClient],
  );
  const oldest = useSyncExternalStore(subscribe, () =>
    Math.min(...reads.map((key) => queryClient.getQueryState(key)?.dataUpdatedAt ?? 0)),
  );
  return oldest === 0 ? "" : shortDay(new Date(oldest));
}

const CLOSED: OpenAreas = { budget: false, debt: false, goals: false, timer: false };
const systemNow = () => new Date();

/**
 * Hands the widgets the figures the pages show, while `useWidgetFiguresOn`. While they are hidden
 * it hands over Overview's buttons and check-in date alone; when they open again, everything.
 */
export function useWidgetFiguresSync(now: () => Date = systemNow): void {
  const figures = useWidgetFigures();
  const { gate, money } = useWidgetFiguresState(figures);
  const open = gate === "open";
  const profile = useProfile().data;
  const features = useFeatures();
  const { home, checkIn } = useHomeData(now);
  const budget = useBudgetData(now);
  const london = getUkCalendarDate(useToday(now));
  const figuresDay = useReadDay(FIGURE_READS);
  const goalsDay = useReadDay(GOAL_READS);
  const timerDay = useReadDay(TIMER_READS);
  const waiting = money === null;
  const access = useMemo(
    () => (profile && features ? openTo(profile, features) : null),
    [profile, features],
  );
  const areas = access?.areas ?? CLOSED;
  const goals = useSavingsGoals({ offline: !(open && areas.goals), now });
  const timerRead = useWorkTimer(open && areas.timer);

  const inputs = checkIn.status === "ready" ? checkIn.inputs : null;
  const checkInRead = checkIn.status;
  useEffect(() => {
    if (!figures || !access || checkInRead === "loading") {
      return;
    }
    let nextCheckIn: string | null = null;
    if (access.actions.includes("checkIn")) {
      // A read that failed takes no date away.
      nextCheckIn = inputs
        ? nextCheckInText(inputs, london)
        : checkInRead === "error"
          ? (figures.getState().day?.nextCheckIn ?? null)
          : null;
    }
    figures.setDay({ actions: access.actions, nextCheckIn });
  }, [access, checkInRead, figures, inputs, london]);

  const rows = home.status === "ready" && home.rows.status === "ready" ? home.rows.value : null;
  const strip = useMemo(
    () => rows && selectHomeStripFromRows({ ...rows, details: rows.accountDetails }),
    [rows],
  );
  const texts = useMemo(
    () => widgetFigureTexts(home, strip, budget, areas),
    [home, strip, budget, areas],
  );
  const goalViews = goals.status === "ready" ? goals.figures.goals : null;
  const running = timerRead.data?.timer;
  // Each read has answered or failed; one still on its way would flash "In Flump" on a widget.
  const settled =
    access !== null &&
    !(areas.goals && goals.status === "loading") &&
    !(areas.timer && timerRead.isPending);
  useEffect(() => {
    if (!open || !settled || !texts) {
      return;
    }
    figures?.setMoney({
      figures: texts,
      goals: areas.goals && goalViews ? goalViews.map(widgetGoal) : null,
      timer: areas.timer ? timerWords(running) : "unknown",
      updated: { figures: figuresDay, goals: goalsDay, timer: timerDay },
    });
  }, [
    areas,
    figures,
    figuresDay,
    goalViews,
    goalsDay,
    open,
    running,
    settled,
    texts,
    timerDay,
    waiting,
  ]);
}

/** The running timer by this phone's own clock and way of writing a time. */
function timerWords(
  timer: NonNullable<ReturnType<typeof useWorkTimer>["data"]>["timer"] | undefined,
): WidgetTimer {
  if (!timer) {
    return timer === null ? "none" : "unknown";
  }
  const started = new Date(timer.startedAt);
  return {
    time: new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(
      started,
    ),
    day: shortDay(started),
    client: timer.clientName,
  };
}
