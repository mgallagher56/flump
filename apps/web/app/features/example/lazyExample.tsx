import type { DialogStandInProps } from "@repo/ui";
import { lazy, Suspense, useEffect } from "react";
import type { FC } from "react";

/** Only while somebody looks around with an example, so none of it is in a page's first load. */
const parts = async () => (await import("./fetchExampleParts")).fetchExampleParts();
export const LazyExampleBar = lazy(async () => ({ default: (await parts()).ExampleBar }));
export const LazyExampleLayer = lazy(async () => ({ default: (await parts()).ExampleLayer }));
const LazyExampleNotice = lazy(async () => ({ default: (await parts()).ExampleNotice }));

/**
 * Fetches them early on the page to pick an example, so they are there with the first figure. The
 * app shell calls it: a second place that fetches them splits files every page loads.
 */
export function useExamplePartsEarly(routeId: string | undefined): void {
  const isPicking = routeId === "routes/example._index";
  useEffect(() => {
    if (isPicking) {
      // A failed fetch is tried again when the example opens.
      parts().catch(() => undefined);
    }
  }, [isPicking]);
}

/** For `DialogStandInContext`: "This is an example" in place of every form. */
export const ExampleStandIn: FC<DialogStandInProps> = (props) => (
  <Suspense fallback={null}>
    <LazyExampleNotice {...props} />
  </Suspense>
);
