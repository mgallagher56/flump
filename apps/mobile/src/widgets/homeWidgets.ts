import type { QuickActionKey } from "@flump/api-contract";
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
