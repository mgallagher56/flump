import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ALL_FIGURES, ENDED_ACCESS, ENDS, OPEN_ACCESS } from "../../fixtures";
import { takeViewAccessDraft } from "../../viewAccessDraft";
import { ChangeViewAccessPage } from "./ChangeViewAccessPage";
import type { ChangeViewAccessPageProps } from "./ChangeViewAccessPage";

const submit = vi.hoisted(() => vi.fn());
vi.mock("react-router", async (original) => ({
  ...(await original<object>()),
  Link: (await vi.importActual<typeof import("react-router")>("react-router")).Link,
  useFetcher: () => ({ state: "idle", submit }),
}));

const IDLE = { pending: false, problem: null, error: null };

/** An access to pay, the budget and 2026/27, which ends on 25 March 2027. */
const show = (more: Partial<ChangeViewAccessPageProps> = {}) => {
  const props: ChangeViewAccessPageProps = {
    person: { name: "Alex", currency: "GBP" },
    access: OPEN_ACCESS,
    taxYears: ["2025/26"],
    ends: ENDS,
    draft: null,
    preview: { ...IDLE, figures: ALL_FIGURES },
    onPreview: vi.fn(),
    save: { ...IDLE, saved: false },
    onSave: vi.fn(),
    stop: { ...IDLE, stopped: false },
    onStop: vi.fn(),
    ...more,
  };
  render(
    <MemoryRouter>
      <ChangeViewAccessPage {...props} />
    </MemoryRouter>,
  );
  return props;
};
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const tick = (name: string) => fireEvent.click(screen.getByRole("checkbox", { name }));

describe("<ChangeViewAccessPage />", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("names whose access it is, and never asks for the address again", () => {
    show();
    expect(screen.getByText("sam@example.com")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("sends only what to add, what to remove and a new end", () => {
    const { onSave } = show();
    tick("Your pay and pension payments");
    tick("Tax records for 2025/26");
    // Ticked before, though its records are gone now: it can still be taken away.
    tick("Tax records for 2026/27");
    press("Save changes");
    expect(onSave).toHaveBeenCalledWith({
      add: { parts: [], taxYears: ["2025/26"] },
      remove: { parts: ["pay"], taxYears: ["2026/27"] },
      months: null,
    });
  });

  it("offers to stop when nothing would be left, and does not send that", () => {
    const { onSave, onStop } = show();
    tick("Your pay and pension payments");
    tick("Your budget");
    tick("Tax records for 2026/27");
    press("Save changes");
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/would leave them nothing to see/)).toBeTruthy();
    press("Stop access");
    expect(onStop).toHaveBeenCalledOnce();
  });

  it("offers to stop when another tab already took the rest away", () => {
    show({ save: { pending: false, problem: "nothing-left", error: "x", saved: false } });
    expect(screen.getByRole("button", { name: "Stop access" })).toBeTruthy();
  });

  it("keeps the ticks over signing in again, with whose access they are for", () => {
    show({ save: { pending: false, problem: "recent-login", error: "x", saved: false } });
    tick("What you own and what you owe");
    press("Sign in again");
    expect(submit).toHaveBeenCalledWith(
      { next: "/app/view-access/give" },
      { method: "post", action: "/logout" },
    );
    expect(takeViewAccessDraft()).toMatchObject({
      accessId: OPEN_ACCESS.id,
      parts: ["pay", "budget", "accounts"],
    });
  });

  it("shows what they will see", () => {
    const { onPreview } = show();
    press("See what they will see");
    expect(onPreview).toHaveBeenCalledWith({ parts: ["pay", "budget"], taxYears: ["2026/27"] });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("What they will see");
  });

  it.each([
    [{ save: { ...IDLE, saved: true } }, "Changes saved"],
    [{ stop: { ...IDLE, stopped: true } }, "Access for sam@example.com has stopped."],
    [{ access: ENDED_ACCESS }, "This access has already ended"],
  ])("says what happened in the form's place: %#", (more, words) => {
    show(more);
    expect(screen.getByRole("status").textContent).toContain(words);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByRole("link", { name: "Back to Settings" })).toBeTruthy();
  });

  it("says when it could not be saved", () => {
    show({ save: { pending: false, problem: "other", error: "Not saved.", saved: false } });
    expect(screen.getByRole("alert").textContent).toContain("Not saved.");
  });
});
