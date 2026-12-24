import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { WaysOfWorking } from "./WaysOfWorking";

const namesIn = (list: string) =>
  within(screen.getByRole("list", { name: list }))
    .getAllByRole("heading", { level: 4 })
    .map((heading) => heading.textContent);

describe("WaysOfWorking", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("gives each way of working a column of three", () => {
    render(<WaysOfWorking />);
    expect(namesIn("If you are employed")).toEqual([
      "Take-home pay",
      "Pay rises",
      "Monthly check-in",
    ]);
    expect(namesIn("If you work for yourself")).toEqual(["Work timer", "Receipts", "Invoices"]);
  });

  it("labels the take-home figures as unverified estimates, once", () => {
    render(<WaysOfWorking />);
    const employed = screen.getByRole("list", { name: "If you are employed" });
    expect(within(employed).getAllByText("estimated a month")).toHaveLength(2);
    const label = screen.getByTestId("unverified-label");
    expect(label.parentElement).toBe(employed.parentElement);
  });

  it("names reminders once their own switch is on", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["workLog", "dateReminders"]);
    render(<WaysOfWorking />);
    expect(namesIn("If you are employed")).toEqual(["Take-home pay", "Pay rises", "Reminders"]);
  });
});
