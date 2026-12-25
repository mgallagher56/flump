import { PAGE_HELP_KEYS } from "@flump/api-contract";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { OutsideUk } from "~/testUtils/outsideUk";
import { PageHelp } from "./PageHelp";

const askStatus = vi.fn(async () => ({
  enabled: true,
  optedIn: true,
  used: 0,
  limit: 3,
  resetsOn: "2027-01-01",
}));
vi.mock("~/features/ask/askClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/features/ask/askClient")>()),
  askClient: { status: () => askStatus(), ask: vi.fn(), setConsent: vi.fn() },
}));

const withAsk = (children: ReactNode) => (
  <RolloutFeaturesContext.Provider value={["ask", "budget", "selfAssessment"]}>
    {children}
  </RolloutFeaturesContext.Provider>
);

describe("<PageHelp />", () => {
  it("opens the page's help from the button, and the close icon closes it", async () => {
    render(<PageHelp page="budget" />);
    expect(screen.queryByRole("dialog")).toBeNull();
    // A small icon button: its name is for assistive tech.
    const button = screen.getByRole("button", { name: "How this page works" });
    expect(button.textContent?.trim()).toBe("");
    fireEvent.click(button);
    const dialog = screen.getByRole("dialog", { name: "How Budget works" });
    expect(dialog.textContent).toContain("Open a category to see where your money goes");
    // No "open this again" note and no Close text button (Marc, 20 Dec 2026, H10).
    expect(dialog.textContent).not.toContain("Open this again");
    expect(screen.queryByTestId("page-help-close")).toBeNull();
    // The close icon is the dialog's only button.
    expect(
      within(dialog)
        .getAllByRole("button")
        .map((b) => b.getAttribute("aria-label")),
    ).toEqual(["Close"]);
    // The page's name sits in the header row, beside the close icon.
    const chip = screen.getByTestId("intro-chip");
    expect(chip.textContent).toBe("Budget");
    const close = screen.getByRole("button", { name: "Close" });
    expect(chip.parentElement?.parentElement).toBe(close.parentElement);
    // The area's example with its note.
    await waitFor(() =>
      expect(dialog.querySelector('svg[data-scene="feature-budget"]')).not.toBeNull(),
    );
    fireEvent.click(close);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps a page with no example to one column: a section's chip, Home's heading alone", () => {
    const { unmount } = render(<PageHelp page="tax" />);
    fireEvent.click(screen.getByTestId("page-help-button"));
    expect(screen.getByTestId("intro-chip").textContent).toBe("Self Assessment");
    // No large stamp filling half the dialog (Marc, 18 Dec 2026): the chip carries the icon.
    expect(screen.getByRole("dialog").querySelector("[data-intro-tiles]")).toBeNull();
    unmount();
    render(<PageHelp page="home" />);
    fireEvent.click(screen.getByTestId("page-help-button"));
    const home = screen.getByRole("dialog", { name: "How Home works" });
    expect(screen.queryByTestId("intro-chip")).toBeNull();
    // With no chip, the heading is the drawn title beside the close icon, and is drawn once.
    expect(home.querySelector("h2")?.textContent).toBe("How Home works");
    expect(home.textContent?.match(/How Home works/g)).toHaveLength(1);
  });

  it("has a help for every page that offers one", () => {
    for (const page of PAGE_HELP_KEYS) {
      const { unmount } = render(<PageHelp page={page} />);
      fireEvent.click(screen.getByTestId("page-help-button"));
      expect(screen.getByRole("dialog").id).toBe(`page-help-${page}`);
      unmount();
    }
  });

  it("ends with Ask about this page where the page has questions and AI questions are open", async () => {
    const { unmount } = render(withAsk(<PageHelp page="budget" />));
    fireEvent.click(screen.getByTestId("page-help-button"));
    const section = await screen.findByRole("region", { name: "Ask about this page" });
    expect(section.textContent).toContain("How can I improve my budget?");
    // At the foot of the help.
    expect(screen.getByRole("dialog").lastElementChild?.textContent).toContain(
      "How could I make my budget easier to keep to?",
    );
    unmount();
    // Pages with no ideas question, including those that had an explanation question before
    // 20 December 2026 (tax, mortgage, home, pay), show no section.
    for (const page of ["debt", "tax", "mortgage", "home", "pay"] as const) {
      askStatus.mockClear();
      const other = render(withAsk(<PageHelp page={page} />));
      fireEvent.click(screen.getByTestId("page-help-button"));
      expect(screen.queryByTestId("ask-section")).toBeNull();
      expect(askStatus).not.toHaveBeenCalled();
      other.unmount();
    }
  });
});

describe("<PageHelp /> outside the UK", () => {
  it("explains Income by the typed take-home pay", () => {
    render(<PageHelp page="pay" />, { wrapper: OutsideUk });
    fireEvent.click(screen.getByTestId("page-help-button"));
    const dialog = screen.getByRole("dialog", { name: "How Income works" });
    expect(dialog.textContent).toContain("Enter your monthly take-home pay in Profile");
    // The payslip example beside it names a salary, as a payslip anywhere does.
    expect(dialog.querySelector("ul, ol")?.textContent).not.toMatch(/salary|student loan|\btax\b/i);
  });
});

// Last: it loads a second copy of the modules, which the tests above must not see.
describe("<PageHelp /> offline", () => {
  it("opens with its words when the example cannot be fetched, and asks again on the next press", async () => {
    vi.resetModules();
    const fetchIntroPicture = vi.fn(async () => {
      throw new TypeError("Failed to fetch dynamically imported module");
    });
    vi.doMock("../IntroPicture/introPictureFile", () => ({
      fetchedIntroPicture: () => null,
      fetchIntroPicture,
    }));
    const { PageHelp: Offline } = await import("./PageHelp");
    render(<Offline page="budget" />);
    expect(fetchIntroPicture).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("page-help-button"));
    const dialog = screen.getByRole("dialog", { name: "How Budget works" });
    expect(dialog.textContent).toContain("Open a category to see where your money goes");
    await waitFor(() => expect(fetchIntroPicture).toHaveBeenCalledTimes(2));
    expect(dialog.querySelector("svg[data-scene]")).toBeNull();
    vi.doUnmock("../IntroPicture/introPictureFile");
  });
});
