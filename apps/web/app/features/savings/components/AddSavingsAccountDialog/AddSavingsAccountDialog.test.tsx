import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

/** The form fields the dialog submits; each is sent only when it applies. */
type SubmitPayload = {
  intent?: string;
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

import { OutsideUk } from "~/testUtils/outsideUk";
import { AddSavingsAccountDialog } from "./AddSavingsAccountDialog";

const childSwitch = () =>
  screen.getByRole<HTMLInputElement>("switch", { name: "This is a child's money" });
const addForSam = (kind: string) => {
  render(<AddSavingsAccountDialog isOpen={true} onClose={vi.fn()} />);
  fireEvent.change(screen.getByLabelText(/Account name/), { target: { value: "For Sam" } });
  fireEvent.change(screen.getByLabelText(/Kind of account/), { target: { value: kind } });
};
const add = () => {
  fireEvent.click(screen.getByRole("button", { name: "Add account" }));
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
});

const kinds = () =>
  [...screen.getByLabelText<HTMLSelectElement>(/Kind of account/).options].map((o) => o.value);

const held = () =>
  screen.getByRole<HTMLInputElement>("switch", {
    name: "I already had this money before this month",
  });

describe("AddSavingsAccountDialog outside the UK", () => {
  it("offers no ISA kind", () => {
    render(<AddSavingsAccountDialog isOpen onClose={vi.fn()} />, { wrapper: OutsideUk });
    expect(kinds().length).toBeGreaterThan(1);
    expect(kinds().filter((kind) => kind.includes("isa"))).toEqual([]);
    expect(screen.getByPlaceholderText("For example, Easy access")).toBeDefined();
  });
  describe("money they already had", () => {
    it("is on for a new account, and nothing is sent about it", () => {
      addForSam("Saving:easy_access");
      expect(held().checked).toBe(true);
      expect(add()).not.toHaveProperty("heldBefore");
    });

    it("is sent when switched off", () => {
      addForSam("Saving:easy_access");
      fireEvent.click(held());
      expect(add()).toMatchObject({ heldBefore: "false" });
    });
  });

  describe("a child's money", () => {
    it("is off for a new account, and nothing is sent about it", () => {
      addForSam("Saving:easy_access");
      expect(childSwitch().checked).toBe(false);
      expect(add()).not.toHaveProperty("childMoney");
    });

    it("is sent when switched on", () => {
      addForSam("Saving:easy_access");
      fireEvent.click(childSwitch());
      expect(add()).toMatchObject({ childMoney: "true" });
    });

    it("is held on for a Junior ISA, whose kind sends the mark too", () => {
      addForSam("Investment:junior_isa");
      expect(childSwitch().checked).toBe(true);
      expect(childSwitch().disabled).toBe(true);
      expect(add()).toMatchObject({
        type: "Investment",
        accountSubtype: "junior_isa",
        childMoney: "true",
      });
    });
  });
});
