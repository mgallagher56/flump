import { INITIAL_CHOICES } from "@flump/finance-engine/imports";
import type { ImportChoices } from "@flump/finance-engine/imports";
import { PREVIEW } from "@flump/finance-engine/imports-fixtures";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vite-plus/test";
import { FlaggedBalances } from "./FlaggedBalances";

const Harness = ({ rows }: { rows: typeof PREVIEW.rows }) => {
  const [choices, setChoices] = useState<ImportChoices>(INITIAL_CHOICES);
  return (
    <FlaggedBalances
      accounts={PREVIEW.accounts}
      choices={choices}
      onChoices={setChoices}
      rows={rows}
    />
  );
};
const overwrites = PREVIEW.rows.map((r) => ({ ...r, needsTick: r.status === "overwrite" }));
const ticks = () =>
  screen.getAllByRole<HTMLInputElement>("checkbox", { name: /^Replace the/ }).map((t) => t.checked);

describe("FlaggedBalances", () => {
  it("starts with nothing replaced, and says which value each would replace", () => {
    render(<Harness rows={overwrites} />);
    expect(ticks()).toEqual([false, false]);
    expect(screen.getByText(/^September 2026, Easy access saver: £4,350/)).toBeDefined();
    expect(
      screen.getByRole("checkbox", { name: /Replace the value you entered \(£4,300/ }),
    ).toBeDefined();
  });

  it("ticks one, then all, then none", async () => {
    const user = userEvent.setup();
    render(<Harness rows={overwrites} />);
    const all = screen.getByRole<HTMLInputElement>("checkbox", { name: "Replace all of these" });
    await user.click(screen.getByTestId("import-tick-saver:2026-09"));
    expect(all.indeterminate).toBe(true);
    await user.click(all);
    expect(ticks()).toEqual([true, true]);
    await user.click(all);
    expect(ticks()).toEqual([false, false]);
  });

  it("shows nothing when no saved balance would be replaced", () => {
    render(<Harness rows={PREVIEW.rows.map((r) => ({ ...r, needsTick: false }))} />);
    expect(screen.queryByTestId("import-flagged")).toBeNull();
  });
});
