import { createContext, useCallback, useContext, useId, useMemo, useState } from "react";
import type { FC, FocusEvent, KeyboardEvent, ReactNode, RefCallback } from "react";
import { VisuallyHidden } from "../VisuallyHidden";
import { figureWorkingGroupRecipe } from "./FigureWorkingGroup.styles";

/** Read to a screen reader after each grouped trigger's name, so the arrow keys can be found. */
export const FIGURE_WORKING_GROUP_HINT =
  "Use the arrow keys to move to how the other figures are worked out.";

interface FigureWorkingGroupContextValue {
  register: (trigger: HTMLElement) => () => void;
  /** The one trigger Tab reaches, or null before the triggers have mounted. */
  tabStop: HTMLElement | null;
  choose: (trigger: HTMLElement) => void;
  move: (from: HTMLElement, key: string) => boolean;
  hintId: string | undefined;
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
}

/**
 * Makes the "How this is worked out" triggers inside it one Tab stop (a roving tabindex, as in the
 * WAI-ARIA toolbar pattern): Tab reaches one trigger, the arrow keys move between them (Right and
 * Down forward, Left and Up back, wrapping; Home and End to the first and last), and Enter or Space
 * opens the focused one as before. Tab comes back to the trigger last used.
 *
 * The triggers sit in different cards (a hero figure and its KPI strip), so the group renders no
 * box of its own (`display: contents`) and keeps the page's layout. Each grouped trigger keeps its
 * figure-specific name and is described by a hint that names the arrow keys. A single trigger
 * stays an ordinary Tab stop, and before the page hydrates every trigger is one.
 */
export const FigureWorkingGroup: FC<FigureWorkingGroupProps> = ({ children }) => {
  // The mounted triggers in document order.
  const [triggers, setTriggers] = useState<ReadonlyArray<HTMLElement>>([]);
  const [chosen, setChosen] = useState<HTMLElement | null>(null);
  const hintId = useId();

  const register = useCallback((trigger: HTMLElement) => {
    setTriggers((current) => [...current, trigger].sort(byDocumentOrder));
    return () => {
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

  const value = useMemo<FigureWorkingGroupContextValue>(
    () => ({
      register,
      tabStop: chosen && triggers.includes(chosen) ? chosen : (triggers[0] ?? null),
      choose: setChosen,
      move,
      hintId: triggers.length > 1 ? hintId : undefined,
    }),
    [chosen, hintId, move, register, triggers],
  );

  return (
    <FigureWorkingGroupContext.Provider value={value}>
      <div className={figureWorkingGroupRecipe()} data-figure-working-group="">
        {children}
        <VisuallyHidden id={hintId}>{FIGURE_WORKING_GROUP_HINT}</VisuallyHidden>
      </div>
    </FigureWorkingGroupContext.Provider>
  );
};

/** Props a trigger spreads onto its button to join the group around it. */
export interface FigureWorkingGroupItemProps {
  ref: RefCallback<HTMLElement>;
  tabIndex: number;
  "aria-describedby": string | undefined;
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
  const { tabStop, choose, move, hintId } = group;
  return {
    ref,
    // Until the triggers have mounted there is no tab stop, so each stays reachable.
    tabIndex: tabStop === null || tabStop === element ? 0 : -1,
    "aria-describedby": hintId,
    onFocus: (event) => choose(event.currentTarget),
    onKeyDown: (event) => {
      if (move(event.currentTarget, event.key)) {
        event.preventDefault();
      }
    },
  };
}
