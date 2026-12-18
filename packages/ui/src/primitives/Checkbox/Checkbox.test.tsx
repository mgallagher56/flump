import { sizes } from "@flump/tokens";
import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { Checkbox } from "./Checkbox";
import { checkboxRecipe } from "./Checkbox.styles";

describe("Checkbox", () => {
  it("is a real checkbox named by its label", () => {
    render(<Checkbox label="Include overpayments" />);
    const box = screen.getByRole<HTMLInputElement>("checkbox", { name: "Include overpayments" });
    expect(box.tagName).toBe("INPUT");
    expect(box.type).toBe("checkbox");
  });

  it("toggles and calls onChange", () => {
    const onChange = vi.fn();
    render(<Checkbox label="Remember me" onChange={onChange} />);
    const box = screen.getByRole<HTMLInputElement>("checkbox");
    fireEvent.click(box);
    expect(box.checked).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("links the hint with aria-describedby", () => {
    render(<Checkbox hint="Counts towards your debt-free date" label="Overpay" />);
    expect(
      screen.getByRole("checkbox", { description: "Counts towards your debt-free date" }),
    ).toBeTruthy();
  });

  it("sets the indeterminate DOM property", () => {
    const { rerender } = render(<Checkbox indeterminate label="All accounts" />);
    expect(screen.getByRole<HTMLInputElement>("checkbox").indeterminate).toBe(true);
    rerender(<Checkbox indeterminate={false} label="All accounts" />);
    expect(screen.getByRole<HTMLInputElement>("checkbox").indeterminate).toBe(false);
  });

  it("supports invalid and disabled", () => {
    render(<Checkbox disabled invalid label="Agree" />);
    const box = screen.getByRole<HTMLInputElement>("checkbox");
    expect(box.disabled).toBe(true);
    expect(box.getAttribute("aria-invalid")).toBe("true");
  });

  it("forwards ref", () => {
    let node: HTMLInputElement | null = null;
    render(
      <Checkbox
        label="Ref"
        ref={(n) => {
          node = n;
        }}
      />,
    );
    expect(node).toBeInstanceOf(HTMLInputElement);
  });
});

const hintOf = (name: string) => {
  const ref = screen.getByRole("checkbox", { name }).getAttribute("aria-describedby");
  return document.getElementById(ref ?? "")?.textContent;
};

describe("Checkbox defaults and ids", () => {
  it("is neither indeterminate nor invalid by default, and has no description", () => {
    render(<Checkbox label="Agree" />);
    const box = screen.getByRole<HTMLInputElement>("checkbox");
    expect(box.indeterminate).toBe(false);
    expect(box.hasAttribute("aria-invalid")).toBe(false);
    expect(box.hasAttribute("aria-describedby")).toBe(false);
  });

  it("gives each checkbox without an id its own hint", () => {
    render(
      <>
        <Checkbox hint="First hint" label="One" />
        <Checkbox hint="Second hint" label="Two" />
      </>,
    );
    expect(hintOf("One")).toBe("First hint");
    expect(hintOf("Two")).toBe("Second hint");
  });

  it("sets an object ref to the input", () => {
    const ref = createRef<HTMLInputElement>();
    render(<Checkbox label="Ref" ref={ref} />);
    expect(ref.current).toBe(screen.getByRole("checkbox"));
  });
});

describe("Checkbox hint alignment", () => {
  const slots = checkboxRecipe.raw();

  it("starts the label text one touch column in: the box and its side margins make 44px", () => {
    // Box 22px with 11px either side: 11 + 22 + 11 = 44px, the sizes.touch value.
    expect(slots.box.width).toBe("22px");
    expect(slots.box.mx).toBe("11px");
    expect(sizes.touch.value).toBe("44px");
  });

  it("indents the hint by the touch size token, so it sits under the label, not the box", () => {
    // `touch` is only on the sizes scale. A bare "touch" on padding resolved to no value (0px in
    // the browser), which put the hint under the box at the row's left edge.
    expect(slots.hint.pl).toBe("{sizes.touch}");
  });
});
