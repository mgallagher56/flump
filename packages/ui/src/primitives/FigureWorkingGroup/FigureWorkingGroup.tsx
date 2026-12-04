import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { FC, FocusEvent, KeyboardEvent, ReactNode, RefCallback } from "react";
import { figureWorkingGroupRecipe } from "./FigureWorkingGroup.styles";

interface FigureWorkingGroupContextValue {
  register: (trigger: HTMLElement) => () => void;
  /** The one trigger Tab reaches, or null before the triggers have mounted. */
  tabStop: HTMLElement | null;
  choose: (trigger: HTMLElement) => void;
  move: (from: HTMLElement, key: string) => boolean;
}

const FigureWorkingGroupContext = createContext<FigureWorkingGroupContextValue | null>(null);

const byDocumentOrder = (a: HTMLElement, b: HTMLElement) =>
  a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;

/** The index the key moves focus to in a list of `count` triggers, or null for any other key. */
function nextIndex(key: string, index: number, count: number): number | null {
  const last = count - 1;
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return index === last ? 0 : index + 1;
    case "ArrowLeft":
    case "ArrowUp":
      return index === 0 ? last : index - 1;
    case "Home":
      return 0;
    case "End":
      return last;
    default:
      return null;
  }
}

export interface FigureWorkingGroupProps {
  children: ReactNode;
  /**
   * The toolbar's accessible name, read before the first trigger's own name: what the figures
   * are, in sentence case ("How your pension figures are worked out").
   */
  label: string;
}

/**
 * Makes the "How this is worked out" triggers inside it one Tab stop (a roving tabindex, as in the
 * WAI-ARIA toolbar pattern): Tab reaches one trigger, the arrow keys move between them (Right and
 * Down forward, Left and Up back, wrapping; Home and End to the first and last), and Enter or Space
 * opens the focused one as before. Tab comes back to the trigger last used. If the focused
 * trigger unmounts (its card goes to loading), focus moves to the trigger that becomes the Tab stop.
 *
 * The triggers sit in different cards (a hero figure and its KPI strip), so the group renders no
 * box of its own (`display: contents`) and keeps the page's layout. It is a named `toolbar`, which
 * tells a screen reader the arrow keys move within it; Chromium keeps a `display: contents` element
 * with a role in the accessibility tree. Each grouped trigger keeps its figure-specific name. A
 * single trigger stays an ordinary Tab stop, and before the page hydrates every trigger is one.
 */
export const FigureWorkingGroup: FC<FigureWorkingGroupProps> = ({ children, label }) => {
  // The mounted triggers in document order.
  const [triggers, setTriggers] = useState<ReadonlyArray<HTMLElement>>([]);
  const [chosen, setChosen] = useState<HTMLElement | null>(null);
  // Set when the focused trigger unmounts, so focus follows to the new Tab stop.
  const refocus = useRef(false);

  const register = useCallback((trigger: HTMLElement) => {
    setTriggers((current) => [...current, trigger].sort(byDocumentOrder));
    return () => {
      // Ref cleanup runs before React removes the node, so it still holds focus here.
      if (trigger.ownerDocument.activeElement === trigger) {
        refocus.current = true;
      }
      setTriggers((current) => current.filter((t) => t !== trigger));
      setChosen((current) => (current === trigger ? null : current));
    };
  }, []);

  const move = useCallback(
    (from: HTMLElement, key: string) => {
      const index = triggers.indexOf(from);
      if (index === -1 || triggers.length < 2) {
        return false;
      }
      const target = triggers[nextIndex(key, index, triggers.length) ?? -1];
      if (!target) {
        return false;
      }
      setChosen(target);
      target.focus();
      return true;
    },
    [triggers],
  );

  const tabStop = chosen && triggers.includes(chosen) ? chosen : (triggers[0] ?? null);

  useLayoutEffect(() => {
    if (!refocus.current) {
      return;
    }
    refocus.current = false;
    const active = tabStop?.ownerDocument.activeElement;
    // Only when focus was lost with the trigger, never taken from somewhere the person moved it.
    if (tabStop?.isConnected && (!active || active === tabStop.ownerDocument.body)) {
      tabStop.focus();
    }
  }, [tabStop, triggers]);

  const value = useMemo<FigureWorkingGroupContextValue>(
    () => ({ register, tabStop, choose: setChosen, move }),
    [move, register, tabStop],
  );

  return (
    <FigureWorkingGroupContext.Provider value={value}>
      <div
        aria-label={label}
        className={figureWorkingGroupRecipe()}
        data-figure-working-group=""
        role="toolbar"
      >
        {children}
      </div>
    </FigureWorkingGroupContext.Provider>
  );
};

/** Props a trigger spreads onto its button to join the group around it. */
export interface FigureWorkingGroupItemProps {
  ref: RefCallback<HTMLElement>;
  tabIndex: number;
  onFocus: (event: FocusEvent<HTMLElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

/**
 * Joins the nearest `FigureWorkingGroup`. A trigger outside any group gets null and stays an
 * ordinary Tab stop. Used by `FigureWorking`.
 */
export function useFigureWorkingGroupItem(): FigureWorkingGroupItemProps | null {
  const group = useContext(FigureWorkingGroupContext);
  const [element, setElement] = useState<HTMLElement | null>(null);
  const register = group?.register;
  const ref = useCallback<RefCallback<HTMLElement>>(
    (trigger) => {
      if (!trigger || !register) {
        return;
      }
      setElement(trigger);
      const unregister = register(trigger);
      return () => {
        unregister();
        setElement(null);
      };
    },
    [register],
  );
  if (!group) {
    return null;
  }
  const { tabStop, choose, move } = group;
  return {
    ref,
    // Until the triggers have mounted there is no tab stop, so each stays reachable.
    tabIndex: tabStop === null || tabStop === element ? 0 : -1,
    onFocus: (event) => choose(event.currentTarget),
    onKeyDown: (event) => {
      if (move(event.currentTarget, event.key)) {
        event.preventDefault();
      }
    },
  };
}
