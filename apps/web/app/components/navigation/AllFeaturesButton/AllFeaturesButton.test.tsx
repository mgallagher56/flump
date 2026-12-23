import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import enCommon from "../../../../public/locales/en/common.json";
import { AllFeaturesButton } from "./AllFeaturesButton";

vi.unmock("react-router");
const LABELS: Record<string, string> = enCommon;
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => LABELS[key] ?? key }),
}));
vi.mock("~/hooks/useUserProfile", () => ({
  useSavedProfile: () => ({ enabledPages: ["budget", "debt", "mortgage"] }),
}));
vi.mock("~/hooks/useRolloutFeatures", () => ({ useRolloutFeatures: () => null }));

const Where = () => <output>{useLocation().pathname}</output>;

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AllFeaturesButton />
      <Where />
    </MemoryRouter>,
  );

const button = () => screen.getByRole("button", { name: "All features" });
const grid = () => screen.findByRole("dialog", { name: "All features" });

describe("AllFeaturesButton", () => {
  it("opens every page the person has, in named groups, with the current one marked", async () => {
    renderAt("/app/debt");
    await userEvent.click(button());
    const debt = within(await grid()).getByRole("list", { name: "Debt and borrowing" });
    const links = within(debt).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toContain("Mortgage");
    expect(
      within(await grid())
        .getAllByRole("link")
        .filter((link) => link.hasAttribute("aria-current"))
        .map((link) => link.textContent),
    ).toEqual(["Cards and loans"]);
    // The keyboard starts there too.
    expect(document.activeElement?.textContent).toBe("Cards and loans");
  });

  it("goes to the page pressed and closes", async () => {
    renderAt("/app/debt");
    await userEvent.click(button());
    await userEvent.click(within(await grid()).getByRole("link", { name: "Mortgage" }));
    expect(screen.getByText("/app/mortgage")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("gives the focus back when it is closed", async () => {
    renderAt("/app/debt");
    await userEvent.click(button());
    await grid();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement).toBe(button()));
  });

  it("tries again on the next press when its grid could not load", async () => {
    vi.resetModules();
    vi.doMock("../AllFeatures/AllFeatures", () => {
      throw new Error("offline");
    });
    renderAt("/app/debt");
    fireEvent.click(button());
    expect(button().getAttribute("aria-expanded")).toBe("true");
    await waitFor(() => expect(button().getAttribute("aria-expanded")).toBe("false"));
    vi.doUnmock("../AllFeatures/AllFeatures");
    vi.resetModules();
    fireEvent.click(button());
    expect(await grid()).toBeTruthy();
  });
});
