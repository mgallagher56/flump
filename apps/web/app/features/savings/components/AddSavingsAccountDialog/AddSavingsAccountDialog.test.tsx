import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

/** The form fields the dialog submits; each is sent only when it applies. */
type SubmitPayload = {
  intent?: string;
  accountId?: string;
  name?: string;
  type?: string;
  accountSubtype?: string | null;
  ownership?: string;
  sharePercent?: string;
  balance?: string;
  interestRate?: string;
  monthlyContribution?: string;
};
const mockSubmit = vi.hoisted(() =>
  vi.fn<(payload: SubmitPayload, options?: { method?: string; encType?: string }) => void>(),
);
/** What the route action answered; set it and render again to deliver the answer. */
const answer = vi.hoisted(() => ({ data: undefined as unknown }));

vi.mock("react-router", () => ({
  useFetcher: () => ({ submit: mockSubmit, state: "idle", data: answer.data }),
}));

import type { Account } from "~/containers/accounts/types";
import { OutsideUk } from "~/testUtils/outsideUk";
import { AddSavingsAccountDialog, ISA_BECOMES_SOLE_NOTICE } from "./AddSavingsAccountDialog";

const CONFLICT =
  "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.";

const childSwitch = () =>
  screen.getByRole<HTMLInputElement>("switch", { name: "This is a child's money" });
const editChild = (over: object) =>
  render(
    <AddSavingsAccountDialog
      accountToEdit={{ id: "c1", name: "For Sam", type: "Saving", balance: 10, ...over }}
      isOpen={true}
      onClose={vi.fn()}
    />,
  );
const saveChild = () => {
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  return mockSubmit.mock.calls[0]?.[0];
};

