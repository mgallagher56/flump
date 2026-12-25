import type { ExampleId } from "@flump/copy/example";
import { createContext, useContext } from "react";
import { sayNotSaved } from "~/services/exampleRefusal";

/** The example somebody with no account is looking around with, and the ones to switch between. */
export interface ExampleShown {
  id: ExampleId;
  offered: ReadonlyArray<ExampleId>;
  /** Its figures as the switch lists them, worked out on the server so no page loads the workings. */
  details: ReadonlyArray<{ label: string; value: string }>;
}

/** Provided by the app shell from the root loader's answer; null in the signed-in app. */
export const ExampleContext = createContext<ExampleShown | null>(null);

/** The example on show, or null in the signed-in app and for anybody else. */
export function useExample(): ExampleShown | null {
  return useContext(ExampleContext);
}

/**
 * For a button that opens a form inside the page, or saves as it is pressed. Call it first: in an
 * example it opens "This is an example" and answers true, and the button stops there. A form in a
 * dialog or a sheet needs nothing, because `DialogStandInContext` puts the notice in its place.
 */
export function useSaidNotSaved(): () => boolean {
  const isExample = useExample() !== null;
  return () => {
    if (isExample) {
      sayNotSaved();
    }
    return isExample;
  };
}
