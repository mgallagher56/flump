import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { ENDS } from "../../fixtures";
import { ViewAccessForm } from "./ViewAccessForm";
import type { ViewAccessFormProps } from "./ViewAccessForm";

const show = (more: Partial<ViewAccessFormProps> = {}) => {
  const props: ViewAccessFormProps = {
    choices: { kind: null, parts: [], taxYears: [], months: 3 },
    email: { value: "", onChange: vi.fn() },
    ends: ENDS,
    errors: {},
    keepsEnd: null,
    onChange: vi.fn(),
    taxYears: ["2026/27"],
    ...more,
  };
  render(<ViewAccessForm {...props} />);
  return props;
};

const described = (name: string) =>
  (screen.getByRole("checkbox", { name }).getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent)
    .join(" ");

describe("<ViewAccessForm />", () => {
  it("starts with nothing ticked and three months chosen", () => {
    show();
    for (const tick of screen.getAllByRole<HTMLInputElement>("checkbox")) {
      expect(tick.checked).toBe(false);
    }
    const end = screen.getByRole<HTMLInputElement>("radio", { name: /In 3 months/ });
    expect(end.checked).toBe(true);
    expect(screen.getByText("The last day is 25 March 2027")).toBeTruthy();
  });

  it("says beside the budget tick that it shows pay, a mortgage payment and account payments", () => {
    show();
    const budget = screen.getByRole("checkbox", { name: "Your budget" });
    const hint = document.querySelector(`#${budget.getAttribute("aria-describedby")}`);
    expect(hint?.textContent).toContain("your take-home pay, a mortgage payment");
  });

  it("describes each tax year, and only those, by what an estimated bill needs", () => {
    show({ taxYears: ["2026/27", "2025/26"], errors: { ticks: "Tick at least one." } });
    for (const year of ["2026/27", "2025/26"]) {
      const words = described(`Tax records for ${year}`);
      expect(words).toContain("They see an estimated tax bill only if you tick your pay too.");
      expect(words).toContain("Tick at least one.");
    }
    expect(described("Your budget")).not.toContain("estimated tax bill");
    expect(screen.getByRole("group", { name: "Tax records" }).textContent).toContain(
      "you must also tick what you own and what you owe",
    );
  });

  it("says nothing about tax records when there are none", () => {
    show({ taxYears: [] });
    expect(screen.queryByRole("group", { name: "Tax records" })).toBeNull();
  });

  it("ticks and unticks a part and a tax year", () => {
    const { onChange } = show({
      choices: { kind: null, parts: ["pay"], taxYears: [], months: 3 },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "What you own and what you owe" }));
    expect(onChange).toHaveBeenLastCalledWith({ parts: ["pay", "accounts"] });
    fireEvent.click(screen.getByRole("checkbox", { name: "Your pay and pension payments" }));
    expect(onChange).toHaveBeenLastCalledWith({ parts: [] });
    fireEvent.click(screen.getByRole("checkbox", { name: "Tax records for 2026/27" }));
    expect(onChange).toHaveBeenLastCalledWith({ taxYears: ["2026/27"] });
  });

  it("asks who it is for, and the address, for a new access only", () => {
    const { onChange, email } = show();
    fireEvent.click(screen.getByRole("radio", { name: "An accountant" }));
    expect(onChange).toHaveBeenLastCalledWith({ kind: "accountant" });
    fireEvent.change(screen.getByRole("textbox", { name: "Their email address" }), {
      target: { value: "sam@example.com" },
    });
    expect(email?.onChange).toHaveBeenCalledWith("sam@example.com");
  });

  it("can keep the day an access ends", () => {
    const { onChange } = show({
      email: undefined,
      keepsEnd: "2027-02-01",
      choices: { kind: null, parts: ["pay"], taxYears: [], months: null },
    });
    expect(screen.queryByRole("textbox")).toBeNull();
    const keep = screen.getByRole<HTMLInputElement>("radio", { name: /Keep the same day/ });
    expect(keep.checked).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: /In 12 months/ }));
    expect(onChange).toHaveBeenLastCalledWith({ months: 12 });
  });

  it("ties each problem to its field", () => {
    show({ errors: { kind: "Choose.", email: "Enter.", ticks: "Tick at least one." } });
    const email = screen.getByRole("textbox", { name: "Their email address" });
    expect(email.getAttribute("aria-invalid")).toBe("true");
    const tick = screen.getByRole("checkbox", { name: "Your budget" });
    expect(tick.getAttribute("aria-describedby")).toContain("ticks-error");
    expect(screen.getByText("Choose.")).toBeTruthy();
  });
});
