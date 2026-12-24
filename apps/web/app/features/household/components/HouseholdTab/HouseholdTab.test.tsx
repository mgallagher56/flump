import { HOUSEHOLD_INCOME_COMPARISON, HOUSEHOLD_SHARING } from "@flump/copy/household";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";

// The shared setup stubs react-router's fetcher; this test needs the real data router.
vi.mock("react-router", async () => await vi.importActual("react-router"));

import type { HouseholdActionData, HouseholdSettingsData } from "../../household";
import { HouseholdTab } from "./HouseholdTab";

const NOT_IN_ONE: HouseholdSettingsData = {
  state: { household: null, invitation: null },
  shareableAccounts: null,
  shareableBudgetLines: null,
};

const inOne = (
  withName: string | null,
  shareableAccounts: HouseholdSettingsData["shareableAccounts"] = [],
): HouseholdSettingsData => ({
  state: {
    household: {
      sharesJointSummary: false,
      withName,
      sharesRetirementEstimate: false,
      sharesIncomeComparison: false,
      currenciesDiffer: false,
      sharedAccountIds: null,
    },
    invitation: null,
  },
  shareableAccounts,
  shareableBudgetLines: [],
});

/** Renders the tab in a data router whose action records each submission and answers `reply`. */
const renderTab = (data: HouseholdSettingsData, reply: (form: FormData) => HouseholdActionData) => {
  const submitted: Array<Record<string, string>> = [];
  const router = createMemoryRouter(
    [
      {
        path: "/app/settings",
        element: <HouseholdTab data={data} />,
        action: async ({ request }) => {
          const form = await request.formData();
          submitted.push(Object.fromEntries(form) as Record<string, string>);
          return reply(form);
        },
      },
    ],
    { initialEntries: ["/app/settings"] },
  );
  render(<RouterProvider router={router} />);
  return { submitted };
};

