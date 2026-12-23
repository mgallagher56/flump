import { isQuickActionKey } from "@flump/api-contract";
import type { SecureStoreLike } from "../auth/tokenStore";
import { WIDGET_CHOICES_KEY } from "../device/storageKeys";
import { DEFAULT_WIDGET_CHOICES, figureViews, WIDGET_FIGURES } from "./figureContent";
import type {
  WidgetChoices,
  WidgetDay,
  WidgetFigure,
  WidgetGate,
  WidgetMoney,
} from "./figureContent";
import type { FigureView, FigureWidget } from "./figureResting";

/**
 * Whether the home screen widgets may show figures, and the one way a figure reaches them (F4;
 * owner, 23 December 2026: "Off at first, hidden with App lock").
 *
 * A widget shows on a home screen nobody has unlocked Flump for, and the phone keeps its words
 * unsealed. So this listens to App lock and Hide amounts itself, not through a page: the moment
 * either goes on, "Hidden" is written over the figures, whatever is on screen. Rules it keeps:
 * - Off until switched on. A choice that cannot be read counts as off.
 * - Hidden unless both App lock and Hide amounts are known to be off. While either is still being
 *   read at launch nothing is written, so an unlocked widget does not flash "Hidden".
 * - The figures live in memory only while they may show, and are asked for again after.
 * - Off for the phone while its rollout area is closed (`setOpen`), whatever was chosen.
 * - `clear` (every wipe, and a launch with nobody signed in) forgets the choices and the figures.
 */

/** A device switch as `AppLock` and `HideAmounts` share it. */
interface Guard {
  getPhase: () => string;
  subscribe: (listener: () => void) => () => void;
}

export interface WidgetFiguresState {
  /** False until the saved choices are read. */
  readonly ready: boolean;
  readonly choices: WidgetChoices;
  readonly gate: WidgetGate;
  readonly day: WidgetDay | null;
  /** Null unless figures may show and have been read. */
  readonly money: WidgetMoney | null;
}

export interface WidgetFigures {
  getState: () => WidgetFiguresState;
  subscribe: (listener: () => void) => () => void;
  /**
   * Reads the saved choices once. When the store cannot be read the widgets say "Off", and the next
   * call tries again.
   */
  start(): Promise<void>;
  /** Changes some choices at once, then stores them. */
  choose(changes: Partial<WidgetChoices>): Promise<void>;
  /** The figures as last read by the signed-in app. Dropped unless they may show. */
  setMoney(money: WidgetMoney): void;
  /** Overview's buttons and check-in date, which show while figures are hidden too. */
  setDay(day: WidgetDay): void;
  /** Whether the rollout flags have the widgets open. Closed shows "Off" and keeps the choices. */
  setOpen(open: boolean): void;
  /** Drops the figures and blanks the widgets, keeping the choices: Flump holds no figures now. */
  forget(): Promise<void>;
  clear(): Promise<void>;
}

export interface WidgetFiguresDeps {
  store: SecureStoreLike;
  accessible: number;
  hideAmounts: Guard;
  appLock?: Guard;
  /** Hands one widget its words. May throw. */
  show: (widget: FigureWidget, view: FigureView) => void;
}

const isFigure = (value: unknown): value is WidgetFigure =>
  WIDGET_FIGURES.some((known) => known === value);

/** The saved choices, with the default for anything this build cannot read. */
export function parseWidgetChoices(saved: string | null): WidgetChoices {
  let value: unknown;
  try {
    value = JSON.parse(saved ?? "{}");
  } catch {
    return DEFAULT_WIDGET_CHOICES;
  }
  if (typeof value !== "object" || value === null) {
    return DEFAULT_WIDGET_CHOICES;
  }
  const entries = new Map<string, unknown>(Object.entries(value));
  const pick = (key: "oneFigure" | "overviewMain" | "overviewSecond"): WidgetFigure => {
    const chosen = entries.get(key);
    return isFigure(chosen) ? chosen : DEFAULT_WIDGET_CHOICES[key];
  };
  const button = (key: "firstButton" | "secondButton") => {
    const chosen = entries.get(key);
    return isQuickActionKey(chosen) ? chosen : null;
  };
  const goalId = entries.get("goalId");
  return {
    figures: entries.get("figures") === true,
    oneFigure: pick("oneFigure"),
    overviewMain: pick("overviewMain"),
    overviewSecond: pick("overviewSecond"),
    firstButton: button("firstButton"),
    secondButton: button("secondButton"),
    goalId: typeof goalId === "string" ? goalId : null,
    goalName: entries.get("goalName") === true,
    clientName: entries.get("clientName") === true,
  };
}