describe("AddSavingsAccountDialog", () => {
  beforeEach(() => {
    mockSubmit.mockClear();
    answer.data = undefined;
  });

  it("renders the form fields when open", () => {
    render(<AddSavingsAccountDialog isOpen={true} onClose={vi.fn()} />);

    expect(screen.getByText("Add a savings account")).toBeDefined();
    expect(screen.getByLabelText(/Account name/)).toBeDefined();
    expect(screen.getByLabelText(/Kind of account/)).toBeDefined();
    expect(screen.queryByLabelText("Account type")).toBeNull();
    expect(screen.getByLabelText("Current balance")).toBeDefined();
    expect(screen.getByLabelText("Interest rate (AER)")).toBeDefined();
    expect(screen.getByLabelText("Saved each month")).toBeDefined();
  });

  it("explains Saved each month in an info icon the field names, with no inline hint", () => {
    render(<AddSavingsAccountDialog isOpen={true} onClose={vi.fn()} />);
    expect(screen.getByRole("button", { name: "About Saved each month" })).toBeDefined();
    expect(screen.getByLabelText("Saved each month").getAttribute("aria-describedby")).toBe(
      "savings-account-monthly-info",
    );
    expect(
      screen.queryByText("What you put into this account each month.", { selector: "p" }),
    ).toBeNull();
    // A plain savings rate has no InfoTip and no hint.
    expect(screen.queryByRole("button", { name: /^About Estimated annual return/ })).toBeNull();
    expect(
      screen.getByLabelText("Interest rate (AER)").getAttribute("aria-describedby"),
    ).toBeNull();
  });

  it("styles Delete account as a subtle danger button", () => {
    render(
      <AddSavingsAccountDialog
        accountToEdit={{ id: "a1", name: "Easy access", type: "Savings", balance: "100" } as never}
        isOpen={true}
        onClose={vi.fn()}
        onDeleteRequest={vi.fn()}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Delete account" }).getAttribute("data-variant"),
    ).toBe("dangerSubtle");
  });

  it("keeps Add account enabled and names what is missing on press (RC-12, P28)", () => {
    render(<AddSavingsAccountDialog isOpen={true} onClose={vi.fn()} />);
    const add = screen.getByRole("button", { name: "Add account" }) as HTMLButtonElement;
    expect(add.disabled).toBe(false);
    fireEvent.click(add);
    expect(screen.getByText("Enter a name for the account.")).toBeDefined();
    expect(screen.getByText("Choose the kind of account.")).toBeDefined();
    expect(mockSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Account name/), { target: { value: "Marcus" } });
    fireEvent.change(screen.getByLabelText(/Kind of account/), {
      target: { value: "Saving:easy_access" },
    });
    fireEvent.click(add);
    expect(mockSubmit).toHaveBeenCalledTimes(1);
  });

  it("puts Add account full width above Cancel on a phone (RC-12)", () => {
    render(<AddSavingsAccountDialog isOpen={true} onClose={vi.fn()} />);
    const add = screen.getByRole("button", { name: "Add account" });
    const cancel = screen.getByRole("button", { name: "Cancel" });
    expect(add.parentElement).toBe(cancel.parentElement);
    expect(add.parentElement?.className).toContain("flex-d_column-reverse");
    // Cancel first in the DOM, so column-reverse puts the primary on top.
    expect(cancel.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("uses a placeholder short enough for a 320px field (P44)", () => {
    render(<AddSavingsAccountDialog isOpen={true} onClose={vi.fn()} />);
    expect(screen.getByLabelText(/Account name/).getAttribute("placeholder")).toBe(
      "For example, Easy access",
    );
  });

  it("names each kind once, grouped as savings, ISAs and investments", () => {
    render(<AddSavingsAccountDialog isOpen={true} onClose={vi.fn()} />);
    const select = screen.getByLabelText(/Kind of account/) as HTMLSelectElement;
    const groups = [...select.querySelectorAll("optgroup")].map((g) => ({
      label: g.label,
      kinds: [...g.querySelectorAll("option")].map((o) => o.text),
    }));
    expect(groups).toEqual([
      {
        label: "Savings",
        kinds: [
          "Easy access savings",
          "Notice savings",
          "Regular saver",
          "Fixed term savings",
          "General savings",
          "Other savings account",
        ],
      },
      {
        label: "ISAs",
        kinds: [
          "Cash ISA",
          "Lifetime ISA (LISA)",
          "Stocks and shares ISA",
          "Junior cash ISA",
          "Junior stocks and shares ISA",
        ],
      },
      { label: "Investments", kinds: ["General investment account", "Other investment"] },
    ]);
  });

  it("stores a Stocks and Shares ISA as an Investment and labels its rate as an estimate", () => {
    render(<AddSavingsAccountDialog isOpen={true} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Account name/), { target: { value: "Vanguard" } });
    fireEvent.change(screen.getByLabelText(/Kind of account/), {
      target: { value: "Investment:stocks_and_shares_isa" },
    });
    const rate = screen.getByLabelText("Estimated annual return (%)");
    // The risk line stays visible; the explanation sits behind the "i" (owner item 23).
    expect(screen.getByText("Investment returns can go down as well as up.")).toBeDefined();
    expect(screen.getByRole("button", { name: "About Estimated annual return" })).toBeDefined();
    expect(rate.getAttribute("aria-describedby")?.split(" ")).toContain(
      "savings-account-return-info",
    );
    expect(document.getElementById("savings-account-return-info")?.textContent).toBe(
      "An estimate used for projections.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Add account" }));
    expect(mockSubmit.mock.calls[0]?.[0]).toMatchObject({
      type: "Investment",
      accountSubtype: "stocks_and_shares_isa",
    });
  });

  it("submits the create intent, leaving an empty rate and monthly amount unset, and closes once it is saved", () => {
    const onClose = vi.fn();
    const dialog = () => <AddSavingsAccountDialog isOpen={true} onClose={onClose} />;
    const { rerender } = render(dialog());
    fireEvent.change(screen.getByLabelText(/Account name/), { target: { value: " Marcus " } });
    fireEvent.change(screen.getByLabelText(/Kind of account/), { target: { value: "Saving:" } });
    fireEvent.change(screen.getByLabelText("Current balance"), { target: { value: "1200" } });
    fireEvent.click(screen.getByRole("button", { name: "Add account" }));

    expect(mockSubmit).toHaveBeenCalledWith(
      {
        intent: "createSavingsAccount",
        accountId: "",
        name: "Marcus",
        type: "Saving",
        accountSubtype: "",
        balance: "1200",
        interestRate: "",
        monthlyContribution: "",
      },
      { method: "POST", action: "/app/savings" },
    );
    // Open until the action answers, so a refused save keeps what was typed.
    expect(onClose).not.toHaveBeenCalled();
    answer.data = { success: true };
    rerender(dialog());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("never guesses a kind for a new account", () => {
    render(<AddSavingsAccountDialog isOpen={true} onClose={vi.fn()} />);
    expect((screen.getByLabelText(/Kind of account/) as HTMLSelectElement).value).toBe("");
  });

  it("keeps an edited account without a subtype as its type's Other kind, even when its name says ISA", () => {
    render(
      <AddSavingsAccountDialog
        accountToEdit={{ id: "a1", name: "Cash ISA", type: "Saving", balance: 100 }}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );
    expect((screen.getByLabelText(/Kind of account/) as HTMLSelectElement).value).toBe("Saving:");
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    // Unchanged, so the stored type and subtype are left as saved: neither is sent.
    const sent = mockSubmit.mock.calls[0]?.[0];
    expect(sent).not.toHaveProperty("type");
    expect(sent).not.toHaveProperty("accountSubtype");
  });

  it.each([
    ["Saving", "easy_access"],
    ["Saving", "cash_isa"],
    ["Saving", null],
    ["Investment", "stocks_and_shares_isa"],
    ["Investment", null],
    // A subtype that does not belong to its type shows as the type's Other kind.
    ["Saving", "general_investment"],
    ["Investment", "cash_isa"],
    // A subtype the select has no kind for.
    ["Saving", "premium_bonds"],
  ])(
    "never changes a saved %s / %s account's type or subtype unless the kind is changed",
    (type, subtype) => {
      render(
        <AddSavingsAccountDialog
          accountToEdit={{ id: "k1", name: "Pot", type, accountSubtype: subtype, balance: 10 }}
          isOpen={true}
          onClose={vi.fn()}
        />,
      );
      fireEvent.change(screen.getByLabelText(/Account name/), { target: { value: "Renamed" } });
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
      const sent = mockSubmit.mock.calls[0]?.[0];
      expect(sent).not.toHaveProperty("type");
      expect(sent).not.toHaveProperty("accountSubtype");
      expect(sent?.name).toBe("Renamed");
    },
  );

  it("sends the new type and subtype when the kind is changed", () => {
    render(
      <AddSavingsAccountDialog
        accountToEdit={{
          id: "k2",
          name: "Pot",
          type: "Saving",
          accountSubtype: "general_investment",
          balance: 10,
        }}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Kind of account/), {
      target: { value: "Investment:general_investment" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mockSubmit.mock.calls[0]?.[0]).toMatchObject({
      type: "Investment",
      accountSubtype: "general_investment",
    });
  });

  const JOINT_SAVER: Account = {
    id: "j1",
    name: "Joint saver",
    type: "Saving",
    accountSubtype: "easy_access",
    balance: 4000,
    ownership: "joint",
    sharePercent: 50,
  };

  it("leaves a joint account's ownership alone when it stays a non-ISA kind", () => {
    render(<AddSavingsAccountDialog accountToEdit={JOINT_SAVER} isOpen={true} onClose={vi.fn()} />);
    expect(screen.queryByText(ISA_BECOMES_SOLE_NOTICE)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mockSubmit.mock.calls[0]?.[0]).not.toHaveProperty("ownership");
  });

  it("says a joint account saved as an ISA becomes yours only, and sends sole", () => {
    render(<AddSavingsAccountDialog accountToEdit={JOINT_SAVER} isOpen={true} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Kind of account/), {
      target: { value: "Saving:cash_isa" },
    });
    expect(screen.getAllByText(ISA_BECOMES_SOLE_NOTICE)).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mockSubmit.mock.calls[0]?.[0]).toMatchObject({
      type: "Saving",
      accountSubtype: "cash_isa",
      ownership: "sole",
    });
  });

  it("shows no sole notice for a sole account saved as an ISA", () => {
    render(
      <AddSavingsAccountDialog
        accountToEdit={{
          id: "s1",
          name: "Saver",
          type: "Saving",
          accountSubtype: "easy_access",
          balance: 1,
          ownership: "sole",
        }}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Kind of account/), {
      target: { value: "Saving:cash_isa" },
    });
    expect(screen.queryByText(ISA_BECOMES_SOLE_NOTICE)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mockSubmit.mock.calls[0]?.[0]).not.toHaveProperty("ownership");
  });

  it("starts an edited Cash ISA from its saved kind", () => {
    render(
      <AddSavingsAccountDialog
        accountToEdit={{
          id: "a2",
          name: "ISA",
          type: "Saving",
          accountSubtype: "cash_isa",
          balance: 1,
        }}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );
    expect((screen.getByLabelText(/Kind of account/) as HTMLSelectElement).value).toBe(
      "Saving:cash_isa",
    );
  });

  it("sends the saved account's version, and after a 412 stays open with the message and what was typed", () => {
    const onClose = vi.fn();
    const account = {
      id: "acc-1",
      name: "Vanguard ISA",
      type: "Investment",
      balance: 15_000,
      updatedAt: "2026-11-14T09:30:00.123Z",
    };
    const dialog = (accountToEdit: typeof account) => (
      <AddSavingsAccountDialog accountToEdit={accountToEdit} isOpen={true} onClose={onClose} />
    );
    const { rerender } = render(dialog(account));
    fireEvent.change(screen.getByLabelText(/Account name/), { target: { value: "Renamed ISA" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mockSubmit.mock.calls[0]?.[0]).toMatchObject({
      intent: "updateSavingsAccount",
      accountId: "acc-1",
      name: "Renamed ISA",
      version: "2026-11-14T09:30:00.123Z",
    });

    // The account changed somewhere else: the action answers 412 and the loader runs again.
    answer.data = { success: false, conflict: true, error: CONFLICT };
    const latest = { ...account, balance: 15_200, updatedAt: "2026-11-15T10:00:00.000Z" };
    rerender(dialog(latest));
    expect(screen.getByRole("alert").textContent).toContain(CONFLICT);
    expect(onClose).not.toHaveBeenCalled();
    expect((screen.getByLabelText(/Account name/) as HTMLInputElement).value).toBe("Renamed ISA");

    // Saving again sends the latest version.
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mockSubmit.mock.calls[1]?.[0]).toMatchObject({
      name: "Renamed ISA",
      version: "2026-11-15T10:00:00.000Z",
    });
  });

  it("starts from the account being edited and submits the update intent", () => {
    render(
      <AddSavingsAccountDialog
        accountToEdit={{
          id: "acc-1",
          name: "Vanguard ISA",
          type: "Investment",
          balance: 15_000,
          interestRate: 7,
          monthlyContribution: 300,
        }}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText("Edit savings account")).toBeDefined();
    expect((screen.getByLabelText(/Account name/) as HTMLInputElement).value).toBe("Vanguard ISA");
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ intent: "updateSavingsAccount", accountId: "acc-1" }),
      { method: "POST", action: "/app/savings" },
    );
    // Nothing money-shaped changed, so nothing money-shaped is sent (SD-1, CH-3).
    const sent = mockSubmit.mock.calls[0]?.[0];
    expect(sent).not.toHaveProperty("balance");
    expect(sent).not.toHaveProperty("interestRate");
    expect(sent).not.toHaveProperty("monthlyContribution");
  });

  describe("a joint account (SD-1, JO-1)", () => {
    // Homeowner's "Easy access savings": £7,600 stored, joint at 40%, so the share is £3,040.
    const JOINT_40: Account = {
      id: "ea1",
      name: "Easy access savings",
      type: "Saving",
      accountSubtype: "easy_access",
      balance: 7600,
      interestRate: 4,
      ownership: "joint",
      sharePercent: 40,
    };

    it("shows the whole stored balance and says it is the whole", () => {
      render(
        <AddSavingsAccountDialog
          accountToEdit={JOINT_40 as never}
          isOpen={true}
          onClose={vi.fn()}
        />,
      );
      const balance = screen.getByLabelText("Current balance") as HTMLInputElement;
      expect(balance.value.replaceAll(/[^0-9.]/g, "")).toBe("7600");
      expect(screen.getByText("This is the whole balance. Your share is 40% of it.")).toBeDefined();
    });

    it("a rate-only save sends the new rate and no balance", () => {
      render(<AddSavingsAccountDialog accountToEdit={JOINT_40} isOpen={true} onClose={vi.fn()} />);
      fireEvent.change(screen.getByLabelText("Interest rate (AER)"), { target: { value: "4.1" } });
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
      const sent = mockSubmit.mock.calls[0]?.[0];
      expect(sent).toMatchObject({ interestRate: "4.1" });
      expect(sent).not.toHaveProperty("balance");
    });

    it("a changed balance is sent as typed, the whole", () => {
      render(<AddSavingsAccountDialog accountToEdit={JOINT_40} isOpen={true} onClose={vi.fn()} />);
      fireEvent.change(screen.getByLabelText("Current balance"), { target: { value: "8000" } });
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
      expect(mockSubmit.mock.calls[0]?.[0]).toMatchObject({ balance: "8000" });
    });

    it("sends no ownership or share when they were left alone", () => {
      render(<AddSavingsAccountDialog accountToEdit={JOINT_40} isOpen={true} onClose={vi.fn()} />);
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
      const sent = mockSubmit.mock.calls[0]?.[0];
      expect(sent).not.toHaveProperty("ownership");
      expect(sent).not.toHaveProperty("sharePercent");
      expect(sent).not.toHaveProperty("name");
    });

    it("a new share is sent with the ownership", () => {
      render(<AddSavingsAccountDialog accountToEdit={JOINT_40} isOpen={true} onClose={vi.fn()} />);
      fireEvent.change(screen.getByLabelText("Your share"), { target: { value: "50" } });
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
      expect(mockSubmit.mock.calls[0]?.[0]).toMatchObject({
        ownership: "joint",
        sharePercent: "50",
      });
    });
  });

  it("makes a saver joint from the Savings page (SD-8), and offers no ownership for an ISA", () => {
    render(<AddSavingsAccountDialog isOpen={true} partnerMode onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Account name/), { target: { value: "Our pot" } });
    fireEvent.change(screen.getByLabelText(/Kind of account/), {
      target: { value: "Saving:easy_access" },
    });
    fireEvent.change(screen.getByLabelText("Ownership"), { target: { value: "joint" } });
    expect(screen.getByText("This is the whole balance. Your share is 50% of it.")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Add account" }));
    expect(mockSubmit.mock.calls.at(-1)?.[0]).toMatchObject({
      ownership: "joint",
      sharePercent: "50",
    });
    fireEvent.change(screen.getByLabelText(/Kind of account/), {
      target: { value: "Saving:cash_isa" },
    });
    expect(screen.queryByLabelText("Ownership")).toBeNull();
  });

  it("hides ownership controls when partnerMode is off, except for already-joint accounts", () => {
    const { rerender } = render(<AddSavingsAccountDialog isOpen={true} onClose={vi.fn()} />);
    expect(screen.queryByLabelText("Ownership")).toBeNull();
    rerender(
      <AddSavingsAccountDialog
        accountToEdit={{
          id: "s-joint",
          name: "Joint saver",
          type: "Saving",
          balance: 1000,
          ownership: "joint",
          sharePercent: 50,
        }}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );
    expect((screen.getByLabelText("Ownership") as HTMLSelectElement).value).toBe("joint");
    expect((screen.getByLabelText("Your share") as HTMLInputElement).value).toBe("50");
  });

  it("keeps the Ownership select mounted when switching an already-joint account to sole with partnerMode off", () => {
    render(
      <AddSavingsAccountDialog
        accountToEdit={{
          id: "s-joint",
          name: "Joint saver",
          type: "Saving",
          balance: 1000,
          ownership: "joint",
          sharePercent: 50,
        }}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );
    const ownershipSelect = screen.getByLabelText("Ownership") as HTMLSelectElement;
    expect(ownershipSelect.value).toBe("joint");
    expect((screen.getByLabelText("Your share") as HTMLInputElement).value).toBe("50");

    fireEvent.change(ownershipSelect, { target: { value: "sole" } });
    expect((screen.getByLabelText("Ownership") as HTMLSelectElement).value).toBe("sole");
    expect(screen.queryByLabelText("Your share")).toBeNull();

    fireEvent.change(screen.getByLabelText("Ownership"), { target: { value: "joint" } });
    expect((screen.getByLabelText("Your share") as HTMLInputElement).value).toBe("50");
  });
});

