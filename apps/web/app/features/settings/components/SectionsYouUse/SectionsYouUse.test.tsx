import { ToastProvider } from "@repo/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { SectionsYouUse } from "./SectionsYouUse";

const NOTHING_ON = { enabledPages: ["accounts", "budget"], dashboardWidgets: ["accounts"] };

describe("<SectionsYouUse />", () => {
  it("names the opt-in section Sections you use, without the word module", () => {
    render(<SectionsYouUse profile={NOTHING_ON} onSave={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Sections you use" })).toBeDefined();
    expect(screen.queryByText(/module/i)).toBeNull();
    expect(screen.getByText(/Income and expense records by tax year/)).toBeDefined();
    expect(screen.queryByText(/cost records/)).toBeNull();
  });

  it("opts in to Self Assessment straight away, on the menu and the dashboard", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <ToastProvider>
        <SectionsYouUse profile={NOTHING_ON} onSave={onSave} />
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

  it("opts out again, taking tax off both lists and nothing else", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <SectionsYouUse
        profile={{ enabledPages: ["tax", "budget"], dashboardWidgets: ["tax"] }}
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

  it("says so on the card when the change could not be saved", async () => {
    const onSave = vi.fn().mockRejectedValue(new Error("boom"));
    render(<SectionsYouUse profile={NOTHING_ON} onSave={onSave} />);
    fireEvent.click(screen.getByTestId("self-assessment-module-toggle"));
    const alert = await screen.findByTestId("profile-modules-error");
    expect(alert.getAttribute("role")).toBe("alert");
    expect(alert.textContent).toBe(
      "We could not change the Self Assessment section. Nothing has changed. Try again.",
    );
    expect(screen.getByTestId<HTMLInputElement>("self-assessment-module-toggle").disabled).toBe(
      false,
    );
  });
});
