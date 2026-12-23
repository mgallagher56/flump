import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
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

const renderAt = (path: string, features: RolloutFeatures = null) =>
  render(
    <RolloutFeaturesContext.Provider value={features}>
      <MemoryRouter initialEntries={[path]}>
        <AllFeatures open onOpenChange={() => {}} />
      </MemoryRouter>
    </RolloutFeaturesContext.Provider>,
  );

const marked = () =>
  screen
    .getAllByRole("link")
    .filter((link) => link.getAttribute("aria-current") === "page")
    .map((link) => link.textContent);

describe("AllFeatures", () => {
  it.each([
    ["/app/profile", "Profile"],
    ["/app/settings?tab=connect-ai", "Connect AI"],
    ["/app/accounts/history", "Accounts"],
    ["/learn/help", "Where to get help with money"],
    ["/", "Home"],
  ])("marks one page at %s and starts the focus there: %s", (path, name) => {
    renderAt(path);
    expect(marked()).toEqual([name]);
    expect(document.activeElement?.textContent).toBe(name);
  });

  it("marks none on a page it does not list, and starts on its first control", () => {
    renderAt("/app/feedback");
    expect(marked()).toEqual([]);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
  });

  it("says Coming soon in the name of a page that is not open yet", () => {
    renderAt("/", []);
    const everyday = screen.getByRole("list", { name: "Everyday" });
    expect(within(everyday).getByRole("link", { name: /^Accounts\s*Coming soon$/ })).toBeTruthy();
    expect(within(everyday).getByRole("link", { name: "Home" })).toBeTruthy();
  });
});
