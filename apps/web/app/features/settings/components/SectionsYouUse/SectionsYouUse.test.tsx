import { SETTINGS_SWITCH_KEYS } from "@flump/api-contract";
import { ToastProvider } from "@repo/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { SectionsYouUse } from "./SectionsYouUse";

const NOTHING_ON = { enabledPages: ["accounts", "budget"], dashboardWidgets: ["accounts"] };
const ALL = SETTINGS_SWITCH_KEYS;

describe("<SectionsYouUse />", () => {
  it("lists every section not everyone needs, Cards and loans and Pension among them", () => {
    render(<SectionsYouUse profile={NOTHING_ON} switches={ALL} onSave={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Sections you use" })).toBeDefined();
    expect(screen.queryByText(/module/i)).toBeNull();
    expect(screen.getAllByRole("switch").map((s) => s.getAttribute("id"))).toEqual([
      "section-switch-debt",
      "section-switch-pension",
      "section-switch-tax",
      "section-switch-mortgage",
      "section-switch-landlord",
      "section-switch-invoicing",
      "section-switch-splitCosts",
    ]);
    expect(screen.getByRole("switch", { name: "Landlord and buy to let" })).toBeDefined();
    expect(screen.getByText("Create invoices for clients and log the work you do.")).toBeDefined();
  });

  it("shows only the switches it is given (areas not open are left out)", () => {
    render(<SectionsYouUse profile={NOTHING_ON} switches={["tax"]} onSave={vi.fn()} />);
    expect(screen.getAllByRole("switch")).toHaveLength(1);
  });

  it("opts in to Self Assessment straight away, on the menu and the dashboard", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <ToastProvider>
        <SectionsYouUse profile={NOTHING_ON} switches={ALL} onSave={onSave} />
      </ToastProvider>,
    );
    const toggle = screen.getByRole<HTMLInputElement>("switch", { name: "Self Assessment" });
    expect(toggle.checked).toBe(false);
    fireEvent.click(toggle);
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        enabledPages: ["accounts", "budget", "tax"],
        dashboardWidgets: ["accounts", "tax"],
      }),
    );
    // The section order is the user's own, set on the dashboard; a new section goes at the end.
    expect(onSave.mock.calls.at(-1)?.[0]).not.toHaveProperty("dashboardWidgetOrder");
    expect(await screen.findByText("Saved")).toBeDefined();
  });

  it.each([
    ["Cards and loans", "debt"],
    ["Pension and retirement", "pension"],
  ])(
    "brings back %s after set-up left it off, on the menu and the dashboard",
    async (name, key) => {
      const onSave = vi.fn().mockResolvedValue(undefined);
      render(<SectionsYouUse profile={NOTHING_ON} switches={ALL} onSave={onSave} />);
      const toggle = screen.getByRole<HTMLInputElement>("switch", { name });
      expect(toggle.checked).toBe(false);
      fireEvent.click(toggle);
      await waitFor(() =>
        expect(onSave).toHaveBeenCalledWith({
          enabledPages: ["accounts", "budget", key],
          dashboardWidgets: ["accounts", key],
        }),
      );
    },
  );

  it("opts out again, taking tax off both lists and nothing else", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <SectionsYouUse
        profile={{ enabledPages: ["tax", "budget"], dashboardWidgets: ["tax"] }}
        switches={ALL}
        onSave={onSave}
      />,
    );
    const toggle = screen.getByRole<HTMLInputElement>("switch", { name: "Self Assessment" });
    expect(toggle.checked).toBe(true);
    fireEvent.click(toggle);
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ enabledPages: ["budget"], dashboardWidgets: [] }),
    );
  });

  it("switches a section that is not a page on its page list only", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<SectionsYouUse profile={NOTHING_ON} switches={ALL} onSave={onSave} />);
    fireEvent.click(screen.getByRole("switch", { name: "Self-employed and business invoicing" }));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ enabledPages: ["accounts", "budget", "invoicing"] }),
    );
  });

  it("keeps the default pages on when nothing is stored yet", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <SectionsYouUse
        profile={{ enabledPages: [], dashboardWidgets: [] }}
        switches={ALL}
        onSave={onSave}
      />,
    );
    // Nothing stored is the default set, so Property and mortgage reads as on.
    const mortgage = screen.getByRole<HTMLInputElement>("switch", {
      name: "Property and mortgage",
    });
    expect(mortgage.checked).toBe(true);
    fireEvent.click(screen.getByRole("switch", { name: "Landlord and buy to let" }));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage", "landlord"],
      }),
    );
  });

  it("says so on the card when the change could not be saved", async () => {
    const onSave = vi.fn().mockRejectedValue(new Error("boom"));
    render(<SectionsYouUse profile={NOTHING_ON} switches={ALL} onSave={onSave} />);
    fireEvent.click(screen.getByTestId("section-switch-tax"));
    const alert = await screen.findByTestId("profile-modules-error");
    expect(alert.getAttribute("role")).toBe("alert");
    expect(alert.textContent).toBe(
      "We could not change the Self Assessment section. Nothing has changed. Try again.",
    );
    expect(screen.getByTestId<HTMLInputElement>("section-switch-tax").disabled).toBe(false);
  });
});

describe("the failure words", () => {
  it("name the switch that could not be changed", async () => {
    const onSave = vi.fn().mockRejectedValue(new Error("boom"));
    render(<SectionsYouUse profile={NOTHING_ON} switches={ALL} onSave={onSave} />);
    fireEvent.click(screen.getByTestId("section-switch-landlord"));
    expect((await screen.findByTestId("profile-modules-error")).textContent).toBe(
      "We could not change the Landlord and buy to let section. Nothing has changed. Try again.",
    );
  });
});
