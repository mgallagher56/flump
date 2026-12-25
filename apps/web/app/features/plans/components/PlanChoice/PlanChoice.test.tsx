import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChangeForms";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { PlanChoice } from "./PlanChoice";

const OPTIONS = [
  { value: "rent", label: "Rent" },
  { value: "buy", label: "Buy" },
] as const;

describe("PlanChoice", () => {
  it("picks nothing for the person, says when it is missed and passes on their answer", async () => {
    const onPick = vi.fn();
    render(
      <PlanChoice
        field="homeWay"
        legend="Rent or buy?"
        options={OPTIONS}
        value={null}
        wrong={["homeWay"]}
        onPick={onPick}
      />,
    );
    expect(screen.queryByRole("radio", { checked: true })).toBeNull();
    expect(screen.getByText(PLAN_FORM_PROBLEM.homeWay)).toBeDefined();
    await userEvent.click(screen.getByRole("radio", { name: "Buy" }));
    expect(onPick).toHaveBeenCalledExactlyOnceWith("buy");
  });
});
