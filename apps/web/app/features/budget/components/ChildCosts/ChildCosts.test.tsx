import type { CommonEntryKey } from "@flump/finance-engine/budget";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { ChildCosts } from "./ChildCosts";
import type { ChildCostsProps } from "./ChildCosts";

/** Holds the entries as the page does: a saved entry arrives in the list. */
const Page = ({
  save,
  initial = [],
}: {
  save: ChildCostsProps["onAdd"];
  initial?: Array<CommonEntryKey>;
}) => {
  const [entries, setEntries] = useState(initial);
  return (
    <ChildCosts
      entries={entries}
      onAdd={async (entry) => {
        await save(entry);
        setEntries((prev) => [...prev, entry]);
      }}
    />
  );
};

const open = () => fireEvent.click(screen.getByRole("button", { name: "Costs for children" }));
const offered = () =>
  screen.getAllByRole("listitem").map((item) => item.textContent?.replace(/^Add /, ""));

describe("ChildCosts", () => {
  it("is closed until opened, then offers each cost with its own button", () => {
    render(<ChildCosts entries={[]} onAdd={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Add school meals" })).toBeNull();
    open();
    expect(offered()).toEqual([
      "childcare or nursery",
      "after-school club",
      "school meals",
      "school uniform",
      "children's activities",
      "pocket money",
      "child maintenance",
    ]);
  });

  it("adds only the cost chosen, says so, and moves focus there", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    render(<Page save={save} />);
    open();
    fireEvent.click(screen.getByRole("button", { name: "Add school uniform" }));
    const said = await screen.findByText("School uniform added under Children.");
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "School uniform",
        category: "children",
        amount: 0,
        frequency: "annual",
        isEssential: false,
      }),
    );
    expect(screen.queryByRole("button", { name: "Add school uniform" })).toBeNull();
    expect(screen.getByRole("button", { name: "Add school meals" })).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(said));
  });

  it("takes one press at a time", async () => {
    let finish: (() => void) | undefined;
    const save = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    render(<Page save={save} />);
    open();
    const button = screen.getByRole("button", { name: "Add pocket money" });
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(screen.getByRole("button", { name: "Add school meals" }));
    expect(save).toHaveBeenCalledTimes(1);
    await act(async () => finish?.());
    fireEvent.click(screen.getByRole("button", { name: "Add school meals" }));
    expect(save).toHaveBeenCalledTimes(2);
    await act(async () => finish?.());
  });

  it("keeps offering a cost that did not save, and never says it was added", async () => {
    const save = vi.fn().mockRejectedValue(new Error("offline"));
    render(<Page save={save} />);
    open();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add pocket money" }));
    });
    expect(screen.getByRole("button", { name: "Add pocket money" })).toBeDefined();
    expect(screen.queryByText(/added under Children/)).toBeNull();
  });

  it("says when the budget has them all", async () => {
    const all = [
      "Nursery",
      "After-school club",
      "School meals",
      "School uniform",
      "Children's activities",
      "Child maintenance",
    ].map((name) => ({ name, category: "children" }));
    render(<Page initial={all} save={vi.fn().mockResolvedValue(undefined)} />);
    open();
    expect(screen.queryByText("Your budget already has all of these.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add pocket money" }));
    expect(await screen.findByText("Your budget already has all of these.")).toBeDefined();
    expect(screen.queryByRole("listitem")).toBeNull();
  });
});
