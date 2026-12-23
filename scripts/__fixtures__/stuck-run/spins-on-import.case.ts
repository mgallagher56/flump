import { it } from "vite-plus/test";

/** Blocks the thread before any test is known. */
const spin = (): void => {
  for (;;) {
    // Never gives the thread back.
  }
};
spin();

it("is never reached", () => {});
