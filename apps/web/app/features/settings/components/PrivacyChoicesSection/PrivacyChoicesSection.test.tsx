import { OPTIONAL_STORAGE_KEY, STORAGE_PREFERENCE_LABEL } from "@repo/ui";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { receiptReadingClient } from "~/features/tax/receiptReading";
import { VISIT_COUNT_SWITCH_LABEL } from "../VisitCountSetting/VisitCountSetting";
import { PrivacyChoicesSection } from "./PrivacyChoicesSection";

vi.mock("react-router", () => ({
  useRouteLoaderData: () => ({ marketingUrl: "https://flump.example" }),
}));

describe("<PrivacyChoicesSection />", () => {
  beforeEach(() => {
    vi.spyOn(receiptReadingClient, "status").mockResolvedValue({ enabled: false, optedIn: false });
  });
  afterEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("links to the four legal pages on the marketing site", () => {
    render(<PrivacyChoicesSection />);
    const links = within(screen.getByRole("list", { name: "Legal pages" })).getAllByRole("link");
    expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Privacy notice", "https://flump.example/privacy"],
      ["Terms of use", "https://flump.example/terms"],
      ["Cookies and browser storage", "https://flump.example/cookies"],
      ["Accessibility statement", "https://flump.example/accessibility"],
    ]);
  });

  it("switching optional storage off records it and clears the app's optional keys", () => {
    window.sessionStorage.setItem("flump.setup-step-count", "3");
    render(<PrivacyChoicesSection />);
    const control = screen.getByRole("switch", { name: STORAGE_PREFERENCE_LABEL });
    expect((control as HTMLInputElement).checked).toBe(true);

    fireEvent.click(control);

    expect(window.localStorage.getItem(OPTIONAL_STORAGE_KEY)).toBe("off");
    expect(window.sessionStorage.getItem("flump.setup-step-count")).toBeNull();
  });

  it("offers the switch that stops counting visits, on by default", () => {
    render(<PrivacyChoicesSection />);
    const control = screen.getByRole("switch", { name: VISIT_COUNT_SWITCH_LABEL });
    expect(control).toHaveProperty("checked", true);
    fireEvent.click(control);
    expect(window.localStorage.getItem("umami.disabled")).toBe("1");
    // Its own key: the optional storage switch is untouched.
    expect(window.localStorage.getItem(OPTIONAL_STORAGE_KEY)).toBeNull();
  });
});
