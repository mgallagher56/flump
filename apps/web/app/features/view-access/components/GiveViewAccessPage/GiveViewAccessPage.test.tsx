import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ALL_FIGURES, ENDS, FIGURES_ON, TAX_YEARS, WAITING_ACCESS } from "../../fixtures";
import { GiveViewAccessPage } from "./GiveViewAccessPage";
import type { GiveViewAccessPageProps } from "./GiveViewAccessPage";

const submit = vi.hoisted(() => vi.fn());
vi.mock("react-router", async (original) => ({
  ...(await original<object>()),
  Link: (await vi.importActual<typeof import("react-router")>("react-router")).Link,
  useFetcher: () => ({ state: "idle", submit }),
}));

const IDLE = { pending: false, problem: null, error: null };

const page = (now: GiveViewAccessPageProps) => (
  <MemoryRouter>
    <GiveViewAccessPage {...now} />
  </MemoryRouter>
);
const show = (more: Partial<GiveViewAccessPageProps> = {}) => {
  const props: GiveViewAccessPageProps = {
    person: { name: "Alex", currency: "GBP" },
    taxYears: TAX_YEARS,
    ends: ENDS,
    draft: null,
    preview: { ...IDLE, shown: null },
    onPreview: vi.fn(),
    give: { ...IDLE, given: null },
    onGive: vi.fn(),
    onSignInAgain: vi.fn(),
    ...more,
  };
  const { rerender } = render(page(props));
  return {
    ...props,
    now: (change: Partial<GiveViewAccessPageProps>) => rerender(page({ ...props, ...change })),
  };
};

