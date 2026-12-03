import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { TextInput } from "../TextInput/TextInput";
import { controlProps, FormField } from "./FormField";

const renderField = (props: Partial<Parameters<typeof FormField>[0]> = {}) =>
  render(
    <FormField label="Monthly overpayment" {...props}>
      {(field) => <TextInput {...controlProps(field)} />}
    </FormField>,
  );

describe("FormField", () => {
  it("associates the label with the control", () => {
    renderField();
    const input = screen.getByLabelText("Monthly overpayment");
    expect(input.tagName).toBe("INPUT");
  });

  it("has no description, invalid state or alert by default", () => {
    renderField();
    const input = screen.getByLabelText("Monthly overpayment");
    expect(input.getAttribute("aria-describedby")).toBeNull();
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("renders a label addon beside the label without changing the control's name", () => {
    renderField({ labelAddon: <button type="button">About overpayments</button> });
    expect(screen.getByLabelText("Monthly overpayment").tagName).toBe("INPUT");
    const addon = screen.getByRole("button", { name: "About overpayments" });
    expect(addon.closest("[data-field-label-row]")).not.toBeNull();
    expect(addon.closest("label")).toBeNull();
  });

  it("describes the control with the hint", () => {
    renderField({ hint: "Whole pounds, per month" });
    const input = screen.getByLabelText("Monthly overpayment");
    const hint = screen.getByText("Whole pounds, per month");
    expect(input.getAttribute("aria-describedby")).toBe(hint.id);
  });

  it("announces the error with role alert and marks the control invalid", () => {
    renderField({ error: "Enter an amount of £0 or more" });
    const input = screen.getByLabelText("Monthly overpayment");
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Enter an amount of £0 or more");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe(alert.id);
  });

  it("references both hint and error in aria-describedby", () => {
    renderField({ hint: "Per month", error: "Too high" });
    const input = screen.getByLabelText("Monthly overpayment");
    const ids = (input.getAttribute("aria-describedby") ?? "").split(" ");
    expect(ids).toHaveLength(2);
    expect(document.getElementById(ids[0] ?? "")?.textContent).toBe("Per month");
    expect(document.getElementById(ids[1] ?? "")?.textContent).toContain("Too high");
  });

  it("marks only optional fields and keeps native required without visible marker (Rule B11)", () => {
    const { container, rerender } = renderField({ optional: true });
    expect(container.querySelector("[aria-hidden='true']")?.textContent).toBe("(optional)");
    const input = screen.getByRole("textbox", { name: "Monthly overpayment" });
    expect(input.hasAttribute("required")).toBe(false);

    rerender(
      <FormField label="Monthly overpayment" required>
        {(field) => <TextInput {...controlProps(field)} />}
      </FormField>,
    );
    expect(container.querySelector("[aria-hidden='true']")).toBeNull();
    const requiredInput = screen.getByRole("textbox", { name: "Monthly overpayment" });
    expect(requiredInput.hasAttribute("required")).toBe(true);
  });

  it("honours an explicit id and generates unique ids otherwise", () => {
    const { container } = renderField({ id: "overpayment" });
    expect(container.querySelector("input#overpayment")).not.toBeNull();
    const second = render(
      <>
        <FormField label="A">{(f) => <TextInput {...controlProps(f)} />}</FormField>
        <FormField label="B">{(f) => <TextInput {...controlProps(f)} />}</FormField>
      </>,
    );
    const ids = Array.from(second.container.querySelectorAll("input")).map((i) => i.id);
    expect(new Set(ids).size).toBe(2);
  });

  it("pairs id and data-testid on the root and strips colons from generated ids", () => {
    const { container } = renderField();
    const root = container.firstElementChild;
    expect(root?.id).toMatch(/-field$/);
    expect(root?.getAttribute("data-testid")).toBe(root?.id);
    expect(screen.getByLabelText("Monthly overpayment").id).not.toContain(":");
  });

  it("keeps the control focusable by label click order (keyboard reachable)", () => {
    renderField();
    const input = screen.getByLabelText("Monthly overpayment");
    input.focus();
    expect(document.activeElement).toBe(input);
  });
});
