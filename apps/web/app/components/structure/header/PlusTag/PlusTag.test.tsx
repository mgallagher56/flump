import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { PlusTag } from "./PlusTag";

describe("<PlusTag />", () => {
  it("says Plus", () => {
    render(<PlusTag />);
    expect(screen.getByTestId("plus-tag").textContent).toBe("Plus");
  });
});
