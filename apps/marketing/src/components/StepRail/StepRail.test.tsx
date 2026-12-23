import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { StepRail } from "./StepRail";

describe("StepRail", () => {
  it("lists the steps in order, numbered from one", () => {
    render(<StepRail steps={["Open Flump.", "Copy the summary."]} />);
    expect(screen.getByRole("list").tagName).toBe("OL");
    const steps = screen.getAllByRole("listitem");
    expect(steps.map((li) => li.textContent)).toEqual(["1Open Flump.", "2Copy the summary."]);
  });
});
