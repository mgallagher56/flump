import { createContext, useContext, useEffect, useEffectEvent, useRef } from "react";
import type { ViewInstance } from "react-native";

/**
 * Brings a line that answers a press into view, given by a scrolling `Screen` (a no-op anywhere
 * else): the page scrolls only when the line is out of view, and only while what was pressed is
 * still on screen, so someone who has since scrolled away is left where they are.
 */
export const ShowInPage = createContext<(view: ViewInstance) => void>(() => {});

export const useShowInPage = () => useContext(ShowInPage);

/**
 * The ref of a view to bring into view each time `answer` changes to a new message. A save can add
 * lines above the form it was pressed in, and the page keeps its scroll offset, so everything below
 * them moves down and the answer can land under the screen's edge.
 */
export function useShowAnswerInPage(answer: string | null) {
  const view = useRef<ViewInstance>(null);
  const showInPage = useShowInPage();
  const show = useEffectEvent((shown: ViewInstance) => showInPage(shown));
  useEffect(() => {
    if (answer !== null && view.current) {
      show(view.current);
    }
  }, [answer]);
  return view;
}