const kinds = () =>
  [...screen.getByLabelText<HTMLSelectElement>(/Kind of account/).options].map((o) => o.value);

describe("AddSavingsAccountDialog outside the UK", () => {
  it("offers no ISA kind", () => {
    render(<AddSavingsAccountDialog isOpen onClose={vi.fn()} />, { wrapper: OutsideUk });
    expect(kinds().length).toBeGreaterThan(1);
    expect(kinds().filter((kind) => kind.includes("isa"))).toEqual([]);
    expect(screen.getByPlaceholderText("For example, Easy access")).toBeDefined();
  });

  it("keeps the kind of an ISA saved before a move", () => {
    const isa = { id: "a1", name: "Old ISA", type: "Saving", accountSubtype: "cash_isa" };
    render(<AddSavingsAccountDialog accountToEdit={isa as Account} isOpen onClose={vi.fn()} />, {
      wrapper: OutsideUk,
    });
    expect(kinds().filter((kind) => kind.includes("isa"))).toEqual(["Saving:cash_isa"]);
  });

  describe("a child's money", () => {
    it("is off for a new account, and sent when switched on", () => {
      render(<AddSavingsAccountDialog isOpen={true} onClose={vi.fn()} />);
      expect(childSwitch().checked).toBe(false);
      fireEvent.change(screen.getByLabelText(/Account name/), { target: { value: "For Sam" } });
      fireEvent.change(screen.getByLabelText(/Kind of account/), {
        target: { value: "Saving:easy_access" },
      });
      fireEvent.click(childSwitch());
      fireEvent.click(screen.getByRole("button", { name: "Add account" }));
      expect(mockSubmit.mock.calls[0]?.[0]).toMatchObject({ childMoney: "true" });
    });

    it("shows on for a marked account, and taking it off is sent", () => {
      editChild({ childMoney: true });
      expect(childSwitch().checked).toBe(true);
      fireEvent.click(childSwitch());
      expect(saveChild()).toMatchObject({ childMoney: "false" });
    });

    it("sends nothing about it when it is left as it was", () => {
      editChild({ childMoney: true });
      expect(saveChild()).not.toHaveProperty("childMoney");
    });

    it("is held on for a Junior ISA, whose kind sends the mark too", () => {
      editChild({});
      fireEvent.change(screen.getByLabelText(/Kind of account/), {
        target: { value: "Investment:junior_isa" },
      });
      expect(childSwitch().checked).toBe(true);
      expect(childSwitch().disabled).toBe(true);
      expect(saveChild()).toMatchObject({
        type: "Investment",
        accountSubtype: "junior_isa",
        childMoney: "true",
      });
    });
  });
});
