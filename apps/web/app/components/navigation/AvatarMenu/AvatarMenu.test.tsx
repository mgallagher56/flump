import { act, fireEvent, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import AvatarMenu from "./AvatarMenu";

vi.unmock("react-router");
vi.mock("../UserAvatar", () => ({ default: () => <span>avatar</span> }));
const hydration = vi.hoisted(() => ({ hydrated: true }));
vi.mock("@repo/ui", async (original) => ({
  ...(await original<typeof import("@repo/ui")>()),
  useHydrated: () => hydration.hydrated,
}));

const trigger = () => screen.getByTestId("avatar-menu-trigger");
const avatar = () => screen.getByRole("link", { name: "yourProfile" });
const items = () => screen.getAllByRole("menuitem");
const setup = () => {
  const router = createMemoryRouter(
    ["/", "/app/profile", "/app/settings"].map((path) => ({
      path,
      element: <AvatarMenu user={{ id: "1" }} />,
    })),
  );
  customRender(<RouterProvider router={router} />);
  return () => router.state.location.pathname;
};
const hover = () => fireEvent.pointerEnter(avatar(), { pointerType: "mouse" });
const leave = () => {
  fireEvent.pointerLeave(trigger(), { pointerType: "mouse" });
  act(() => {
    vi.advanceTimersByTime(150);
  });
};
const tap = async (pointerType = "touch") => {
  // A tap fires these first, in this order.
  fireEvent.pointerEnter(avatar(), { pointerType });
  fireEvent.pointerDown(avatar(), { pointerType });
  await act(async () => {
    fireEvent.click(avatar());
  });
};

describe("<AvatarMenu />", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("is a link to Profile beside a closed menu button", () => {
    setup();
    expect(avatar().getAttribute("href")).toBe("/app/profile");
    expect(trigger().getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("is one Tab stop, the menu button, as Profile is first in the menu", () => {
    setup();
    expect(avatar().tabIndex).toBe(-1);
    expect(trigger().tabIndex).toBe(0);
  });

  it("opens on hover with only Profile, Settings and Sign out, leaving the focus alone", () => {
    setup();
    hover();
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    // The test i18n shows the locale keys.
    expect(items().map((el) => [el.textContent, el.getAttribute("href")])).toEqual([
      ["profile", "/app/profile"],
      ["settings", "/app/settings"],
      ["logOut", null],
    ]);
    expect(items()[2]?.closest("form")?.getAttribute("action")).toBe("/logout");
    expect(document.activeElement).toBe(document.body);
  });

  it("closes a moment after the mouse leaves, and stays if it comes back in time", () => {
    setup();
    hover();
    fireEvent.pointerLeave(trigger(), { pointerType: "mouse" });
    act(() => {
      vi.advanceTimersByTime(149);
    });
    expect(screen.queryByRole("menu")).not.toBeNull();
    hover();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByRole("menu")).not.toBeNull();
    leave();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("goes to Profile on a click and closes the menu", async () => {
    const path = setup();
    hover();
    fireEvent.pointerDown(avatar(), { pointerType: "mouse" });
    await act(async () => {
      fireEvent.click(avatar());
    });
    expect(path()).toBe("/app/profile");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it.each(["touch", "pen"])(
    "opens on a first %s tap and goes to Profile on a second",
    async (by) => {
      const path = setup();
      await tap(by);
      expect(path()).toBe("/");
      expect(document.activeElement).toBe(items()[0]);
      await tap(by);
      expect(path()).toBe("/app/profile");
      expect(screen.queryByRole("menu")).toBeNull();
    },
  );

  it("opens on a press on a device that cannot hover, however the press is reported", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(hover: none)" }));
    const path = setup();
    await act(async () => {
      fireEvent.click(avatar());
    });
    expect(path()).toBe("/");
    expect(screen.queryByRole("menu")).not.toBeNull();
  });

  it("opens with the down arrow on the button, on the first item", () => {
    setup();
    fireEvent.keyDown(trigger(), { key: "ArrowDown" });
    expect(document.activeElement).toBe(items()[0]);
  });

  it("the button opens and closes the menu, and keeps one that hover opened", () => {
    setup();
    fireEvent.click(trigger());
    expect(document.activeElement).toBe(items()[0]);
    fireEvent.click(trigger());
    expect(screen.queryByRole("menu")).toBeNull();
    hover();
    fireEvent.click(trigger());
    expect(document.activeElement).toBe(items()[0]);
  });

  it("the button says it cannot open the menu before hydration", () => {
    hydration.hydrated = false;
    setup();
    expect(trigger().getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(trigger());
    expect(screen.queryByRole("menu")).toBeNull();
    hydration.hydrated = true;
  });

  it("stays while the keyboard is in it, wherever the mouse goes", () => {
    setup();
    fireEvent.keyDown(trigger(), { key: "ArrowDown" });
    hover();
    leave();
    expect(document.activeElement).toBe(items()[0]);
  });

  it("moves with the arrow keys, round from the first item to the last", () => {
    setup();
    fireEvent.keyDown(trigger(), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowDown" });
    expect(document.activeElement).toBe(items()[1]);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowUp" });
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowUp" });
    expect(document.activeElement).toBe(items()[2]);
  });

  it.each(["Escape", "Tab"])(
    "closes on %s with focus back on the avatar, without scrolling the page (P12)",
    (key) => {
      setup();
      const focus = vi.spyOn(trigger(), "focus");
      fireEvent.keyDown(trigger(), { key: "ArrowDown" });
      fireEvent.keyDown(screen.getByRole("menu"), { key });
      expect(screen.queryByRole("menu")).toBeNull();
      expect(document.activeElement).toBe(trigger());
      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    },
  );

  it("closes a hovered menu on Escape, wherever the focus is", () => {
    setup();
    hover();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("closes on a press outside and after choosing an item", async () => {
    const path = setup();
    await tap();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
    await tap();
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "settings" }));
    });
    expect(path()).toBe("/app/settings");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("gives each item a 44px touch height (P45)", () => {
    setup();
    hover();
    for (const menuItem of items()) {
      expect(menuItem.className).toContain("[@media_(pointer:_coarse)]:min-h_touch");
    }
  });
});
