import { describe, expect, it } from "vite-plus/test";
import { PHONE_TABS, QUICK_ACTIONS, SECURITY, VISIT_COUNT } from "./settings.js";

describe("web-only settings words", () => {
  it("describes the phone bar, quick actions and sign-in as web does", () => {
    expect(PHONE_TABS.webDescription).toBe(
      "Choose the three tabs between Home and More on your phone's bar. The Flump app uses the same choice.",
    );
    expect(QUICK_ACTIONS.webDescription).toBe(
      "On a phone, the round plus button above the bar opens a menu. It lists the main actions of the page you are on and up to four quick actions. Choose them here. The Flump app uses the same choice.",
    );
    expect(QUICK_ACTIONS.webSwitchedOffNote).toBe(
      "An action for a page you have switched off is not shown in the menu until you switch the page on.",
    );
    expect(SECURITY.webDescription).toBe("Your sign-in email and password.");
  });

  it("words visit counting for a browser", () => {
    expect(VISIT_COUNT.webHint).toBe(
      "Flump counts which pages are used, without cookies, and never sends your figures. This choice is for this browser only.",
    );
    expect(VISIT_COUNT.webOn).toBe("On. Your visits in this browser are counted.");
    expect(VISIT_COUNT.webOff).toBe("Off. Your visits in this browser are not counted.");
    expect(VISIT_COUNT.webBrowserAsks).toBe(
      "Off. Your browser's setting asks sites not to track you, and that stops counting.",
    );
  });
});
