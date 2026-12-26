import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { WaitingImportsContext } from "~/hooks/useWaitingImports";
import { InExample } from "~/testUtils/inExample";
import type { RolloutFeatures } from "~/utils/rollout";
import enCommon from "../../../../public/locales/en/common.json";
import { AllFeatures } from "./AllFeatures";

vi.unmock("react-router");
const LABELS: Record<string, string> = enCommon;
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => LABELS[key] ?? key }),
}));
vi.mock("~/hooks/useUserProfile", () => ({
  useSavedProfile: () => ({ enabledPages: ["budget", "debt", "mortgage"] }),
}));

const renderAt = (path: string, features: RolloutFeatures = null, waitingImports = 0) => {
  const onOpenChange = vi.fn();
  render(
    <RolloutFeaturesContext.Provider value={features}>
      <WaitingImportsContext.Provider value={waitingImports}>
        <MemoryRouter initialEntries={[path]}>
          <AllFeatures open onOpenChange={onOpenChange} />
        </MemoryRouter>
      </WaitingImportsContext.Provider>
    </RolloutFeaturesContext.Provider>,
  );
  return { onOpenChange };
};

const marked = () =>
  screen
    .getAllByRole("link")
    .filter((link) => link.getAttribute("aria-current") === "page")
    .map((link) => link.textContent);

vi.mock("~/features/send-feedback/components/SendFeedbackDialog/SendFeedbackDialog", () => ({
  SendFeedbackDialog: () => <p>feedback form</p>,
}));

const GridPage = () => {
  const [open, setOpen] = useState(true);
  return <AllFeatures open={open} onOpenChange={setOpen} />;
};

describe("AllFeatures", () => {
  it.each([
    ["/app/accounts/history", "Accounts"],
    ["/learn/help", "Where to get help with money"],
    ["/", "Home"],
  ])("marks one page at %s and starts the focus there: %s", (path, name) => {
    renderAt(path);
    expect(marked()).toEqual([name]);
    expect(document.activeElement?.textContent).toBe(name);
  });

  it.each(["/app/feedback", "/app/profile", "/app/settings?tab=connect-ai"])(
    "marks none at %s, which it does not list, and starts on its first control",
    (path) => {
      renderAt(path);
      expect(marked()).toEqual([]);
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
    },
  );

  it("lists Imports with how many wait, only while one does", () => {
    renderAt("/app/imports", null, 2);
    const account = screen.getByRole("list", { name: "Your account" });
    const imports = within(account).getByRole("link", { name: /^Imports\s*2 waiting$/ });
    expect(imports.getAttribute("href")).toBe("/app/imports");
    expect(imports.getAttribute("aria-current")).toBe("page");
    cleanup();
    renderAt("/");
    expect(screen.queryByRole("link", { name: /^Imports/ })).toBeNull();
    expect(screen.queryByRole("list", { name: "Your account" })).toBeNull();
  });

  it("ends with a footer whose links close the grid", () => {
    const { onOpenChange } = renderAt("/");
    const links = within(screen.getByRole("navigation", { name: "More links" })).getAllByRole(
      "link",
    );
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Security", "/app/profile#settings-security"],
      ["Data and export", "/app/settings?tab=data"],
    ]);
    fireEvent.click(screen.getByRole("link", { name: "Security" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("Send feedback closes the grid and opens the form, not the owner's inbox", async () => {
    render(
      <MemoryRouter>
        <GridPage />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Send feedback" }));
    expect(await screen.findByText("feedback form")).toBeDefined();
    expect(screen.queryByRole("dialog", { name: "All features" })).toBeNull();
  });

  it("says Coming soon in the name of a page that is not open yet", () => {
    renderAt("/", []);
    const everyday = screen.getByRole("list", { name: "Everyday" });
    expect(within(everyday).getByRole("link", { name: /^Accounts\s*Coming soon$/ })).toBeTruthy();
    expect(within(everyday).getByRole("link", { name: "Home" })).toBeTruthy();
  });

  it("in an example has the way out for a footer, and Connect AI as the only page of an account", () => {
    const router = createMemoryRouter([
      { path: "*", element: <AllFeatures open onOpenChange={vi.fn()} /> },
    ]);
    render(
      <RolloutFeaturesContext.Provider value={["connectAi", "plus"]}>
        <RouterProvider router={router} />
      </RolloutFeaturesContext.Provider>,
      { wrapper: InExample },
    );
    const footer = within(screen.getByRole("navigation", { name: "More links" }));
    expect(footer.getByRole("button", { name: "Leave the example" })).toBeDefined();
    expect(footer.queryAllByRole("link")).toEqual([]);
    const account = within(screen.getByRole("list", { name: "Your account" }));
    const pages = account.getAllByRole("link");
    expect(pages.map((link) => link.getAttribute("href"))).toEqual(["/app/connect-ai"]);
    expect(pages[0].textContent).toContain("Flump Plus");
  });
});
