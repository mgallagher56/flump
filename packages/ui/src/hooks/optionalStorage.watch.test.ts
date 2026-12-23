import { expect, it } from "vite-plus/test";
import { subscribeOptionalStorage } from "./optionalStorage";

// In its own file: the listener under test is installed once a page, by whichever call comes first.
it("clears this tab's optional keys when only the switch is on the page and another tab says no", () => {
  const stop = subscribeOptionalStorage(() => {});
  window.sessionStorage.setItem("flump.setup-step-count", "2");
  window.dispatchEvent(
    new StorageEvent("storage", { key: "flump-optional-storage", newValue: "off" }),
  );
  expect(window.sessionStorage.getItem("flump.setup-step-count")).toBeNull();
  stop();
});
