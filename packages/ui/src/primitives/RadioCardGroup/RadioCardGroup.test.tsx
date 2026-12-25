import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { RadioCardGroup } from "./RadioCardGroup";
import type { RadioCardOption } from "./RadioCardGroup";
import { radioCardGroupRecipe } from "./RadioCardGroup.styles";

const options: Array<RadioCardOption> = [
  {
    value: "avalanche",
    label: "Avalanche",
    description: "Highest interest rate first",
    badge: "Saves most interest",
  },
  { value: "snowball", label: "Snowball", description: "Smallest balance first" },
  { value: "custom", label: "Custom", disabled: true },
];

const isChecked = (name: RegExp) => screen.getByRole<HTMLInputElement>("radio", { name }).checked;

describe("RadioCardGroup", () => {
  it("renders a labelled group of native radios sharing one name", () => {
    render(<RadioCardGroup legend="Payoff strategy" options={options} />);
    expect(screen.getByRole("group", { name: "Payoff strategy" }).tagName).toBe("FIELDSET");
    const radios = screen.getAllByRole<HTMLInputElement>("radio");
    expect(radios).toHaveLength(3);
    expect(new Set(radios.map((r) => r.name)).size).toBe(1);
    expect(radios.every((r) => r.type === "radio")).toBe(true);
  });

  it("leaves arrow-key and Tab behaviour to the browser (shared name, no tabindex override)", () => {
    // Real Tab and ArrowDown behaviour is asserted in the stories' play() in the browser; the DOM
    // test environment has no native radio navigation, so here we pin the preconditions for it.
    render(<RadioCardGroup defaultValue="avalanche" legend="Payoff strategy" options={options} />);
    const radios = screen.getAllByRole<HTMLInputElement>("radio");
    expect(new Set(radios.map((r) => r.name)).size).toBe(1);
    expect(radios.every((r) => !r.hasAttribute("tabindex"))).toBe(true);
    expect(radios.filter((r) => r.checked)).toHaveLength(1);
  });

  it("describes each radio with its description", () => {
    render(<RadioCardGroup legend="Payoff strategy" options={options} />);
    expect(
      screen.getByRole("radio", { name: /Snowball/, description: "Smallest balance first" }),
    ).toBeTruthy();
  });

  it("selects uncontrolled and reports the value", () => {
    const onValueChange = vi.fn();
    render(
      <RadioCardGroup
        defaultValue="avalanche"
        legend="Payoff strategy"
        onValueChange={onValueChange}
        options={options}
      />,
    );
    expect(isChecked(/Avalanche/)).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: /Snowball/ }));
    expect(onValueChange).toHaveBeenCalledWith("snowball");
    expect(isChecked(/Snowball/)).toBe(true);
  });

  it("respects a controlled value", () => {
    render(<RadioCardGroup legend="Payoff strategy" options={options} value="snowball" />);
    fireEvent.click(screen.getByRole("radio", { name: /Avalanche/ }));
    expect(isChecked(/Snowball/)).toBe(true);
  });

  it("disables single options and the whole group", () => {
    const { rerender } = render(<RadioCardGroup legend="Payoff strategy" options={options} />);
    expect(screen.getByRole<HTMLInputElement>("radio", { name: /Custom/ }).disabled).toBe(true);
    rerender(<RadioCardGroup disabled legend="Payoff strategy" options={options} />);
    expect(screen.getByRole<HTMLFieldSetElement>("group").disabled).toBe(true);
    expect(screen.getAllByRole<HTMLInputElement>("radio").every((r) => r.disabled)).toBe(true);
  });

  it("associates hint and error with the group", () => {
    render(
      <RadioCardGroup
        error="Choose a strategy to continue"
        hint="You can change this later"
        legend="Payoff strategy"
        options={options}
      />,
    );
    const group = screen.getByRole("group", { name: "Payoff strategy" });
    expect(group.getAttribute("aria-describedby")?.split(" ")).toHaveLength(2);
    expect(screen.getByRole("alert").textContent).toContain("Choose a strategy to continue");
  });
});

const hintOf = (name: string) => {
  const ref = screen.getByRole("group", { name }).getAttribute("aria-describedby");
  return document.getElementById(ref ?? "")?.textContent;
};

describe("RadioCardGroup defaults and ids", () => {
  it("is not required by default and gives the radios a real shared name", () => {
    render(<RadioCardGroup legend="Payoff strategy" options={options} />);
    const radios = screen.getAllByRole<HTMLInputElement>("radio");
    expect(radios.some((radio) => radio.required)).toBe(false);
    expect(radios[0]?.name).not.toBe("");
  });

  it("has no aria-describedby without a hint or an error", () => {
    render(<RadioCardGroup legend="Payoff strategy" options={options} />);
    expect(screen.getByRole("group").hasAttribute("aria-describedby")).toBe(false);
  });

  it("gives each group without an id its own hint", () => {
    render(
      <>
        <RadioCardGroup hint="First hint" legend="One" options={options} />
        <RadioCardGroup hint="Second hint" legend="Two" options={options} />
      </>,
    );
    expect(hintOf("One")).toBe("First hint");
    expect(hintOf("Two")).toBe("Second hint");
  });

  it("shows a sample beside a title without adding it to the choice's name", () => {
    render(
      <RadioCardGroup
        legend="Colour"
        options={[
          { value: "a", label: "Sky", sample: <i>blue</i> },
          { value: "b", label: "Rose" },
        ]}
      />,
    );
    expect(screen.getByRole("radio", { name: "Sky" })).not.toBeNull();
    expect(screen.getByText("blue").closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it("can be chosen without an error when no onValueChange is given", () => {
    const errors: Array<unknown> = [];
    const onError = (event: ErrorEvent) => {
      errors.push(event.error);
      event.preventDefault();
    };
    window.addEventListener("error", onError);
    try {
      render(<RadioCardGroup legend="Payoff strategy" options={options} />);
      fireEvent.click(screen.getByRole("radio", { name: /Snowball/ }));
      expect(isChecked(/Snowball/)).toBe(true);
    } finally {
      window.removeEventListener("error", onError);
    }
    expect(errors).toEqual([]);
  });
});

describe("RadioCardGroup checked lift (app redesign 2.6)", () => {
  it("raises the checked card with the lit edge, keeping the selected ring", () => {
    const card = radioCardGroupRecipe.raw().card;
    // radioChecked = the 1px primary.solid ring, the lit edge, the prototype's lift.
    expect(card["&:has(input:checked)"]).toEqual({
      backgroundColor: "primary.subtle",
      borderColor: "primary.solid",
      boxShadow: "radioChecked",
    });
  });
});
