import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vite-plus/test";
import { NetWorthChoices } from "./NetWorthChoices";
import type { NetWorthChoicesProps } from "./NetWorthChoices";

const setup = (props: Partial<NetWorthChoicesProps> = {}) => {
  const onSave = props.onSave ?? vi.fn().mockResolvedValue(undefined);
  render(
    <NetWorthChoices
      countProperty
      countStudentLoan={false}
      countPension={false}
      onSave={onSave}
      {...props}
    />,
  );
  return { onSave };
};

const propertySwitch = () =>
  screen.getByRole("switch", {
    name: "Count property you own, less the mortgage on it",
  });
const studentLoanSwitch = () =>
  screen.getByRole("switch", { name: "Count your student loan as a debt" });
const pensionSwitch = () =>
  screen.getByRole("switch", { name: "Count your pensions in what you own" });

describe("<NetWorthChoices />", () => {
  test("bare frame: the helper and switches alone, no section or heading, saving the same way", async () => {
    const { onSave } = setup({ frame: "bare" });
    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
    const helper = screen.getByText(/Other debts, including loans secured on your home/);
    expect(helper.id).toBe("net-worth-choices-helper");
    expect(propertySwitch().getAttribute("aria-describedby")).toBe("net-worth-choices-helper");
    fireEvent.click(pensionSwitch());
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ netWorthCountsPension: true }));
  });

  test("a section anchored at #net-worth with its title, helper and the saved choices", () => {
    setup();
    const section = screen.getByRole("region", { name: "What counts in your net worth" });
    expect(section.id).toBe("net-worth");
    expect(section.textContent).toContain(
      "Other debts, including loans secured on your home, always count.",
    );
    expect((propertySwitch() as HTMLInputElement).checked).toBe(true);
    expect((studentLoanSwitch() as HTMLInputElement).checked).toBe(false);
    expect(pensionSwitch()).toHaveProperty("checked", false);
  });

  test("offers only the property switch with no student loan or pension account", () => {
    setup({ showStudentLoan: false, showPension: false });
    expect(propertySwitch()).toBeDefined();
    expect(screen.queryByRole("switch", { name: "Count your student loan as a debt" })).toBeNull();
  });

  test("offers only the student loan switch with no property, mortgage or pension account", () => {
    setup({ showProperty: false, showPension: false });
    expect(studentLoanSwitch()).toBeDefined();
    expect(screen.getAllByRole("switch")).toHaveLength(1);
  });

  test("offers only the pension switch with only a pension account", () => {
    setup({ showProperty: false, showStudentLoan: false });
    expect(pensionSwitch()).toBeDefined();
    expect(screen.getAllByRole("switch")).toHaveLength(1);
  });

  test("hides the whole group when none applies, and saves nothing", () => {
    const { onSave } = setup({ showProperty: false, showStudentLoan: false, showPension: false });
    expect(screen.queryByRole("region", { name: "What counts in your net worth" })).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(onSave).not.toHaveBeenCalled();
  });

  test("a hidden switch keeps its saved choice: showing it again reads the saved value", () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { rerender } = render(
      <NetWorthChoices
        countProperty={false}
        countStudentLoan
        countPension
        onSave={onSave}
        showProperty={false}
        showPension={false}
      />,
    );
    expect(onSave).not.toHaveBeenCalled();
    rerender(
      <NetWorthChoices countProperty={false} countStudentLoan countPension onSave={onSave} />,
    );
    expect(pensionSwitch()).toHaveProperty("checked", true);
    expect((propertySwitch() as HTMLInputElement).checked).toBe(false);
    expect((studentLoanSwitch() as HTMLInputElement).checked).toBe(true);
    expect(onSave).not.toHaveBeenCalled();
  });

  test("switching the student loan on saves that one field", async () => {
    const { onSave } = setup();
    fireEvent.click(studentLoanSwitch());
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ netWorthCountsStudentLoan: true }));
    expect((studentLoanSwitch() as HTMLInputElement).checked).toBe(true);
  });

  test("switching pensions on saves that one field", async () => {
    const { onSave } = setup();
    fireEvent.click(pensionSwitch());
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ netWorthCountsPension: true }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(pensionSwitch()).toHaveProperty("checked", true);
  });

  test("a failed pension save puts the switch back off", async () => {
    setup({ onSave: vi.fn().mockRejectedValue(new Error("nope")) });
    fireEvent.click(pensionSwitch());
    await screen.findByRole("alert");
    expect(pensionSwitch()).toHaveProperty("checked", false);
  });

  test("switching property off saves that one field", async () => {
    const { onSave } = setup();
    fireEvent.click(propertySwitch());
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ netWorthCountsProperty: false }));
  });

  test("every switch is described by the helper", () => {
    setup();
    expect(propertySwitch().getAttribute("aria-describedby")).toBe("net-worth-choices-helper");
    expect(studentLoanSwitch().getAttribute("aria-describedby")).toBe("net-worth-choices-helper");
    expect(pensionSwitch().getAttribute("aria-describedby")).toBe("net-worth-choices-helper");
  });

  test("while saving, the switches stay enabled and focused, and further changes are ignored", async () => {
    let finish: () => void = () => {};
    const onSave = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    setup({ onSave });
    propertySwitch().focus();
    fireEvent.click(propertySwitch());
    await waitFor(() => expect(propertySwitch().getAttribute("aria-disabled")).toBe("true"));
    expect((propertySwitch() as HTMLInputElement).disabled).toBe(false);
    expect(document.activeElement).toBe(propertySwitch());
    fireEvent.click(studentLoanSwitch());
    expect(onSave).toHaveBeenCalledTimes(1);
    expect((studentLoanSwitch() as HTMLInputElement).checked).toBe(false);
    finish();
    await waitFor(() => expect(propertySwitch().getAttribute("aria-disabled")).toBeNull());
    expect((propertySwitch() as HTMLInputElement).checked).toBe(false);
  });

  test("the keyboard toggles a switch with Space", async () => {
    const user = userEvent.setup();
    const { onSave } = setup();
    await user.tab();
    expect(document.activeElement).toBe(propertySwitch());
    await user.keyboard(" ");
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ netWorthCountsProperty: false }));
    expect(document.activeElement).toBe(propertySwitch());
  });

  test("a failed save puts the switch back and says nothing changed", async () => {
    setup({ onSave: vi.fn().mockRejectedValue(new Error("nope")) });
    fireEvent.click(propertySwitch());
    expect((await screen.findByRole("alert")).textContent).toBe(
      "We could not save that change. Nothing has changed. Try again.",
    );
    expect((propertySwitch() as HTMLInputElement).checked).toBe(true);
  });
});
