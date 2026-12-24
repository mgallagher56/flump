import { ACCOUNTS } from "@flump/copy/accounts";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  fetchAddEditAccountsDialog,
  fetchedAddEditAccountsDialog,
} from "~/components/dialogs/addEditAccountsDialog/addEditAccountsDialogFile";
import { EditAccount } from "./EditAccount";

vi.mock("~/components/dialogs/addEditAccountsDialog/addEditAccountsDialogFile", { spy: true });

const Page = () => (
  <EditAccount
    account={{ id: "s1", name: "Holiday saver", type: "Savings", balance: 2000 }}
    accountId="s1"
  />
);
const Stub = createRoutesStub([{ path: "/", Component: Page }]);

const pressEdit = () => fireEvent.click(screen.getByRole("button", { name: "Edit" }));
const nameField = () =>
  within(screen.getByRole("dialog", { name: "Edit account" })).getByLabelText<HTMLInputElement>(
    "Name",
  );

describe("EditAccount", () => {
  beforeEach(() => {
    vi.mocked(fetchAddEditAccountsDialog).mockReset();
    vi.mocked(fetchedAddEditAccountsDialog).mockReset();
  });

  it("opens the form on the saved details at every press, not on what was typed and closed", async () => {
    await fetchAddEditAccountsDialog();
    render(<Stub />);
    await screen.findByRole("button", { name: "Edit" });
    pressEdit();
    expect(nameField().value).toBe("Holiday saver");
    fireEvent.change(nameField(), { target: { value: "Something else" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    pressEdit();
    expect(nameField().value).toBe("Holiday saver");
  });

  it("opens when the file arrives, for a press that came before it", async () => {
    const form = await fetchAddEditAccountsDialog();
    const arrivals: Array<() => void> = [];
    vi.mocked(fetchedAddEditAccountsDialog).mockReturnValueOnce(null);
    vi.mocked(fetchAddEditAccountsDialog).mockImplementation(
      async () =>
        await new Promise((resolve) => {
          arrivals.push(() => resolve(form));
        }),
    );
    render(<Stub />);
    await screen.findByRole("button", { name: "Edit" });
    pressEdit();
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(async () => {
      for (const arrive of arrivals) {
        arrive();
      }
    });
    expect(nameField().value).toBe("Holiday saver");
  });

  it("says so when the file cannot be fetched, and opens it on the next press", async () => {
    const form = await fetchAddEditAccountsDialog();
    vi.mocked(fetchedAddEditAccountsDialog).mockReturnValueOnce(null);
    vi.mocked(fetchAddEditAccountsDialog)
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(form);
    render(<Stub />);
    await screen.findByRole("button", { name: "Edit" });
    pressEdit();
    expect((await screen.findByRole("alert")).textContent).toContain(ACCOUNTS.formNotOpened);
    expect(screen.queryByRole("dialog")).toBeNull();
    pressEdit();
    expect(screen.queryByText(ACCOUNTS.formNotOpened)).toBeNull();
    expect(await screen.findByRole("dialog", { name: "Edit account" })).toBeDefined();
  });
});
