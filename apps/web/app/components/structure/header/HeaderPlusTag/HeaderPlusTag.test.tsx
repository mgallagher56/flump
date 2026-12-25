import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { HeaderPlusTag } from "./HeaderPlusTag";

describe("<HeaderPlusTag />", () => {
  it("says Plus", () => {
    render(<HeaderPlusTag />);
    expect(screen.getByTestId("plus-tag").textContent).toBe("Plus");
  });

  it("gives a phone's bar to the Personal and business switch", () => {
    render(<HeaderPlusTag besideSwitch />);
    expect(screen.getByTestId("plus-tag").className).toContain("d_none");
  });
});
