import { ACCOUNT_FORM } from "@flump/copy/accountForms";
import { ToastProvider } from "@repo/ui";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import AddEditAccountsDialogBtn from "./AddEditAccountsDialog";

const mocks = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockFetcherSubmit: vi.fn(),
  fetcher: { state: "idle", data: null },
}));

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useLoaderData: mocks.mockUseLoaderData,
    useRevalidator: () => ({ revalidate: vi.fn() }),
    useFetcher: () => ({
      submit: mocks.mockFetcherSubmit,
      state: mocks.fetcher.state,
      data: mocks.fetcher.data,
      Form: "form",
    }),
    Form: ({ children }: { children: ReactNode }) => <form>{children}</form>,
  };
});

const SERVER_DOWN = "We couldn't reach the server. Please try again.";
const accounts = [{ id: "123456", name: "Monzo Current", type: "Current", balance: 10 }];

const lastSubmit = () => mocks.mockFetcherSubmit.mock.calls.at(-1)?.[0] as Record<string, string>;

/** Each save posted: its key, and what the form held then and at the earlier tries. */
const sent = () =>
  mocks.mockFetcherSubmit.mock.calls.map(([fields]: Array<unknown>) => {
    const posted = new Map<string, unknown>(Object.entries(fields ?? {}));
    const current: unknown = JSON.parse(String(posted.get("current")));
    const tries: unknown = JSON.parse(String(posted.get("tries")));
    return { requestId: posted.get("requestId"), current, tries };
  });

