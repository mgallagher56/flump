import { fireEvent } from "@testing-library/react";
import type { FC, ReactNode } from "react";
import { expect, vi } from "vite-plus/test";
import { ExampleContext } from "~/hooks/useExample";
import { onExampleRefusal } from "~/services/exampleRefusal";

const RENTING = { id: "renting", offered: ["renting", "mortgage"], details: [] } as const;

/** What it holds is drawn as somebody looking around with an example sees it. */
export const InExample: FC<{ children: ReactNode }> = ({ children }) => (
  <ExampleContext.Provider value={RENTING}>{children}</ExampleContext.Provider>
);

/** Presses a button that would open a form or save: it says that nothing is saved, once. */
export function expectNotSaved(button: HTMLElement): void {
  const said = vi.fn();
  onExampleRefusal(said);
  fireEvent.click(button);
  onExampleRefusal(null);
  expect(said).toHaveBeenCalledOnce();
}
