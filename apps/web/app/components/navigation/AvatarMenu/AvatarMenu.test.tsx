import { act, fireEvent, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import AvatarMenu from "./AvatarMenu";

vi.unmock("react-router");
vi.mock("../UserAvatar", () => ({ default: () => <span>avatar</span> }));

const trigger = () => screen.getByTestId("avatar-menu-trigger");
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
const hover = () => fireEvent.pointerEnter(trigger(), { pointerType: "mouse" });
const leave = () => {
  fireEvent.pointerLeave(trigger().parentElement!, { pointerType: "mouse" });
  act(() => {
    vi.advanceTimersByTime(150);
  });
};
const tap = async () => {
  fireEvent.pointerDown(trigger(), { pointerType: "touch" });
  await act(async () => {
    fireEvent.click(trigger());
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

  it("is a link to Profile that says it has a menu, closed at first", () => {
    setup();
    expect(trigger().getAttribute("href")).toBe("/app/profile");
    expect(trigger().getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("menu")).toBeNull();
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
    fireEvent.pointerLeave(trigger().parentElement!, { pointerType: "mouse" });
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
    fireEvent.pointerDown(trigger(), { pointerType: "mouse" });
    await act(async () => {
      fireEvent.click(trigger());
    });
    expect(path()).toBe("/app/profile");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("opens on a first tap and goes to Profile on a second", async () => {
    const path = setup();
    await tap();
    expect(path()).toBe("/");
    expect(document.activeElement).toBe(items()[0]);
    await tap();
    expect(path()).toBe("/app/profile");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("opens on a press on a device that cannot hover, however the press is reported", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(hover: none)" }));
    const path = setup();
    await act(async () => {
      fireEvent.click(trigger());
    });
    expect(path()).toBe("/");
    expect(screen.queryByRole("menu")).not.toBeNull();
  });

  it.each(["ArrowDown", " "])("opens with the %j key, on the first item", (key) => {
    setup();
    fireEvent.keyDown(trigger(), { key });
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