describe("AddEditAccountsDialog action outcomes", () => {
  beforeEach(() => {
    mocks.mockUseLoaderData.mockReturnValue({ accounts, bankConnectionsEnabled: true });
    mocks.mockFetcherSubmit.mockClear();
    mocks.fetcher.state = "idle";
    mocks.fetcher.data = null;
  });

  test("a failed delete shows the error in the question and keeps the dialog open", async () => {
    const ui = () => <AddEditAccountsDialogBtn isEditAccount accountId="123456" />;
    const { getByText, getByRole, queryByRole, rerender, user } = customRender(ui());
    await user.click(getByText("Edit"));
    await user.click(getByText("Delete"));
    const confirmName = /^Delete (?!.*\?)/;
    await user.click(getByRole("button", { name: confirmName }));
    expect(mocks.mockFetcherSubmit).toHaveBeenCalledTimes(1);
    // The one dialog stays open on the question while the request is outstanding.
    expect(queryByRole("alertdialog")).toBeNull();
    expect(getByRole("dialog", { name: /^Delete .*\?$/ })).toBeDefined();

    mocks.fetcher.data = { success: false, error: SERVER_DOWN };
    rerender(ui());
    expect(getByRole("alert").textContent).toBe(SERVER_DOWN);
    expect(getByRole("dialog", { name: /^Delete .*\?$/ })).toBeDefined();

    // Retry succeeds: only now does it close.
    await user.click(getByRole("button", { name: confirmName }));
    mocks.fetcher.data = { success: true };
    rerender(ui());
    expect(queryByRole("dialog")).toBeNull();
  });

  test("a failed save shows the error and keeps the modal open; success closes it", async () => {
    const ui = () => <AddEditAccountsDialogBtn isEditAccount accountId="123456" />;
    const { getByText, getAllByText, getByRole, queryByRole, rerender, user } = customRender(ui());
    await user.click(getByText("Edit"));
    await user.click(getAllByText("Save")[0]);
    expect(mocks.mockFetcherSubmit).toHaveBeenCalledTimes(1);
    expect(getByRole("dialog")).toBeDefined();

    mocks.fetcher.data = { success: false, error: SERVER_DOWN };
    rerender(ui());
    expect(getByRole("alert").textContent).toBe(SERVER_DOWN);
    expect(getByRole("dialog")).toBeDefined();

    await user.click(getAllByText("Save")[0]);
    mocks.fetcher.data = { success: true };
    rerender(ui());
    expect(queryByRole("dialog")).toBeNull();
  });

  test("a create sends one request id per opening: the same on a retry, a new one when reopened", async () => {
    const ui = () => <AddEditAccountsDialogBtn />;
    const { getByText, getAllByText, getByRole, rerender, user } = customRender(ui());
    const sentId = (call: number) =>
      (mocks.mockFetcherSubmit.mock.calls[call]?.[0] as Record<string, string> | undefined)
        ?.requestId;
    await user.click(getByText("Add account"));
    await user.type(getByRole("textbox", { name: "Name" }), "Pot");
    await user.click(getAllByText("Add account").at(-1));
    mocks.fetcher.data = { success: false, error: SERVER_DOWN };
    rerender(ui());
    expect(getByRole("alert").textContent).toBe(SERVER_DOWN);
    await user.click(getAllByText("Add account").at(-1));
    expect(sentId(0)).toMatch(/\S/);
    expect(sentId(1)).toBe(sentId(0));

    mocks.fetcher.data = { success: true };
    rerender(ui());
    await user.click(getByText("Add account"));
    await user.type(getByRole("textbox", { name: "Name" }), "Pot");
    await user.click(getAllByText("Add account").at(-1));
    expect(sentId(2)).not.toBe(sentId(0));
  });

  test("an add keeps its key when the form is closed, until it is known to have landed", async () => {
    const { getByText, getAllByText, getByRole, rerender, user } = customRender(
      <AddEditAccountsDialogBtn />,
    );
    const add = async (name: string) => {
      await user.clear(getByRole("textbox", { name: "Name" }));
      await user.type(getByRole("textbox", { name: "Name" }), name);
      await user.click(getAllByText("Add account").at(-1));
    };
    await user.click(getByText("Add account"));
    await add("Pot");
    mocks.fetcher.data = { success: false, error: SERVER_DOWN };
    rerender(<AddEditAccountsDialogBtn />);
    // Changed and saved again: with what was sent before, so one that landed is found.
    await add("Jar");
    expect(sent().map(({ current }) => current)).toMatchObject([{ name: "Pot" }, { name: "Jar" }]);
    expect(sent().map(({ tries }) => tries)).toMatchObject([[], [{ name: "Pot" }]]);

    await user.click(getByRole("button", { name: "Cancel" }));
    await user.click(getByText("Add account"));
    await add("Pot");
    expect(sent()[2]?.requestId).toBe(sent()[0]?.requestId);
    expect(sent()[2]?.tries).toEqual([]);
    // One had landed: said, and nothing more is sent from here.
    mocks.fetcher.data = {
      success: false,
      error: ACCOUNT_FORM.savedEarlier,
      savedEarlier: true,
    };
    rerender(<AddEditAccountsDialogBtn />);
    expect(getByRole("alert").textContent).toBe(ACCOUNT_FORM.savedEarlier);
    await user.click(getAllByText("Add account").at(-1));
    expect(sent()).toHaveLength(3);

    await user.click(getByRole("button", { name: "Cancel" }));
    await user.click(getByText("Add account"));
    await add("Pot");
    expect(sent()[3]?.requestId).not.toBe(sent()[0]?.requestId);
  });

  test("a save that answers with a notice closes the dialog and shows the notice", async () => {
    const NOTICE =
      "We saved your mortgage but could not save your home value. Add it on the mortgage page.";
    const ui = () => (
      <ToastProvider>
        <AddEditAccountsDialogBtn />
      </ToastProvider>
    );
    const { getByText, getAllByText, getByRole, queryByRole, findByText, rerender, user } =
      customRender(ui());
    await user.click(getByText("Add account"));
    await user.type(getByRole("textbox", { name: "Name" }), "Pot");
    await user.click(getAllByText("Add account").at(-1));
    mocks.fetcher.data = { success: true, notice: NOTICE };
    rerender(ui());
    expect(queryByRole("dialog")).toBeNull();
    expect(await findByText(NOTICE)).toBeDefined();
  });

  test("a failed create shows the error and keeps the modal open", async () => {
    const ui = () => <AddEditAccountsDialogBtn />;
    const { getByText, getAllByText, getByRole, rerender, user } = customRender(ui());
    await user.click(getByText("Add account"));
    await user.type(getByRole("textbox", { name: "Name" }), "Pot");
    await user.click(getAllByText("Add account").at(-1));
    expect(mocks.mockFetcherSubmit).toHaveBeenCalledTimes(1);

    mocks.fetcher.data = { success: false, error: SERVER_DOWN };
    rerender(ui());
    expect(getByRole("alert").textContent).toBe(SERVER_DOWN);
    expect(getByRole("dialog")).toBeDefined();
  });

  test("a save with no name says so, moves to the box and sends nothing", async () => {
    const { getByText, getAllByText, getByRole, queryByText, user } = customRender(
      <AddEditAccountsDialogBtn />,
    );
    await user.click(getByText("Add account"));
    expect(queryByText("Enter a name for this account.")).toBeNull();
    await user.click(getAllByText("Add account").at(-1));
    expect(getByText("Enter a name for this account.")).toBeDefined();
    expect(document.activeElement).toBe(getByRole("textbox", { name: "Name" }));
    expect(mocks.mockFetcherSubmit).not.toHaveBeenCalled();
  });

  describe("student loan repayment plan", () => {
    const planAccounts = [
      { id: "sl1", name: "SLC", type: "Student Loan", balance: -40_000, studentLoanPlan: "PLAN_5" },
      { id: "c1", name: "Current", type: "Current", balance: 10, studentLoanPlan: null },
    ];

    beforeEach(() => {
      mocks.mockUseLoaderData.mockReturnValue({
        accounts: planAccounts,
        bankConnectionsEnabled: false,
      });
    });

    test("the plan select appears only for Student Loan", async () => {
      const { getByText, getByLabelText, queryByLabelText, user } = customRender(
        <AddEditAccountsDialogBtn />,
      );
      await user.click(getByText("Add account"));
      expect(queryByLabelText("Repayment plan")).toBeNull();
      await user.selectOptions(getByLabelText("Account type"), "Student Loan");
      expect(getByLabelText("Repayment plan")).toBeDefined();
      await user.selectOptions(getByLabelText("Account type"), "Loan");
      expect(queryByLabelText("Repayment plan")).toBeNull();
    });

    test("blocks submit with a visible error until a plan is chosen, then submits it", async () => {
      const { getByText, getAllByText, getByLabelText, getByRole, user } = customRender(
        <AddEditAccountsDialogBtn />,
      );
      await user.click(getByText("Add account"));
      await user.type(getByLabelText("Name"), "Plan loan");
      await user.selectOptions(getByLabelText("Account type"), "Student Loan");
      expect((getByLabelText("Repayment plan") as HTMLSelectElement).value).toBe("");
      await user.click(getAllByText("Add account").at(-1));
      expect(mocks.mockFetcherSubmit).not.toHaveBeenCalled();
      expect(getByRole("alert").textContent).toBe("Choose a repayment plan");

      await user.selectOptions(getByLabelText("Repayment plan"), "PLAN_2");
      await user.click(getAllByText("Add account").at(-1));
      expect(mocks.mockFetcherSubmit).toHaveBeenCalledTimes(1);
      expect(lastSubmit()).toMatchObject({ type: "Student Loan", studentLoanPlan: "PLAN_2" });
    });

    test("prefills the plan when editing a Student Loan", async () => {
      const { getByText, getAllByText, getByLabelText, user } = customRender(
        <AddEditAccountsDialogBtn isEditAccount accountId="sl1" />,
      );
      await user.click(getByText("Edit"));
      expect((getByLabelText("Repayment plan") as HTMLSelectElement).value).toBe("PLAN_5");
      await user.selectOptions(getByLabelText("Repayment plan"), "PLAN_2");
      await user.click(getAllByText("Save")[0]);
      expect(lastSubmit()).toMatchObject({ studentLoanPlan: "PLAN_2" });
    });

    test("does not send an untouched plan again (an edit sends what changed)", async () => {
      const { getByText, getAllByText, user } = customRender(
        <AddEditAccountsDialogBtn isEditAccount accountId="sl1" />,
      );
      await user.click(getByText("Edit"));
      await user.click(getAllByText("Save")[0]);
      expect(lastSubmit()).not.toHaveProperty("studentLoanPlan");
    });

    test("does not send a plan for other account types", async () => {
      const { getByText, getAllByText, user } = customRender(
        <AddEditAccountsDialogBtn isEditAccount accountId="c1" />,
      );
      await user.click(getByText("Edit"));
      await user.click(getAllByText("Save")[0]);
      expect(lastSubmit()).not.toHaveProperty("studentLoanPlan");
    });
  });

  describe("joint ownership and share percentage (E34 Slice 2)", () => {
    test("shows joint share input and joint-liability notice for a joint mortgage, and hides ownership for pensions and ISAs", async () => {
      const {
        getByText,
        getAllByText,
        getByLabelText,
        getByRole,
        queryByLabelText,
        queryByRole,
        queryByText,
        user,
      } = customRender(<AddEditAccountsDialogBtn partnerMode />);

      await user.click(getByText("Add account"));
      // A mortgage is added on the combined home form, with its switch on.
      await user.selectOptions(getByLabelText("Account type"), "Property");
      await user.click(getByRole("switch", { name: "There is a mortgage on it" }));
      expect(getByLabelText("Ownership")).toBeDefined();
      expect(queryByLabelText("Your share")).toBeNull();
      expect(queryByText(/legally liable/)).toBeNull();

      await user.selectOptions(getByLabelText("Ownership"), "joint");
      expect(getByLabelText("Your share")).toBeDefined();
      expect(
        getByText(
          /Each borrower on a joint mortgage or loan is legally liable for the whole debt./,
        ),
      ).toBeDefined();

      // Switching to Pension hides ownership and submits sole
      await user.selectOptions(getByLabelText("Account type"), "Pension");
      expect(queryByLabelText("Ownership")).toBeNull();
      expect(queryByRole("note")).toBeNull();

      // Switching to Saving with "Cash ISA" in name hides ownership
      await user.selectOptions(getByLabelText("Account type"), "Saving");
      expect(getByLabelText("Ownership")).toBeDefined();
      await user.type(getByLabelText("Name"), "Cash ISA");
      expect(queryByLabelText("Ownership")).toBeNull();

      await user.click(getAllByText("Add account").at(-1));
      expect(lastSubmit()).toMatchObject({ ownership: "sole" });
      expect(lastSubmit()).not.toHaveProperty("sharePercent");
    });

    test("submits joint ownership and custom sharePercent for a joint mortgage", async () => {
      const { getByText, getAllByText, getByLabelText, getByRole, user } = customRender(
        <AddEditAccountsDialogBtn partnerMode />,
      );
      await user.click(getByText("Add account"));
      await user.type(getByLabelText("Name"), "Home");
      await user.selectOptions(getByLabelText("Account type"), "Property");
      await user.click(getByRole("switch", { name: "There is a mortgage on it" }));
      await user.clear(getByLabelText("Mortgage name"));
      await user.type(getByLabelText("Mortgage name"), "Home mortgage");
      await user.selectOptions(getByLabelText("Ownership"), "joint");
      const shareInput = getByLabelText("Your share") as HTMLInputElement;
      await user.clear(shareInput);
      await user.type(shareInput, "60");
      await user.click(getAllByText("Add account").at(-1));
      // No value typed, so the mortgage is added alone, at the joint share.
      expect(lastSubmit().intent).toBe("saveHome");
      expect(JSON.parse(lastSubmit().payload)).toMatchObject({
        kind: "savePair",
        body: {
          mortgage: { fields: { name: "Home mortgage", ownership: "joint", sharePercent: 60 } },
        },
      });
    });
  });
});
