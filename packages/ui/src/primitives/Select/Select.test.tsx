import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { controlProps, FormField } from "../FormField/FormField";
import { Select } from "./Select";
import { selectRecipe } from "./Select.styles";

const options = [
  { value: "monthly", label: "Monthly" },
  { value: "weekly", label: "Weekly" },
  { value: "yearly", label: "Yearly", disabled: true },
];

describe("Select", () => {
  it("renders a native combobox with options and a placeholder", () => {
    render(<Select aria-label="Frequency" options={options} placeholder="Choose one" />);
    const select = screen.getByRole("combobox", { name: "Frequency" });
    expect(select.tagName).toBe("SELECT");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Choose one",
      "Monthly",
      "Weekly",
      "Yearly",
    ]);
    expect((screen.getByRole("option", { name: "Yearly" }) as HTMLOptionElement).disabled).toBe(
      true,
    );
  });

  it("calls onChange with the chosen value", () => {
    const onChange = vi.fn();
    render(<Select aria-label="Frequency" onChange={onChange} options={options} />);
    fireEvent.change(screen.getByLabelText("Frequency"), { target: { value: "weekly" } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect((screen.getByLabelText("Frequency") as HTMLSelectElement).value).toBe("weekly");
  });

  it("marks invalid and supports disabled", () => {
    render(<Select aria-label="Frequency" disabled invalid options={options} />);
    const select = screen.getByLabelText("Frequency") as HTMLSelectElement;
    expect(select.getAttribute("aria-invalid")).toBe("true");
    expect(select.disabled).toBe(true);
  });

  it("is labelled and error-associated inside FormField", () => {
    render(
      <FormField
        error="Choose how often you are paid"
        hint="Used for your budget"
        label="Pay cycle"
      >
        {(field) => <Select {...controlProps(field)} options={options} placeholder="Choose one" />}
      </FormField>,
    );
    const select = screen.getByRole("combobox", { name: "Pay cycle" });
    expect(select.getAttribute("aria-invalid")).toBe("true");
    expect(select.getAttribute("aria-describedby")?.split(" ")).toHaveLength(2);
  });

  it("accepts option children", () => {
    render(
      <Select aria-label="Account">
        <option value="a">Joint</option>
      </Select>,
    );
    expect(screen.getByRole("option", { name: "Joint" })).toBeTruthy();
  });

  it("does not set tabular figures on word options, so hyphens stay narrow (R2-8)", () => {
    render(
      <Select
        aria-label="Employment"
        options={[{ value: "self", label: "Self-employed" }]}
        value="self"
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByRole("combobox").className).not.toContain("tabular-nums");
  });
});

describe("Select default", () => {
  it("is not marked invalid by default", () => {
    render(<Select aria-label="Region" options={[{ value: "uk", label: "UK" }]} />);
    expect(screen.getByRole("combobox").hasAttribute("aria-invalid")).toBe(false);
  });
});

describe("Select inset (app redesign 2.8)", () => {
  it("presses the field in like a text input", () => {
    const select = (selectRecipe.raw({}) as { select: Record<string, unknown> }).select;
    expect(select.boxShadow).toBe("inputInset");
  });
});
