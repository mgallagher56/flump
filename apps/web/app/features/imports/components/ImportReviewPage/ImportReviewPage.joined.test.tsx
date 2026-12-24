import type { PreviewAsk } from "@flump/finance-engine/imports";
import {
  EXISTING_ACCOUNTS,
  JOINED_BATCH,
  JOINED_COMMITTED_BATCH,
  JOINED_PREVIEW,
  joinedPreviewFor,
  DISCARDED_BATCH,
  REVERTED_BATCH,
} from "@flump/finance-engine/imports-fixtures";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { BackendError } from "~/services/backend-error";
import type { ImportActions } from "../../useImportActions";
import { ImportReviewPage } from "./ImportReviewPage";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const makeActions = (over: Partial<ImportActions> = {}): ImportActions => ({
  preview: vi.fn(async (ask) => joinedPreviewFor(JOINED_PREVIEW, ask)),
  commit: vi.fn(async () => JOINED_COMMITTED_BATCH),
  revert: vi.fn(async () => REVERTED_BATCH),
  discard: vi.fn(async () => DISCARDED_BATCH),
  ...over,
});

const renderPage = (actions = makeActions(), initialPreview = JOINED_PREVIEW) => {
  render(
    <MemoryRouter>
      <ImportReviewPage
        actions={actions}
        batch={JOINED_BATCH}
        existingAccounts={EXISTING_ACCOUNTS}
        initialPreview={initialPreview}
        now={new Date("2026-11-14T10:00:00Z")}
      />
    </MemoryRouter>,
  );
  return actions;
};
const choose = (id: string, name: string) =>
  userEvent.click(within(screen.getByTestId(`import-match-${id}`)).getByRole("radio", { name }));
const goal = () => screen.getByTestId<HTMLInputElement>("change-tick-goal");
const next = () => userEvent.click(screen.getByTestId("import-next-step"));
/** Save takes no press for half a second after Next, so a double press cannot save. */
const settle = () => {
  const later = Date.now() + 550;
  vi.spyOn(Date, "now").mockReturnValue(later);
};
const confirmDeletes = () =>
  userEvent.click(screen.getByRole("button", { name: "Delete and save" }));

