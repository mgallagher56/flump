import { memorySecureStore } from "../device/localNotifications";
import type { WidgetChoices } from "../widgets/figureContent";
import type { FigureView, FigureWidget } from "../widgets/figureResting";
import { createWidgetFigures } from "../widgets/widgetFigures";

/** A switch as the widgets see App lock and Hide amounts, which a test can change. */
export function fakeGuard(initial = "off") {
  let phase = initial;
  const listeners = new Set<() => void>();
  return {
    getPhase: () => phase,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(next: string) {
      phase = next;
      for (const listener of listeners) {
        listener();
      }
    },
  };
}

/** The real controller over a memory store, with the words each widget was last handed. */
export async function fakeWidgetFigures(choices: Partial<WidgetChoices> = {}, hide = "off") {
  const shown = new Map<FigureWidget, FigureView>();
  const hideAmounts = fakeGuard(hide);
  const figures = createWidgetFigures({
    store: memorySecureStore({}),
    accessible: 1,
    hideAmounts,
    show: (widget, view) => shown.set(widget, view),
  });
  await figures.start();
  await figures.choose(choices);
  return { figures, shown, hideAmounts };
}
