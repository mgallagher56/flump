import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import type { Account } from "~/containers/accounts/types";
import customRender from "~/testUtils/customRender";
import { SavingsAccountsList } from "./SavingsAccountsList";

const mockSubmit = vi.fn();
const fetcherData = { current: null as unknown };
vi.mock("react-router", async () => {
  const actual = await vi.importActual<any>("react-router");
  return {
    ...actual,
    useFetcher: () => ({
      submit: mockSubmit,
      state: "idle",
      data: fetcherData.current,
    }),
    useNavigate: () => vi.fn(),
    Link: ({ to, children, ...rest }: any) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  };
});

describe("<SavingsAccountsList />", () => {
  const mockAccounts: Array<Account> = [
    {
      id: "acc-1",
      name: "High Yield Saver",
      type: "Savings",
      balance: 10_000.4,
      interestRate: 4.75,
      monthlyContribution: 250,
      created_at: "2026-01-01",
      user_id: "u1",
    },
  ];

  test("shows one figure per row: the balance in whole pounds", () => {
    const { container } = customRender(<SavingsAccountsList accounts={mockAccounts} />);
    expect(screen.getByText("Your accounts")).toBeDefined();
    const row = container.querySelector("[data-list-row]") as HTMLElement;
    expect(row.textContent).toContain("High Yield Saver");
    // P65: every row shows its one figure, a single account too: £10,000.40 to the pound is £10,000.
    expect(row.textContent).toContain("£10,000");
    expect(row.textContent).not.toContain("4.75%");
    expect(row.textContent).not.toContain("£250");
    expect(screen.getByRole("link", { name: "High Yield Saver" }).getAttribute("href")).toBe(
      "/app/accounts/acc-1",
    );
  });

  test("has no ISA bar: the allowance is the KPI above, shown once", () => {
    customRender(<SavingsAccountsList accounts={mockAccounts} />);
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  test("has no number inputs (money is edited in the account form)", () => {
    const { container } = customRender(<SavingsAccountsList accounts={mockAccounts} />);
    expect(container.querySelector('input[type="number"]')).toBeNull();
  });

  test("keeps accounts past the eighth behind a drawer", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      ...mockAccounts[0],
      id: `acc-${i}`,
      name: `Account ${i}`,
    }));
    customRender(<SavingsAccountsList accounts={many} />);
    expect(screen.getByText("2 more accounts")).toBeDefined();
  });

  test("opens the edit form for an account", () => {
    customRender(<SavingsAccountsList accounts={mockAccounts} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit High Yield Saver" }));
    expect(screen.getByRole("dialog", { name: "Edit savings account" })).toBeDefined();
  });

  const ui = () => <SavingsAccountsList accounts={mockAccounts} />;

  describe("delete confirmation", () => {
    // Delete lives inside the account's edit dialog: Edit, then "Delete account", then confirm.
    const openDelete = () => {
      fireEvent.click(screen.getByRole("button", { name: "Edit High Yield Saver" }));
      fireEvent.click(
        within(screen.getByRole("dialog", { name: "Edit savings account" })).getByRole("button", {
          name: "Delete account",
        }),
      );
    };

    test("each row has one Edit button and no delete button", () => {
      customRender(<SavingsAccountsList accounts={mockAccounts} />);
      expect(screen.getByRole("button", { name: "Edit High Yield Saver" })).toBeDefined();
      expect(screen.queryByRole("button", { name: /^Delete / })).toBeNull();
    });

    beforeEach(() => {
      mockSubmit.mockClear();
      fetcherData.current = null;
    });

    test("a failed delete shows the error inline and keeps the dialog open; success closes it", () => {
      const { rerender } = customRender(ui());
      openDelete();
      fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
      expect(screen.getByRole("button", { name: "Delete account" }).hasAttribute("disabled")).toBe(
        true,
      );

      fetcherData.current = {
        success: false,
        error: "We couldn't reach the server. Please try again.",
      };
      rerender(ui());
      expect(within(screen.getByRole("alertdialog")).getByRole("alert").textContent).toBe(
        "We couldn't reach the server. Please try again.",
      );

      fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
      fetcherData.current = { success: true };
      rerender(ui());
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });

    test("Delete account in the edit dialog opens the confirm and submits nothing", () => {
      const confirmSpy = vi.fn();
      vi.stubGlobal("confirm", confirmSpy);
      customRender(<SavingsAccountsList accounts={mockAccounts} />);
      openDelete();
      const dialog = screen.getByRole("alertdialog", { name: "Delete High Yield Saver?" });
      expect(
        within(dialog).getByText("Its balance history will be deleted too. This cannot be undone."),
      ).toBeDefined();
      expect(mockSubmit).not.toHaveBeenCalled();
      expect(confirmSpy).not.toHaveBeenCalled();
    });

    test("confirm deletes once", () => {
      customRender(<SavingsAccountsList accounts={mockAccounts} />);
      openDelete();
      fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
      expect(mockSubmit).toHaveBeenCalledTimes(1);
      expect(mockSubmit).toHaveBeenCalledWith(
        { intent: "deleteAccount", accountId: "acc-1" },
        { method: "POST", action: "/app/savings" },
      );
    });

    test("cancel does nothing", () => {
      customRender(<SavingsAccountsList accounts={mockAccounts} />);
      openDelete();
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(mockSubmit).not.toHaveBeenCalled();
    });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("<SavingsAccountsList /> editing a joint account (SD-1, JO-1)", () => {
  // £7,600 stored, joint at 40%: the page row shows the share, 7,600 x 0.4 = £3,040.
  const saved: Account = {
    id: "ea1",
    name: "Easy access savings",
    type: "Saving",
    balance: 7600,
    ownership: "joint",
    sharePercent: 40,
  };
  const shareRow: Account = { ...saved, balance: 3040 };

  test("the edit form starts from the whole stored balance, not the share on the row", () => {
    customRender(<SavingsAccountsList accounts={[shareRow]} savedAccounts={[saved]} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit Easy access savings" }));
    const balance = screen.getByLabelText("Current balance") as HTMLInputElement;
    expect(balance.value.replaceAll(/[^0-9.]/g, "")).toBe("7600");
  });

  test("lists the children's savings under their own heading, with a total for more than one", () => {
    const childs: Array<Account> = [
      { id: "c1", name: "For Sam", type: "Saving", balance: 2000.4 },
      { id: "c2", name: "For Ali", type: "Saving", balance: 3000 },
    ];
    const { rerender } = customRender(
      <SavingsAccountsList accounts={childs} childrenTotal={5000.4} />,
    );
    expect(screen.getByRole("heading", { name: "Children's savings" })).toBeDefined();
    expect(screen.getByText(/They are not in your savings total/)).toBeDefined();
    expect(screen.getByTestId("savings-children-total").textContent).toBe("£5,000");
    rerender(<SavingsAccountsList accounts={childs.slice(0, 1)} childrenTotal={2000.4} />);
    // A total that repeats its one row is noise.
    expect(screen.queryByTestId("savings-children-total")).toBeNull();
  });
});
