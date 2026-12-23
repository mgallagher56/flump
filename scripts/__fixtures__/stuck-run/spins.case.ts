import { it } from "vite-plus/test";

it("never ends", () => {
  for (;;) {
    // Blocks the thread, so no test limit can fire.
  }
});
