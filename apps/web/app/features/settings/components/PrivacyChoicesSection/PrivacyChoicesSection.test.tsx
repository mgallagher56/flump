import { SIGN_UP_ADVERT } from "@flump/copy/settings";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { receiptReadingClient } from "~/features/tax/receiptReading";
import { VISIT_COUNT_SWITCH_LABEL } from "../VisitCountSetting/VisitCountSetting";
import { PRIVACY_CHOICES, PrivacyChoicesSection } from "./PrivacyChoicesSection";

vi.mock("react-router", () => ({
  useFetcher: () => ({ state: "idle", submit: vi.fn() }),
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

  it("offers to remove the advert only to somebody who came from one", () => {
    const { unmount } = render(<PrivacyChoicesSection />);
    fireEvent.click(screen.getByRole("button", { name: PRIVACY_CHOICES }));
    expect(screen.queryByText(SIGN_UP_ADVERT.heading)).toBeNull();
    unmount();

    render(<PrivacyChoicesSection signUpAdvert="meta-budget-jan" />);
    fireEvent.click(screen.getByRole("button", { name: PRIVACY_CHOICES }));
    expect(screen.getByRole("button", { name: SIGN_UP_ADVERT.remove })).toBeDefined();
  });

  it("shows no switch until Privacy choices is pressed, then the one that stops counting visits", () => {
    render(<PrivacyChoicesSection />);
    expect(screen.queryByRole("switch")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: PRIVACY_CHOICES }));
    expect(screen.getByRole("dialog", { name: PRIVACY_CHOICES })).toBeDefined();
    const control = screen.getByRole("switch", { name: VISIT_COUNT_SWITCH_LABEL });
    expect(control).toHaveProperty("checked", true);
    fireEvent.click(control);
    expect(window.localStorage.getItem("umami.disabled")).toBe("1");
  });
});
