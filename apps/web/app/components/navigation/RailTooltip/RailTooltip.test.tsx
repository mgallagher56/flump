import { setTimeout as sleep } from "node:timers/promises";
import { TooltipProvider } from "@repo/ui";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { toggleSideMenuRail } from "../SideMenu/sideMenuRail";
import { RailTooltip } from "./RailTooltip";

const draw = () =>
  render(
    <TooltipProvider>
      <RailTooltip label="Pension">
        <button type="button">Icon</button>
      </RailTooltip>
    </TooltipProvider>,
  );

afterEach(() => {
  document.documentElement.removeAttribute("data-side-menu-rail");
  localStorage.clear();
});

describe("RailTooltip", () => {
  it("names the row on focus while the menu is collapsed, until Escape or blur", async () => {
    toggleSideMenuRail();
    draw();
    await userEvent.tab();
    expect((await screen.findByRole("tooltip")).textContent).toBe("Pension");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).toBeNull();

    await userEvent.tab();
    await userEvent.tab();
    expect(await screen.findByRole("tooltip")).toBeTruthy();
    await userEvent.tab();
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("names the row on hover at once, with no delay", async () => {
    toggleSideMenuRail();
    draw();
    await userEvent.hover(screen.getByRole("button"));
    expect(screen.getByRole("tooltip").textContent).toBe("Pension");
  });

  it("shows nothing while the menu is open, on focus or hover", async () => {
    draw();
    await userEvent.tab();
    await userEvent.hover(screen.getByRole("button"));
    const sharedTooltipDelay = 300;
    await sleep(sharedTooltipDelay + 100);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});
