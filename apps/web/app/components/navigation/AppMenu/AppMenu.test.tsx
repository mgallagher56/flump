import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { WaitingImportsContext } from "~/hooks/useWaitingImports";
import type { RolloutFeatures } from "~/utils/rollout";
import enCommon from "../../../../public/locales/en/common.json";
import { AppMenu } from "./AppMenu";
import { appMenuEntries } from "./appMenuEntries";

vi.unmock("react-router");
const LABELS: Record<string, string> = enCommon;
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => LABELS[key] ?? key }),
}));

const renderAt = (
  path: string,
  {
    features = null,
    waitingImports = 0,
  }: { features?: RolloutFeatures; waitingImports?: number } = {},
) => {
  const router = createMemoryRouter(
    [
      {
        path: "*",
        element: <AppMenu entries={appMenuEntries({ enabledPages: [], features })} />,
      },
    ],
    { initialEntries: [path] },
  );
  render(
    <WaitingImportsContext.Provider value={waitingImports}>
      <RouterProvider router={router} />
    </WaitingImportsContext.Provider>,
  );
  return { router };
};

const groupButton = (name: string) => screen.getByRole("button", { name });
const openGroups = () =>
  screen.getAllByRole("button", { expanded: true }).map((button) => button.textContent);

const areaIcon = (name: string) => screen.getByRole("link", { name });

describe("AppMenu", () => {
  it("opens the area that holds the current page, and no other", () => {
    renderAt("/app/pension");
    expect(openGroups()).toEqual(["Savings and retirement"]);
    const pages = within(screen.getByRole("group", { name: "Savings and retirement" }));
    expect(pages.getByRole("link", { name: "Pension" }).getAttribute("aria-current")).toBe("page");
  });

  it("lists Imports with how many wait, only while one does", () => {
    renderAt("/app/imports", { waitingImports: 1 });
    const imports = screen.getByRole("link", { name: /^Imports\s*1 waiting$/ });
    expect(imports.getAttribute("href")).toBe("/app/imports");
    expect(imports.getAttribute("aria-current")).toBe("page");
    cleanup();
    renderAt("/");
    expect(screen.queryByRole("link", { name: /^Imports/ })).toBeNull();
  });

  it("folds the last area as another opens, and folds the open one when pressed", async () => {
    renderAt("/app/pension");
    await userEvent.click(groupButton("Debt and borrowing"));
    expect(openGroups()).toEqual(["Debt and borrowing"]);
    await userEvent.click(groupButton("Debt and borrowing"));
    expect(screen.queryAllByRole("button", { expanded: true })).toEqual([]);
  });

  it("marks a folded area that holds the current page, and only while it is folded", async () => {
    renderAt("/app/pension");
    const area = groupButton("Savings and retirement");
    expect(area.getAttribute("aria-current")).toBeNull();
    await userEvent.click(area);
    expect(area.getAttribute("aria-current")).toBe("true");
    expect(groupButton("Debt and borrowing").getAttribute("aria-current")).toBeNull();
  });

  it("moves to the area of a page opened from elsewhere", async () => {
    const { router } = renderAt("/app/pension");
    await router.navigate("/app/mortgage");
    await waitFor(() => expect(openGroups()).toEqual(["Debt and borrowing"]));
  });

  it("opens none on a page outside the areas", () => {
    renderAt("/");
    expect(screen.queryAllByRole("button", { expanded: true })).toEqual([]);
  });

  it("collapsed, gives each area one icon that opens its first page", () => {
    renderAt("/app/debt");
    expect(areaIcon("Savings and retirement").getAttribute("href")).toBe("/app/savings");
    expect(areaIcon("Tools and guides").getAttribute("href")).toBe("/tools");
    expect(areaIcon("Savings and retirement").getAttribute("aria-current")).toBeNull();
    expect(areaIcon("Debt and borrowing").getAttribute("aria-current")).toBe("page");
  });

  it("marks an area's icon on its other pages too, as holding the page in view", () => {
    renderAt("/app/pension");
    expect(areaIcon("Savings and retirement").getAttribute("aria-current")).toBe("true");
  });

  it("an area's icon passes over a page not open yet, and says so when none is", () => {
    renderAt("/", { features: ["pension"] });
    expect(areaIcon("Savings and retirement").getAttribute("href")).toBe("/app/pension");
    expect(areaIcon("Debt and borrowing Coming soon").getAttribute("href")).toBe("/app/debt");
  });

  it("ends with Profile and Sign out as plain rows", () => {
    renderAt("/app/profile");
    expect(screen.getByRole("link", { name: "Profile" }).getAttribute("aria-current")).toBe("page");
    const signOut = screen.getByRole("button", { name: "Sign out" });
    expect(signOut.closest("form")?.getAttribute("action")).toBe("/logout");
    expect(signOut.closest("form")?.getAttribute("method")).toBe("post");
  });

  it("says Coming soon in the name of a row that is not open yet", () => {
    renderAt("/", { features: [] });
    expect(screen.getByRole("link", { name: /^Accounts\s*Coming soon/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Settings" })).toBeTruthy();
  });
});
