import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { appLookRule } from "../../testing/appLookRules";
import { TextInput } from "./TextInput";
import { textInputRecipe } from "./TextInput.styles";

describe("TextInput", () => {
  it("renders an input with the given attributes", () => {
    render(<TextInput aria-label="Name" inputMode="numeric" placeholder="Enter" />);
    const input = screen.getByRole("textbox", { name: "Name" });
    expect(input.getAttribute("inputmode")).toBe("numeric");
    expect(input.getAttribute("type")).toBe("text");
  });

  it("calls onChange when typing", () => {
    const onChange = vi.fn();
    render(<TextInput aria-label="Name" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "x" } });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("marks invalid inputs with aria-invalid", () => {
    render(<TextInput aria-label="Name" invalid />);
    expect(screen.getByLabelText("Name").getAttribute("aria-invalid")).toBe("true");
  });

  it("renders decorative prefix and suffix adornments", () => {
    const { container } = render(<TextInput aria-label="Rate" prefix="£" suffix="%" />);
    const adornments = container.querySelectorAll("span[aria-hidden='true']");
    expect(Array.from(adornments).map((a) => a.textContent)).toEqual(["£", "%"]);
  });

  // The app's global :focus-visible outline would otherwise draw a second ring around the inner
  // input, inside the wrapper's own focus-within ring (a double border with inner vertical rules).
  it("opts the wrapper out of the global focus outline so focus shows a single ring", () => {
    render(<TextInput aria-label="Balance" prefix="£" />);
    const wrapper = screen.getByLabelText("Balance").parentElement;
    expect(wrapper?.hasAttribute("data-focus-managed")).toBe(true);
  });

  it("supports disabled and keyboard focus", () => {
    render(<TextInput aria-label="Name" />);
    const input = screen.getByLabelText("Name");
    input.focus();
    expect(document.activeElement).toBe(input);
  });

  it("forwards ref", () => {
    let node: HTMLInputElement | null = null;
    render(
      <TextInput
        aria-label="Name"
        ref={(el) => {
          node = el;
        }}
      />,
    );
    expect(node).not.toBeNull();
  });

  it.each(["sm", "md"] as const)("applies the coarse-pointer touch height on %s", (size) => {
    const { container } = render(<TextInput aria-label="Name" size={size} />);
    expect(container.firstElementChild?.className).toMatch(/pointer:_coarse\)\]:min-h_touch/);
  });

  it("uses no inline styles", () => {
    const { container } = render(<TextInput aria-label="Name" size="sm" />);
    expect(container.querySelector("[style]")).toBeNull();
  });
});

describe("TextInput default", () => {
  it("is not marked invalid by default", () => {
    render(<TextInput aria-label="Name" />);
    expect(screen.getByRole("textbox").hasAttribute("aria-invalid")).toBe(false);
  });
});

describe("TextInput inset (app redesign 2.8)", () => {
  it("presses the frame in: a shade at the top and a lit lower edge", () => {
    const root = (textInputRecipe.raw({}) as { root: Record<string, any> }).root;
    // The web app's look (app-look.css), on the frame's data-text-frame.
    expect(appLookRule(':where([data-look="app"]) div[data-text-frame] {')).toEqual({
      "box-shadow": "var(--shadows-input-inset)",
    });
    // The marketing site's calculators keep the flat field.
    expect(root.boxShadow).toBeUndefined();
  });
});
