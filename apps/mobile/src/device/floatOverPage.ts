import { createContext, useContext, useLayoutEffect } from "react";
import type { ReactNode } from "react";

/** Puts something over the foot of the page, and gives back what takes it away again. */
type FloatOverPage = (node: ReactNode) => () => void;

/**
 * Given by the nearest `Screen`; null outside one, where there is no page to float over, and while a
 * screen reader is on, when nothing goes by itself.
 */
export const FloatOverPageContext = createContext<FloatOverPage | null>(null);

/**
 * Floats `node` over the foot of the page while it is not null, so something that comes and goes by
 * itself never moves what is being read or pressed. Keep `node` the same between renders (`useMemo`).
 */
export function useFloatOverPage(node: ReactNode): void {
  const float = useContext(FloatOverPageContext);
  useLayoutEffect(() => (node ? float?.(node) : undefined), [float, node]);
}
