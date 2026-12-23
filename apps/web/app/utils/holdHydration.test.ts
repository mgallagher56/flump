import { expect, it } from "vite-plus/test";
import { holdHydration, hydrationHolds } from "./holdHydration";

it("waits for every hold, and a failed one does not stop the page", async () => {
  const { promise: slow, resolve: finish } = Promise.withResolvers<void>();
  holdHydration(Promise.reject(new Error("offline")));
  holdHydration(slow);
  let ready = false;
  const waiting = hydrationHolds().then(() => {
    ready = true;
  });
  await Promise.resolve();
  expect(ready).toBe(false);
  finish();
  await waiting;
  expect(ready).toBe(true);
});
