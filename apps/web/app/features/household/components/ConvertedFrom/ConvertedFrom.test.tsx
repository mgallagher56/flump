import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { ConvertedFrom } from "./ConvertedFrom";

describe("<ConvertedFrom />", () => {
  it("shows the amount in the currency its owner keeps it in", () => {
    const { container } = render(
      <ConvertedFrom fractionDigits={2} original={{ amount: 1000, currency: "EUR" }} />,
    );
    expect(container.textContent).toBe("Converted from €1,000.00");
  });

  it("shows nothing for a balance that was not converted", () => {
    const { container } = render(<ConvertedFrom fractionDigits={2} original={null} />);
    expect(container.childElementCount).toBe(0);
  });
});