describe("<HouseholdTab />", () => {
  it("in a household, opens on who it is with and how to leave, before anything else", async () => {
    renderTab(inOne("Sam"), () => ({ success: false, error: "unused" }));
    const status = await screen.findByTestId("household-with");
    expect(status.textContent).toBe("You share a household with Sam.");
    const tab = screen.getByTestId("settings-household-tab");
    const leave = within(tab).getByTestId("household-leave");
    // Who and how to leave come before the sharing switches in reading order.
    const share = within(tab).getByRole("switch", { name: HOUSEHOLD_SHARING.label });
    expect(status.compareDocumentPosition(share) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(leave.compareDocumentPosition(share) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(screen.queryByRole("button", { name: /Make a/ })).toBeNull();
  });

  it("says 'the other person' when there is no name", async () => {
    renderTab(inOne(null), () => ({ success: false, error: "unused" }));
    expect((await screen.findByTestId("household-with")).textContent).toBe(
      "You share a household with the other person.",
    );
  });

  it("has no switch that shares several accounts at once", async () => {
    renderTab(inOne("Sam"), () => ({ success: false, error: "unused" }));
    await screen.findByTestId("household-with");
    expect(screen.getAllByRole("switch").map((s) => s.getAttribute("id"))).toEqual([
      "household-share-retirement-estimate",
      "household-share-income-comparison",
    ]);
  });

  it("toggling the retirement estimate switch submits household-retirement-sharing", async () => {
    const { submitted } = renderTab(inOne("Sam"), () => ({
      intent: "household-retirement-sharing",
      sharesRetirementEstimate: true,
    }));
    const toggle = await screen.findByRole<HTMLInputElement>("switch", {
      name: HOUSEHOLD_SHARING.label,
    });
    expect(toggle.checked).toBe(false);
    await act(async () => fireEvent.click(toggle));
    await waitFor(() => expect(submitted).toHaveLength(1));
    expect(submitted[0]).toEqual({
      intent: "household-retirement-sharing",
      shares: "true",
    });
  });

  it("toggling the income comparison switch submits household-income-comparison-sharing", async () => {
    const { submitted } = renderTab(inOne("Sam"), () => ({
      intent: "household-income-comparison-sharing",
      sharesIncomeComparison: true,
    }));
    const toggle = await screen.findByRole<HTMLInputElement>("switch", {
      name: HOUSEHOLD_INCOME_COMPARISON.label,
    });
    expect(toggle.checked).toBe(false);
    await act(async () => fireEvent.click(toggle));
    await waitFor(() => expect(submitted).toHaveLength(1));
    expect(submitted[0]).toEqual({
      intent: "household-income-comparison-sharing",
      shares: "true",
    });
  });

  it("toggling an account share switch submits household-share-account", async () => {
    const { submitted } = renderTab(
      inOne("Sam", [
        {
          id: "11111111-1111-4111-8111-111111111111",
          name: "Workplace pension",
          type: "Pension",
          ownership: "sole",
          balance: 40_000,
          currency: "GBP",
          shared: false,
        },
      ]),
      () => ({
        intent: "household-share-account",
        accountId: "11111111-1111-4111-8111-111111111111",
        shared: true,
      }),
    );
    const toggle = await screen.findByRole<HTMLInputElement>("switch", {
      name: "Share Workplace pension",
    });
    expect(toggle.checked).toBe(false);
    await act(async () => fireEvent.click(toggle));
    await waitFor(() => expect(submitted).toHaveLength(1));
    expect(submitted[0]).toEqual({
      intent: "household-share-account",
      accountId: "11111111-1111-4111-8111-111111111111",
      shared: "true",
    });
  });

  it("leaving sends only the leave intent", async () => {
    const { submitted } = renderTab(inOne("Sam"), () => ({
      intent: "household-leave",
      success: true,
    }));
    fireEvent.click(await screen.findByRole("button", { name: "Leave household" }));
    const dialog = await screen.findByRole("alertdialog");
    await act(async () =>
      fireEvent.click(within(dialog).getByRole("button", { name: "Leave household" })),
    );
    await waitFor(() => expect(submitted).toHaveLength(1));
    expect(submitted[0]).toEqual({ intent: "household-leave" });
  });

  it("not in a household, makes a link and shows it once", async () => {
    const { submitted } = renderTab(NOT_IN_ONE, () => ({
      intent: "household-create-link",
      link: "https://app.example/household/join/xyz",
      expiresAt: "2026-11-27T10:00:00.000Z",
    }));
    expect(screen.queryByTestId("household-with")).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    await act(async () =>
      fireEvent.click(await screen.findByRole("button", { name: "Make a link" })),
    );
    const input = (await screen.findByRole("textbox", {
      name: "Invitation link",
    })) as HTMLInputElement;
    expect(input.value).toBe("https://app.example/household/join/xyz");
    expect(submitted).toEqual([{ intent: "household-create-link" }]);
  });

  it("shows the 409 message when making a link while already in a household", async () => {
    renderTab(NOT_IN_ONE, () => ({
      success: false,
      error:
        "You are already in a household. To join a different one, leave your current household first.",
    }));
    await act(async () =>
      fireEvent.click(await screen.findByRole("button", { name: "Make a link" })),
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "You are already in a household.",
    );
  });

  it("cancelling sends the cancel intent and hides the link", async () => {
    let call = 0;
    const { submitted } = renderTab(NOT_IN_ONE, () =>
      ++call === 1
        ? {
            intent: "household-create-link",
            link: "https://app.example/household/join/xyz",
            expiresAt: "2026-11-27T10:00:00.000Z",
          }
        : { intent: "household-cancel-link", success: true },
    );
    await act(async () =>
      fireEvent.click(await screen.findByRole("button", { name: "Make a link" })),
    );
    await screen.findByRole("textbox", { name: "Invitation link" });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cancel link" })));
    await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());
    expect(submitted[1]).toEqual({ intent: "household-cancel-link" });
  });

  it("with two currencies, says amounts are converted, and keeps leaving and sharing", async () => {
    const data = inOne("Sam");
    if (!data.state.household) {
      throw new Error("expected a household");
    }
    data.state.household.currenciesDiffer = true;
    renderTab(data, () => ({ success: false, error: "unused" }));
    expect((await screen.findByTestId("household-currency-notice")).textContent).toContain(
      "You and Sam each see shared accounts and costs in your own currency. Converted amounts are approximate.",
    );
    expect(screen.getAllByRole("button", { name: "Leave household" })).toHaveLength(1);
    expect(screen.getByText("What I share")).toBeDefined();
  });

  it("with one currency, shows no currency notice", async () => {
    renderTab(inOne("Sam"), () => ({ success: false, error: "unused" }));
    await screen.findByTestId("household-with");
    expect(screen.queryByTestId("household-currency-notice")).toBeNull();
  });

  it("shares one budget line, naming only that line, and shows a refused save", async () => {
    const data: HouseholdSettingsData = {
      ...inOne("Sam"),
      shareableBudgetLines: [
        {
          line: "line-1",
          name: "Water",
          category: "bills",
          joint: false,
          monthly: 30,
          currency: "GBP",
          severalCurrencies: false,
          shared: false,
        },
        {
          line: "housing",
          name: "Rent",
          category: "housing",
          joint: false,
          monthly: 900,
          currency: "GBP",
          severalCurrencies: false,
          shared: true,
        },
      ],
    };
    const { submitted } = renderTab(data, () => ({
      success: false,
      error: "Could not save that.",
    }));
    const water = await screen.findByRole<HTMLInputElement>("switch", { name: "Share Water" });
    expect(water.checked).toBe(false);
    expect(screen.getByRole<HTMLInputElement>("switch", { name: "Share Rent" }).checked).toBe(true);
    fireEvent.click(water);
    await waitFor(() =>
      expect(submitted).toEqual([
        { intent: "household-share-budget-line", line: "line-1", shared: "true" },
      ]),
    );
    expect(await screen.findByText("Could not save that.")).toBeDefined();
    expect(screen.getByRole<HTMLInputElement>("switch", { name: "Share Water" }).checked).toBe(
      false,
    );
  });
});
