import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { PlanLineChoices } from "./PlanLineChoices";

const RENT = { ref: { entryId: "rent" }, name: "Rent" };
const ENERGY = { ref: { entryId: "energy" }, name: "Energy" };

describe("PlanLineChoices", () => {
  it("adds and drops one line, keeping the others", async () => {
    const onPick = vi.fn();
    render(
      <PlanLineChoices
        legend="Which lines stop?"
        offered={[RENT, ENERGY]}
        picked={[ENERGY]}
        onPick={onPick}
      />,
    );
    expect(screen.getByRole("group", { name: "Which lines stop?" })).toBeDefined();
    await userEvent.click(screen.getByRole("checkbox", { name: "Rent" }));
    expect(onPick).toHaveBeenLastCalledWith([RENT, ENERGY]);
    await userEvent.click(screen.getByRole("checkbox", { name: "Energy" }));
    expect(onPick).toHaveBeenLastCalledWith([]);
  });
});
