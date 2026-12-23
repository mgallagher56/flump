import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { YearPartsSheet } from "./YearPartsSheet";

const renderSheet = (error: string | null = null) => {
  const onChange = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <YearPartsSheet
      onOpenChange={onOpenChange}
      open
      parts={{ shown: ["own", "years"], onChange, error }}
    />,
  );
  return { onChange, onOpenChange };
};

const ticked = () =>
  screen
    .getAllByRole<HTMLInputElement>("checkbox")
    .filter((box) => box.checked)
    .map((box) => box.id);

describe("YearPartsSheet", () => {
  it("ticks the parts that show, each described by what it is", () => {
    renderSheet();
    expect(ticked()).toEqual(["year-part-own", "year-part-years"]);
    const box = screen.getByRole("checkbox", { name: "Each account" });
    const hint = document.getElementById(box.getAttribute("aria-describedby") ?? "");
    expect(hint?.textContent).toBe("At the start and end of the year");
  });

  it("passes on a part hidden or shown", async () => {
    const { onChange } = renderSheet();
    await userEvent.click(screen.getByRole("checkbox", { name: "Your years side by side" }));
    expect(onChange).toHaveBeenLastCalledWith("years", false);
    await userEvent.click(screen.getByRole("checkbox", { name: "Net worth by month" }));
    expect(onChange).toHaveBeenLastCalledWith("netWorth", true);
  });

  it("says when a choice was not saved, and closes on Done", async () => {
    const { onOpenChange } = renderSheet("Not saved.");
    expect(screen.getByText("Not saved.")).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
