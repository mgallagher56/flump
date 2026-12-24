import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { ExampleInset } from "./ExampleInset";
import { inset } from "./ExampleInset.styles";

describe("ExampleInset", () => {
  it("wraps its content in the sunken panel and keeps the caller's own layout class", () => {
    const { container } = render(<ExampleInset className="layout">£43.50</ExampleInset>);
    expect(container.firstElementChild?.className).toBe(`${inset} layout`);
    expect(container.textContent).toBe("£43.50");
  });
});
