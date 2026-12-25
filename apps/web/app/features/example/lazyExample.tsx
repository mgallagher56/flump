import type { DialogStandInProps } from "@repo/ui";
import { lazy, Suspense } from "react";
import type { FC } from "react";

/** Only while somebody looks around with an example, so none of it is in a page's first load. */
const parts = async () => (await import("./fetchExampleParts")).fetchExampleParts();
export const LazyExampleBar = lazy(async () => ({ default: (await parts()).ExampleBar }));
export const LazyExampleLayer = lazy(async () => ({ default: (await parts()).ExampleLayer }));
const LazyExampleNotice = lazy(async () => ({ default: (await parts()).ExampleNotice }));

/** For `DialogStandInContext`: "This is an example" in place of every form. */
export const ExampleStandIn: FC<DialogStandInProps> = (props) => (
  <Suspense fallback={null}>
    <LazyExampleNotice {...props} />
  </Suspense>
);