const WIDGETS: ReadonlyArray<FigureWidget> = ["oneFigure", "workTimer", "savingsGoal", "overview"];

export function createWidgetFigures(deps: WidgetFiguresDeps): WidgetFigures {
  const options = { keychainAccessible: deps.accessible };
  const guards = [deps.hideAmounts, ...(deps.appLock ? [deps.appLock] : [])];
  let ready = false;
  let unreadable = false;
  /** What shows may hold what was just turned off: the next write does not wait for new figures. */
  let overwrite = false;
  let saving: Promise<unknown> = Promise.resolve();
  let choices = DEFAULT_WIDGET_CHOICES;
  let open = true;
  let day: WidgetDay | null = null;
  let money: WidgetMoney | null = null;
  const written = new Map<FigureWidget, string>();
  let state: WidgetFiguresState = { ready, choices, gate: "off", day, money };
  const listeners = new Set<() => void>();

  function gateNow(): WidgetGate {
    if (!choices.figures || !open) {
      return "off";
    }
    return guards.every((guard) => guard.getPhase() === "off") ? "open" : "hidden";
  }

  /** Still being read at launch, with nothing yet saying to hide. */
  const undecided = () =>
    guards.some((guard) => guard.getPhase() === "checking") &&
    guards.every((guard) => ["checking", "off"].includes(guard.getPhase()));

  /** Each widget whose words changed: iOS counts updates, so an unchanged one sends nothing. */
  function write() {
    const views = figureViews(state.gate, choices, day, money);
    for (const widget of WIDGETS) {
      const words = JSON.stringify(views[widget]);
      if (words !== written.get(widget)) {
        // Forgotten first: one the phone refuses is tried again with the next change.
        written.delete(widget);
        try {
          deps.show(widget, views[widget]);
          written.set(widget, words);
        } catch {
          // Must not stop the other widgets, or the rest of a sign-out.
        }
      }
    }
  }

  function update() {
    const gate = gateNow();
    if (gate !== "open") {
      money = null;
    }
    const next = { ready, choices, gate, day, money };
    if (JSON.stringify(next) !== JSON.stringify(state)) {
      state = next;
      for (const listener of listeners) {
        listener();
      }
    }
    // Open with no figures yet: they are on their way, and what shows was allowed when written.
    const waiting = gate === "open" && money === null && !overwrite;
    // Something to take off never waits for the guards: on the terms screen nothing reads them.
    const early = gate !== "off" && undecided() && !overwrite;
    if ((ready || unreadable) && !early && !waiting) {
      write();
      overwrite = false;
    }
  }

  for (const guard of guards) {
    guard.subscribe(update);
  }

  /**
   * One at a time and in order, so a quick on and off ends off. A choice that cannot be stored must
   * not leave an older one to turn figures back on, so what was there is removed or emptied.
   */
  function save(): Promise<void> {
    const words = JSON.stringify(choices);
    const isDefault = words === JSON.stringify(DEFAULT_WIDGET_CHOICES);
    const { store } = deps;
    const steps = [
      ...(isDefault ? [] : [() => store.setItemAsync(WIDGET_CHOICES_KEY, words, options)]),
      () => store.deleteItemAsync(WIDGET_CHOICES_KEY, options),
      () => store.setItemAsync(WIDGET_CHOICES_KEY, "", options),
    ];
    const run = saving.then(async () => {
      for (const step of steps) {
        try {
          await step();
          return;
        } catch {
          // The next step, or in force until the app is next started.
        }
      }
    });
    saving = run;
    return run;
  }

  async function start() {
    if (ready) {
      return;
    }
    let saved: string | null;
    try {
      saved = await deps.store.getItemAsync(WIDGET_CHOICES_KEY, options);
    } catch {
      if (!ready) {
        unreadable = true;
        update();
      }
      return;
    }
    // Chosen or cleared while the store was read: that stands.
    if (!ready) {
      ready = true;
      choices = parseWidgetChoices(saved);
      update();
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start,
    async choose(changes) {
      ready = true;
      choices = { ...choices, ...changes };
      overwrite = true;
      update();
      await save();
    },
    setMoney(next) {
      money = next;
      update();
    },
    setDay(next) {
      day = next;
      update();
    },
    setOpen(next) {
      open = next;
      update();
    },
    async forget() {
      money = null;
      overwrite = true;
      // Before the choices are read it is not known whether figures show: read them first.
      await start();
      update();
    },
    async clear() {
      ready = true;
      choices = DEFAULT_WIDGET_CHOICES;
      day = null;
      money = null;
      // Always written: what an earlier run of the app left there is not known.
      written.clear();
      update();
      await save();
    },
  };
}
