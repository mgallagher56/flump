import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vite-plus/test";

vi.mock("./SpaceSwitch", () => ({ SpaceSwitch: () => <button type="button">Personal</button> }));

beforeEach(() => {
  vi.resetModules();
  document.body.innerHTML = "";
});

it("shows the switch in the first render once its code is in", async () => {
  const { loadSpaceSwitch } = await import("./spaceSwitchCode");
  await loadSpaceSwitch();
  const { SpaceSwitchSlot } = await import("./SpaceSwitchSlot");
  expect(renderToString(<SpaceSwitchSlot />)).toContain("Personal");
});

it("fetches the code itself when the switch arrives later, as when a business is first named", async () => {
  const { SpaceSwitchSlot } = await import("./SpaceSwitchSlot");
  render(<SpaceSwitchSlot />);
  expect(await screen.findByRole("button", { name: "Personal" })).toBeTruthy();
});

it.each([
  { page: "with the switch", html: '<div data-space-switch=""></div>', loads: true },
  { page: "without it", html: "", loads: false },
])("fetches the code before hydration on a page $page: $loads", async ({ html, loads }) => {
  document.body.innerHTML = html;
  const { loadedSpaceSwitch } = await import("./spaceSwitchCode");
  const { hydrationHolds } = await import("~/utils/holdHydration");
  await hydrationHolds();
  expect(loadedSpaceSwitch() !== undefined).toBe(loads);
});
