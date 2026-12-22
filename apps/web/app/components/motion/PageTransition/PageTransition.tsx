import { usePrefersReducedMotion } from "@repo/ui";
import { ViewTransition } from "react";
import type { FC, ReactNode } from "react";
import { useMatches } from "react-router";
import { PAGE_ARRIVE, PAGE_LEAVE } from "./PageTransition.styles";

/**
 * Cross-fades from one page to the next when a link is followed inside the app (STYLE-GUIDE 11.1).
 * The top bar, the bottom bar and the footer sit outside it and stay as they are.
 *
 * It is keyed on the route, so a tab or a filter in the address, a refetch and a move between two
 * accounts redraw the page in place with no fade. A browser without view transitions, and anyone
 * who asks for reduced motion, sees the next page at once.
 */
export const PageTransition: FC<{ children: ReactNode }> = ({ children }) => {
  const still = usePrefersReducedMotion();
  const route = useMatches().at(-1)?.id;
  return (
    <ViewTransition
      default="none"
      enter={still ? "none" : PAGE_ARRIVE}
      exit={still ? "none" : PAGE_LEAVE}
      key={route}
    >
      {children}
    </ViewTransition>
  );
};