describe("ImportReviewPage, for accounts and other records together", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("asks about set-up answers first, with one of each picked", () => {
    const actions = renderPage();
    expect(screen.getByRole("heading", { name: "You already have some of these" })).toBeDefined();
    expect(screen.getByTestId("import-net-worth").textContent).toBe(
      "Net worth now£3,800After saving£9,530",
    );
    const cash = within(screen.getByTestId("import-match-cash"));
    expect(cash.getByRole<HTMLInputElement>("radio", { name: "Use my file" }).checked).toBe(true);
    expect(cash.getByText("£5,000").tagName).toBe("S");
    const rent = within(screen.getByTestId("import-match-housing"));
    expect(rent.getByRole<HTMLInputElement>("radio", { name: "Keep Flump's" }).checked).toBe(true);
    // By hand: 340 + 145 + 210 + 60 = 755.
    expect(screen.getByTestId("import-match-living").textContent).toContain("4 budget lines£755");
    expect(screen.getByTestId("import-plan").textContent).toBe(
      "Next: check 4 new accounts, 5 monthly balances and 5 changes.",
    );
    expect(screen.queryByTestId("import-commit")).toBeNull();
    expect(actions.preview).not.toHaveBeenCalled();
  });

  it("saves everything together, with the choices that were shown", async () => {
    const actions = renderPage();
    await choose("debts", "Keep both");
    await waitFor(() =>
      expect(actions.preview).toHaveBeenCalledWith(
        expect.objectContaining({
          matches: { cash: "file", debts: "both", housing: "saved", living: "file" },
        }),
        expect.any(AbortSignal),
      ),
    );
    await waitFor(() =>
      expect(screen.getByTestId<HTMLButtonElement>("import-next-step").disabled).toBe(false),
    );
    await next();
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
    expect(screen.queryByTestId("change-row-rent")).toBeNull();
    expect(screen.getByTestId("import-commit").textContent).toBe(
      "Save 4 new accounts, 5 monthly balances and 5 changes",
    );
    settle();
    await userEvent.click(screen.getByTestId("import-commit"));
    expect(actions.commit).not.toHaveBeenCalled();
    expect(
      within(screen.getByTestId("delete-changes-list"))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Cash and emergency savings", "General living and outgoings"]);
    await confirmDeletes();
    expect(actions.commit).toHaveBeenCalledWith(
      {
        parts: ["accounts", "changes"],
        matches: [
          { id: "cash", choice: "file", version: "v-cash" },
          { id: "debts", choice: "both", version: "v-debts" },
          { id: "housing", choice: "saved", version: "v-housing" },
          { id: "living", choice: "file", version: "v-living" },
        ],
        accountMap: { current: null, easy: null, "cash-isa": null, card: null },
        overwriteManual: [],
        rows: ["food", "energy", "car", "phone", "goal"],
        confirmDeletes: true,
      },
      4,
    );
    await screen.findByRole("heading", { name: "Import saved" });
    expect(screen.getByRole("status").textContent).toBe(
      "4 new accounts created, 5 new balances saved, 5 changes saved, 1 skipped.",
    );
    expect(screen.getByRole("link", { name: "View net worth history" })).toBeDefined();
    expect(screen.getByTestId("import-undo")).toBeDefined();
  });

  it("holds back a goal on an account that is left out, and goes back to the answers", async () => {
    renderPage();
    await next();
    expect(goal().checked).toBe(true);
    await userEvent.click(screen.getByTestId("import-tick-account-cash-isa"));
    expect(goal().disabled).toBe(true);
    expect(screen.getByTestId("change-row-goal").textContent).toContain(
      "The account this change is on is left out, so this change is not saved.",
    );
    await userEvent.click(screen.getByTestId("import-tick-account-cash-isa"));
    expect(goal().checked).toBe(true);
    await userEvent.click(screen.getByTestId("import-back-step"));
    expect(screen.getByTestId("import-matches")).toBeDefined();
  });

  it("asks before saving when a set-up answer comes up only once more has arrived", async () => {
    const early = { ...JOINED_PREVIEW, stillArriving: true, matches: [], netWorth: null };
    const actions = renderPage(makeActions(), early);
    expect(screen.getByRole("heading", { name: "Review import" })).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Check again" }));
    await screen.findByRole("heading", { name: "You already have some of these" });
    expect(screen.queryByTestId("import-commit")).toBeNull();
    // The first answer keeps both; Flump suggests otherwise, so it is worked out again unasked.
    await waitFor(() => expect(actions.preview).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.getByTestId<HTMLButtonElement>("import-next-step").disabled).toBe(false),
    );
  });

  it("does not save on the second press of a double press on Next", async () => {
    const actions = renderPage();
    await next();
    fireEvent.click(screen.getByTestId("import-commit"));
    expect(screen.queryByTestId("delete-changes-list")).toBeNull();
    expect(actions.commit).not.toHaveBeenCalled();
  });

  it("offers another try when a choice could not be checked", async () => {
    const preview = vi
      .fn(async (ask: PreviewAsk) => joinedPreviewFor(JOINED_PREVIEW, ask))
      .mockRejectedValueOnce(new Error("offline"));
    renderPage(makeActions({ preview }));
    await choose("cash", "Keep both");
    expect((await screen.findByTestId("import-error")).textContent).toContain(
      "Your choices could not be checked, so nothing can be saved yet. Try again.",
    );
    expect(screen.getByTestId<HTMLButtonElement>("import-next-step").disabled).toBe(true);
    await userEvent.click(screen.getByTestId("import-try-again"));
    await waitFor(() =>
      expect(screen.getByTestId<HTMLButtonElement>("import-next-step").disabled).toBe(false),
    );
    expect(screen.queryByTestId("import-error")).toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId("import-next-step"));
  });

  it("stops asking when the answer never matches the choice", async () => {
    const actions = makeActions({ preview: vi.fn(async () => ({ ...JOINED_PREVIEW })) });
    renderPage(actions);
    await choose("cash", "Keep both");
    await screen.findByTestId("import-try-again");
    expect(actions.preview).toHaveBeenCalledTimes(1);
  });

  it("drops the net worth after saving once a balance is left out", async () => {
    renderPage();
    expect(screen.getByTestId("import-net-worth")).toBeDefined();
    await next();
    await userEvent.click(screen.getByTestId("import-tick-account-cash-isa"));
    await userEvent.click(screen.getByTestId("import-back-step"));
    expect(screen.queryByTestId("import-net-worth")).toBeNull();
  });

  it("says why it asks again when a match in the table changes what the file covers", async () => {
    const preview = vi.fn(async (ask: PreviewAsk) => {
      const shown = joinedPreviewFor(JOINED_PREVIEW, ask);
      return ask.accountMap?.easy
        ? {
            ...shown,
            matches: shown.matches?.map((m) => (m.id === "cash" ? { ...m, version: "v-2" } : m)),
          }
        : shown;
    });
    renderPage(makeActions({ preview }));
    await next();
    await userEvent.selectOptions(
      screen.getByTestId("import-map-easy"),
      EXISTING_ACCOUNTS[0]?.id ?? "",
    );
    const notice = await screen.findByTestId("import-notice");
    expect(notice.textContent).toContain(
      "That changed what your file covers, so check these once more.",
    );
    expect(screen.getByTestId("import-matches")).toBeDefined();
    expect(document.activeElement).toBe(notice);
  });

  it("says so when only part of what replaces a set-up answer is saved", async () => {
    renderPage();
    await next();
    expect(screen.queryByTestId("import-partly")).toBeNull();
    await userEvent.click(screen.getByTestId("import-tick-account-cash-isa"));
    expect(screen.getByTestId("import-partly").textContent).toContain(
      "You left out some of what takes the place of Cash and emergency savings.",
    );
  });

  it("returns to the answers when the figures in Flump changed since", async () => {
    const refused = new BackendError("client", "/imports/x/commit", 409);
    refused.code = "import_changed";
    renderPage(makeActions({ commit: vi.fn().mockRejectedValue(refused) }));
    await next();
    settle();
    await userEvent.click(screen.getByTestId("import-commit"));
    await confirmDeletes();
    expect((await screen.findByTestId("import-notice")).textContent).toContain(
      "Your figures in Flump changed after you opened this import, so nothing was saved.",
    );
    expect(screen.getByTestId("import-matches")).toBeDefined();
    expect(document.activeElement).toBe(screen.getByTestId("import-notice"));
  });
});
