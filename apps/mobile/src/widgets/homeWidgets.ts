import type { QuickActionKey } from "@flump/api-contract";
import type { AppStateStatus } from "react-native";
import { FIGURES_RESTING } from "./figureResting";
import type { FigureView, FigureWidget, FigureWidgetProps } from "./figureResting";
import { quickAddProps } from "./quickAddContent";
import type { QuickAddProps } from "./quickAddResting";

/** The app's side of the home screen widgets: what they show, and the wipe. */
export interface HomeWidgets {
  /** Shows these quick actions, in order. None: the widget only opens the app. */
  showQuickActions: (keys: ReadonlyArray<QuickActionKey>) => void;
  /** At every wipe, and on a launch with nobody signed in: nothing of the person stays on a widget. Never throws. */
  clear: () => Promise<void>;
}

/** The part of expo-widgets' widget the app uses. */
interface WidgetLike {
  updateSnapshot: (props: QuickAddProps) => void;
}

/** True for `quickAddApple.tsx` and `quickAddAndroid.tsx`, which authDeps loads by `require`. */
export function isQuickAddModule(value: unknown): value is { quickAddWidget: WidgetLike } {
  return typeof value === "object" && value !== null && "quickAddWidget" in value;
}

export function createHomeWidgets(quickAdd: WidgetLike): HomeWidgets {
  let shown: string | undefined;
  const show = (keys: ReadonlyArray<QuickActionKey>) => {
    const next = keys.join(",");
    // The phone redraws on every update, and iOS counts them, so an unchanged list sends nothing.
    if (next === shown) {
      return;
    }
    quickAdd.updateSnapshot(quickAddProps(keys));
    shown = next;
  };
  return {
    showQuickActions: show,
    async clear() {
      // Always written: what an earlier run of the app left there is not known.
      shown = undefined;
      try {
        show([]);
      } catch {
        // Must not stop the rest of a sign-out; the next launch with nobody signed in tries again.
      }
    },
  };
}

interface Scaled {
  readonly textScale: number;
}
interface Updated<Props> {
  updateSnapshot: (props: Props) => void;
}

/**
 * Android's widgets with the phone's text size, which their engine is never told, so that the
 * layouts can fit their words. `redraw` hands on a new size.
 */
export function createTextScaling(scale: () => number) {
  const again = new Set<() => void>();
  const scaled = <Props extends Scaled>(widget: Updated<Props>): Updated<Props> => {
    let last: Props | undefined;
    const updateSnapshot = (props: Props) => {
      const next = { ...props, textScale: scale() };
      widget.updateSnapshot(next);
      last = next;
    };
    again.add(() => {
      if (last && last.textScale !== scale()) {
        updateSnapshot(last);
      }
    });
    return { updateSnapshot };
  };
  const redraw = () => {
    for (const update of again) {
      update();
    }
  };
  return { scaled, redraw };
}

/** The part of React Native's `AppState` that `redrawAroundUse` needs. */
interface AppStateLike {
  addEventListener(
    type: "change",
    listener: (state: AppStateStatus) => void,
  ): { remove: () => void };
}

/**
 * Android tells no widget that the phone went light or dark, and unchanged words are never sent
 * again, so every widget is drawn again as the app starts, comes back and is left.
 */
export function redrawAroundUse(redraw: () => void, appState: AppStateLike): void {
  const safely = () => {
    try {
      redraw();
    } catch {
      // Only the colours are old; the next time tries again.
    }
  };
  safely();
  appState.addEventListener("change", (state) => {
    if (state === "active" || state === "background") {
      safely();
    }
  });
}

type FigureWidgetsLike = Readonly<
  Record<FigureWidget, { updateSnapshot: (props: FigureWidgetProps) => void }>
>;

/** True for `figureWidgetsApple.tsx` and `figureWidgetsAndroid.tsx`, loaded as Quick add's are. */
export function isFigureWidgetsModule(
  value: unknown,
): value is { figureWidgets: FigureWidgetsLike } {
  return typeof value === "object" && value !== null && "figureWidgets" in value;
}

/** Hands one figure widget its words, in its own colours. */
export const showFigureView =
  (widgets: FigureWidgetsLike) =>
  (widget: FigureWidget, view: FigureView): void =>
    widgets[widget].updateSnapshot({ ...FIGURES_RESTING[widget], ...view });
