import { describe, expect, it } from "vite-plus/test";
import { PHONE_TABS, QUICK_ACTIONS, SECURITY, VISIT_COUNT } from "./settings.js";

describe("web-only settings words", () => {
  it("describes the phone bar, quick actions and sign-in as web does", () => {
    expect(PHONE_TABS.webDescription).toBe(
      "Choose the three tabs between Home and More on your phone's bar. The Flump app uses the same choice.",
    );
    expect(QUICK_ACTIONS.webDescription).toBe(
      "The Add button opens a menu of up to four quick actions. On a computer or tablet it also offers Log work if you use invoicing. On a phone it is the round plus above the bar, and it also lists the main actions of the page you are on. Choose your quick actions here. The Flump app uses the same choice.",
    );
    expect(QUICK_ACTIONS.webSwitchedOffNote).toBe(
      "An action for a page you have switched off is not shown in the menu until you switch the page on.",
    );
    expect(SECURITY.webDescription).toBe("Your password and how long you stay signed in.");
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
