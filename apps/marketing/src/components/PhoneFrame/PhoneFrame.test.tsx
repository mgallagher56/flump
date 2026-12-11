import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { PhoneFrame } from "./PhoneFrame";

describe("PhoneFrame", () => {
  it("shows its screen for reading, and hides only the decorative keys and camera", () => {
    const { container } = render(
      <PhoneFrame>
        <p>Net worth</p>
      </PhoneFrame>,
    );
    expect(screen.getByText("Net worth")).toBeDefined();
    const frame = container.querySelector("[data-phone-frame]");
    expect(frame?.getAttribute("aria-hidden")).toBeNull();
    const hidden = Array.from(container.querySelectorAll("[aria-hidden=true]"));
    expect(hidden).toHaveLength(3);
    expect(hidden.every((part) => part.hasAttribute("data-phone-part"))).toBe(true);
    expect(hidden.map((part) => part.textContent).join("")).toBe("");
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
