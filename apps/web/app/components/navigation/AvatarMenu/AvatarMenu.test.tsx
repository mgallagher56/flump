import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { WaitingImportsContext } from "~/hooks/useWaitingImports";
import customRender from "~/testUtils/customRender";
import { OutsideUk } from "~/testUtils/outsideUk";
import AvatarMenu from "./AvatarMenu";

vi.mock("react-router", () => ({
  Link: ({ to, children, onClick, ...props }: any) => (
    <a href={to} onClick={onClick} {...props}>
      {children}
    </a>
  ),
  Form: ({ action, children }: any) => (
    <form action={action} method="post">
      {children}
    </form>
  ),
}));
vi.mock("../UserAvatar", () => ({ default: () => <span>avatar</span> }));
vi.mock("~/features/send-feedback/lazySendFeedbackDialog", () => ({
  LazySendFeedbackDialog: ({
    open,
    onClose,
    returnFocusTo,
  }: {
    open: boolean;
    onClose: () => void;
    returnFocusTo: () => HTMLElement | null;
  }) =>
    open ? (
      <dialog data-focus-target={returnFocusTo()?.id} open>
        <button type="button" onClick={onClose}>
          close dialog
        </button>
      </dialog>
    ) : null,
}));
const hydration = vi.hoisted(() => ({ hydrated: true }));
vi.mock("~/hooks/useHydrated", () => ({ useHydrated: () => hydration.hydrated }));

const open = () => fireEvent.click(screen.getByTestId("avatar-menu-trigger"));

describe("<AvatarMenu />", () => {
  it("is a closed menu button until activated", () => {
    customRender(<AvatarMenu user={{ id: "1" }} />);
    const trigger = screen.getByTestId("avatar-menu-trigger");
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("lists Profile, Settings, Add or remove features, Connect AI, Calculators, Money guides, the help page, Send feedback and Sign out", () => {
    customRender(<AvatarMenu user={{ id: "1" }} />);
    open();
    const links = screen.getAllByRole("menuitem").filter((el) => el.tagName === "A");
    expect(links.map((l) => [l.textContent, l.getAttribute("href")?.split("?")[0]])).toEqual([
      // The test i18n shows the locale keys.
      ["profile", "/app/profile"],
      ["settings", "/app/settings"],
      ["whatYouUse", "/app/settings"],
      ["connectAi", "/app/settings"],
      ["calculators", "/tools"],
      ["moneyGuides", "/learn"],
      ["moneyHelp", "/learn/help"],
    ]);
    expect(links[2]?.getAttribute("href")).toBe("/app/settings?tab=what-you-use");
    expect(links[3]?.getAttribute("href")).toBe("/app/settings?tab=connect-ai");
    const buttons = screen.getAllByRole("menuitem").filter((el) => el.tagName === "BUTTON");
    expect(buttons.map((b) => b.textContent)).toEqual(["sendFeedback", "logOut"]);
    const logout = buttons.at(-1);
    expect(logout?.closest("form")?.getAttribute("action")).toBe("/logout");
    expect(screen.getByTestId("avatar-menu-trigger").getAttribute("aria-expanded")).toBe("true");
  });

  it("opens the Send feedback dialog (no mailto) and closes the menu, focus returning to the trigger", () => {
    customRender(<AvatarMenu user={{ id: "1" }} />);
    open();
    const feedback = screen.getByRole("menuitem", { name: "sendFeedback" });
    expect(feedback.tagName).toBe("BUTTON");
    expect(feedback.getAttribute("aria-haspopup")).toBe("dialog");
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(feedback);
    expect(screen.queryByRole("menu")).toBeNull();
    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("data-focus-target")).toBe("avatar-menu-trigger");
    fireEvent.click(screen.getByRole("button", { name: "close dialog" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("focuses the first item on open and moves with the arrow keys", () => {
    customRender(<AvatarMenu user={{ id: "1" }} />);
    open();
    const items = screen.getAllByRole("menuitem");
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowDown" });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowUp" });
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowUp" });
    expect(document.activeElement).toBe(items.at(-1));
  });

  it("closes on Escape and returns focus to the trigger", () => {
    customRender(<AvatarMenu user={{ id: "1" }} />);
    open();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId("avatar-menu-trigger"));
  });

  it("returns focus to the trigger without scrolling the page (P12)", () => {
    customRender(<AvatarMenu user={{ id: "1" }} />);
    const trigger = screen.getByTestId("avatar-menu-trigger");
    const focus = vi.spyOn(trigger, "focus");
    open();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("gives each item a 44px touch height (P45)", () => {
    customRender(<AvatarMenu user={{ id: "1" }} />);
    open();
    for (const menuItem of screen.getAllByRole("menuitem")) {
      expect(menuItem.className).toContain("[@media_(pointer:_coarse)]:min-h_touch");
    }
  });

  it("closes on an outside click and after choosing a link", () => {
    customRender(<AvatarMenu user={{ id: "1" }} />);
    open();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
    open();
    fireEvent.click(screen.getAllByRole("menuitem")[0]);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("toggles on repeated clicks and closes on Tab with focus back on the trigger", () => {
    customRender(<AvatarMenu user={{ id: "1" }} />);
    open();
    open();
    expect(screen.queryByRole("menu")).toBeNull();
    open();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Tab" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId("avatar-menu-trigger"));
  });

  it("is visibly inert before hydration, so an early click is not silently lost", () => {
    hydration.hydrated = false;
    customRender(<AvatarMenu user={{ id: "1" }} />);
    const trigger = screen.getByTestId("avatar-menu-trigger");
    expect(trigger.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(trigger);
    expect(screen.queryByRole("menu")).toBeNull();
    hydration.hydrated = true;
  });

  it("marks Connect AI and Calculators Coming soon while their areas are not open", () => {
    customRender(
      <RolloutFeaturesContext.Provider value={["pay", "budget"]}>
        <AvatarMenu user={{ id: "1" }} />
      </RolloutFeaturesContext.Provider>,
    );
    open();
    const labels = screen.getAllByRole("menuitem").map((el) => el.textContent);
    expect(labels).toContain("settings");
    // The shared i18n mock returns keys: "Connect AI" then "Coming soon" in the app.
    expect(labels).toContain("connectAicomingSoon");
    expect(labels).toContain("calculatorscomingSoon");
  });
});

describe("<AvatarMenu /> outside the UK", () => {
  it("lists no Calculators, Money guides or help page", () => {
    customRender(<AvatarMenu user={{ id: "1" }} />, { wrapper: OutsideUk });
    open();
    const links = screen.getAllByRole("menuitem").filter((el) => el.tagName === "A");
    expect(links.map((l) => l.textContent)).toEqual([
      "profile",
      "settings",
      "whatYouUse",
      "connectAi",
    ]);
  });

  it("lists Imports with how many wait, only while one does", () => {
    customRender(
      <WaitingImportsContext.Provider value={2}>
        <AvatarMenu user={{ id: "1" }} />
      </WaitingImportsContext.Provider>,
    );
    open();
    const row = screen.getByRole("menuitem", { name: /Imports/ });
    expect(row.textContent).toContain("2 waiting");
    expect(row.getAttribute("href")).toBe("/app/imports");
  });
});
