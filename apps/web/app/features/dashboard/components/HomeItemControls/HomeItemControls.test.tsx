import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { HomeItemControls } from "./HomeItemControls";
import type { HomeItemControlsProps } from "./HomeItemControls";

const show = (props: Partial<HomeItemControlsProps> = {}) => {
  const onAction = vi.fn<HomeItemControlsProps["onAction"]>();
  render(
    <HomeItemControls
      canWiden
      count={4}
      isWide={false}
      itemKey="budget"
      name="Budget"
      place={1}
      onAction={onAction}
      {...props}
    />,
  );
  return { onAction, user: userEvent.setup() };
};
const isOff = (name: string) =>
  screen.getByRole("menuitem", { name }).getAttribute("aria-disabled") === "true";

describe("HomeItemControls", () => {
  it.each([
    ["Move to the top", 0],
    ["Move one earlier", 0],
    ["Move one later", 2],
    ["Move to the end", 3],
  ])("%s", async (name, to) => {
    const { onAction, user } = show();
    await user.click(screen.getByRole("button", { name: "Move Budget" }));
    await user.click(await screen.findByRole("menuitem", { name }));
    expect(onAction).toHaveBeenCalledWith({ type: "move", key: "budget", to });
  });

  it("opens its menu from the keyboard, and offers no move past either end", async () => {
    const { user } = show({ place: 0, count: 1 });
    await user.tab();
    await user.keyboard("{Enter}");
    await screen.findByRole("menu");
    expect(
      ["Move to the top", "Move one earlier", "Move one later", "Move to the end"].map(isOff),
    ).toEqual([true, true, true, true]);
  });

  it("makes it wider or narrower, and takes it off", async () => {
    const { onAction, user } = show({ isWide: true });
    await user.click(screen.getByRole("button", { name: "Make Budget narrower" }));
    expect(onAction).toHaveBeenLastCalledWith({ type: "widen", key: "budget", isWide: false });
    await user.click(screen.getByRole("button", { name: "Take Budget off Home" }));
    expect(onAction).toHaveBeenLastCalledWith({ type: "takeOff", key: "budget" });
  });

  it("offers no width when that is not this person's to change", () => {
    show({ canWiden: false });
    expect(screen.queryByRole("button", { name: "Make Budget wider" })).toBeNull();
  });
});