const fillIn = () => {
  fireEvent.click(screen.getByRole("radio", { name: "An accountant" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Their email address" }), {
    target: { value: "sam@example.com" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: "Your budget" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Tax records for 2026/27" }));
};
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("<GiveViewAccessPage />", () => {
  beforeEach(() => {
    submit.mockReset();
  });

  it("warns before access is given", () => {
    show();
    for (const words of [
      "Flump does not check who this person is. No one from Flump will ever ask you for access. Give it only to someone you know and trust.",
      "They can look and cannot change anything.",
      "They can keep a copy of what they see, and we cannot take that back.",
    ]) {
      expect(screen.getByText(words)).toBeTruthy();
    }
  });

  it("asks for what is missing, and puts focus on the first of it", async () => {
    const { onGive } = show();
    press("Make the link");
    expect(screen.getByText("Choose who it is for.")).toBeTruthy();
    expect(screen.getByText(/Enter a whole email address/)).toBeTruthy();
    expect(screen.getByText("Tick at least one thing they can see.")).toBeTruthy();
    await waitFor(() => expect(document.activeElement?.getAttribute("type")).toBe("radio"));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onGive).not.toHaveBeenCalled();
  });

  it("shows the address again before the link is made, then sends the choices", () => {
    const { onGive } = show();
    fillIn();
    press("Make the link");
    const dialog = screen.getByRole("alertdialog", { name: "Is this the right address?" });
    expect(within(dialog).getByText("sam@example.com")).toBeTruthy();
    expect(dialog.textContent).toContain("Your budget");
    expect(dialog.textContent).toContain("Tax records for 2026/27");
    expect(dialog.textContent).toContain("Access ends on 25 March 2027");
    expect(onGive).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Make the link" }));
    expect(onGive).toHaveBeenCalledWith({
      kind: "accountant",
      email: "sam@example.com",
      parts: ["budget"],
      taxYears: ["2026/27"],
      months: 3,
    });
  });

  it("shows what they will see, and goes back to the top of the form with the choices kept", async () => {
    const { onPreview, now } = show();
    press("See what they will see");
    expect(onPreview).not.toHaveBeenCalled();
    fillIn();
    press("See what they will see");
    expect(onPreview).toHaveBeenCalledWith({ parts: ["budget"], taxYears: ["2026/27"] });
    now({ preview: { ...IDLE, shown: { figures: ALL_FIGURES, figuresOn: FIGURES_ON } } });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("What they will see");
    press("Back to your choices");
    expect(
      screen.getByRole<HTMLInputElement>("textbox", { name: "Their email address" }).value,
    ).toBe("sam@example.com");
    await waitFor(() =>
      expect(document.activeElement?.textContent).toBe(
        "Give view-only accessLet someone look at the parts you tick.",
      ),
    );
  });

  it("drops each error as soon as its field is put right, and not before", () => {
    show();
    press("Make the link");
    const email = screen.getByRole("textbox", { name: "Their email address" });
    fireEvent.click(screen.getByRole("checkbox", { name: "Your budget" }));
    expect(screen.queryByText("Tick at least one thing they can see.")).toBeNull();
    expect(screen.getByText("Choose who it is for.")).toBeTruthy();
    fireEvent.change(email, { target: { value: "sam@" } });
    expect(screen.getByText(/Enter a whole email address/)).toBeTruthy();
    fireEvent.change(email, { target: { value: "sam@example.com" } });
    expect(screen.queryByText(/Enter a whole email address/)).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "An accountant" }));
    expect(screen.queryByText("Choose who it is for.")).toBeNull();
  });

  it("marks nothing wrong that was not asked about yet", () => {
    show();
    fireEvent.click(screen.getByRole("checkbox", { name: "Your budget" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Your budget" }));
    expect(screen.queryByText("Tick at least one thing they can see.")).toBeNull();
    expect(screen.queryByText("Choose who it is for.")).toBeNull();
  });

  it("says when the figures could not be read", () => {
    const { now } = show();
    fillIn();
    press("See what they will see");
    now({ preview: { ...IDLE, problem: "other", error: "We could not get them.", shown: null } });
    expect(screen.getByRole("alert").textContent).toContain("We could not get them.");
  });

  it("says what went wrong in the dialog, and only about this try", () => {
    const { now } = show();
    fillIn();
    now({ give: { ...IDLE, problem: "other", error: "Five at once.", given: null } });
    press("Make the link");
    expect(screen.queryByText("Five at once.")).toBeNull();
    const dialog = screen.getByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Make the link" }));
    expect(within(dialog).getByRole("alert").textContent).toContain("Five at once.");
  });

  it("keeps the ticks, and never the address, over signing in again", () => {
    const { now, onSignInAgain } = show();
    fillIn();
    now({ give: { ...IDLE, problem: "recent-login", error: "x", given: null } });
    press("Make the link");
    const dialog = screen.getByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Make the link" }));
    expect(dialog.textContent).toContain("you need to type the email address again");
    fireEvent.click(within(dialog).getByRole("button", { name: "Sign in again" }));
    expect(submit).toHaveBeenCalledWith(
      { next: "/app/view-access/give" },
      { method: "post", action: "/logout" },
    );
    expect(onSignInAgain).toHaveBeenCalledWith({
      accessId: null,
      kind: "accountant",
      add: { parts: ["budget"], taxYears: ["2026/27"] },
      remove: { parts: [], taxYears: [] },
      months: 3,
    });
  });

  it("starts from the ticks that were kept", () => {
    show({
      draft: {
        accessId: null,
        kind: "other",
        add: { parts: ["pay"], taxYears: ["2019/20"] },
        remove: { parts: [], taxYears: [] },
        months: 12,
      },
    });
    expect(screen.getByText(/We kept your ticks/)).toBeTruthy();
    expect(
      screen.getByRole<HTMLInputElement>("checkbox", { name: "Your pay and pension payments" })
        .checked,
    ).toBe(true);
    expect(screen.getByRole<HTMLInputElement>("radio", { name: /In 12 months/ }).checked).toBe(
      true,
    );
  });

  it("shows the link in the form's place", () => {
    show({ give: { ...IDLE, given: { access: WAITING_ACCESS, link: "https://a.example/x" } } });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Your link is ready");
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});
