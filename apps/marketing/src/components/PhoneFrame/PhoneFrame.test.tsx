import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { PhoneFrame } from "./PhoneFrame";

describe("PhoneFrame", () => {
  it("shows its sample for reading, and hides only the decorative speaker slot", () => {
    const { container } = render(
      <PhoneFrame>
        <p>Net worth</p>
      </PhoneFrame>,
    );
    expect(screen.getByText("Net worth")).toBeDefined();
    const frame = container.querySelector("[data-phone-frame]");
    expect(frame?.getAttribute("aria-hidden")).toBeNull();
    const hidden = Array.from(container.querySelectorAll("[aria-hidden=true]"));
    expect(hidden).toHaveLength(1);
    expect(hidden[0]?.textContent).toBe("");
  });

  it("adds a class it is given to its own", () => {
    const { container } = render(
      <PhoneFrame className="extra">
        <p>Sample</p>
      </PhoneFrame>,
    );
    const classes = container.querySelector("[data-phone-frame]")?.className.split(" ") ?? [];
    expect(classes).toContain("extra");
    expect(classes.length).toBeGreaterThan(1);
  });
});
