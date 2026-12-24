import { initialAccountMap, INITIAL_CHOICES } from "@flump/finance-engine/imports";
import type { ImportChoices } from "@flump/finance-engine/imports";
import { EXISTING_ACCOUNTS, PREVIEW } from "@flump/finance-engine/imports-fixtures";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { AccountsReviewTable } from "./AccountsReviewTable";
import type { AccountsReviewTableProps } from "./AccountsReviewTable";

const Harness = ({ onMatch }: Pick<AccountsReviewTableProps, "onMatch">) => {
  const [choices, setChoices] = useState<ImportChoices>(INITIAL_CHOICES);
  return (
    <AccountsReviewTable
      choices={choices}
      existing={EXISTING_ACCOUNTS}
      map={initialAccountMap(PREVIEW.accounts)}
      onChoices={setChoices}
      onMatch={onMatch}
      preview={PREVIEW}
    />
  );
};

const renderTable = () => {
  const onMatch = vi.fn();
  render(<Harness onMatch={onMatch} />);
  return { onMatch };
};

describe("AccountsReviewTable", () => {
  it("shows one row an account, with its months one press away", async () => {
    const user = userEvent.setup();
    renderTable();
    expect(screen.getByText("1 new account will be created.", { exact: false })).toBeDefined();
    const isa = within(screen.getByTestId("import-account-isa"));
    expect(isa.getByText("August 2026 to October 2026")).toBeDefined();
    expect(screen.queryByTestId("import-month-isa:2026-08")).toBeNull();
    const show = screen.getByRole("button", { name: "Show all 3 in Stocks ISA" });
    expect(show.getAttribute("aria-expanded")).toBe("false");
    await user.click(show);
    expect(show.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByTestId("import-month-isa:2026-08")).toBeDefined();
  });

  it("leaves out one month, then the account, and brings both back", async () => {
    const user = userEvent.setup();
    renderTable();
    await user.click(screen.getByRole("button", { name: "Show all 3 in Stocks ISA" }));
    const account = screen.getByRole<HTMLInputElement>("checkbox", { name: "Stocks ISA" });
    await user.click(screen.getByTestId("import-row-isa:2026-08"));
    expect(
      within(screen.getByTestId("import-month-isa:2026-08")).getByText("Skipped"),
    ).toBeDefined();
    expect(account.indeterminate).toBe(true);
    await user.click(account);
    expect(account.checked).toBe(true);
    await user.click(account);
    expect(within(screen.getByTestId("import-account-isa")).getByText("Skipped")).toBeDefined();
    expect(screen.queryByTestId("import-edit-isa")).toBeNull();
  });

  it("never offers a tick for a month that changes nothing", async () => {
    const user = userEvent.setup();
    renderTable();
    await user.click(screen.getByTestId("import-show-saver"));
    expect(screen.getByTestId("import-row-saver:2026-08").hasAttribute("disabled")).toBe(true);
  });

  it("renames a new account and matches it to one already in Flump", async () => {
    const user = userEvent.setup();
    const { onMatch } = renderTable();
    await user.click(screen.getByTestId("import-edit-isa"));
    const name = screen.getByLabelText("Account name");
    await user.clear(name);
    await user.type(name, "House fund");
    expect(screen.getByRole("checkbox", { name: "House fund" })).toBeDefined();
    const match = screen.getByLabelText("House fund goes to");
    // The saver is taken by the import's other account, so it is not offered twice.
    expect(within(match).queryByRole("option", { name: "Easy access saver (Saving)" })).toBeNull();
    await user.selectOptions(match, "Current account (Current)");
    expect(onMatch).toHaveBeenCalledWith("isa", EXISTING_ACCOUNTS[0]?.id);
  });
});
