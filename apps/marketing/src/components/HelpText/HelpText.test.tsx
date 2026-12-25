import { render } from "@testing-library/react";
import { expect, it } from "vite-plus/test";
import { HelpText } from "./HelpText";

it("shows the words between marks in bold and never the marks", () => {
  const { container } = render(<HelpText text="Open **Budget** and select **Edit budget**." />);
  expect(container.textContent).toBe("Open Budget and select Edit budget.");
  expect([...container.querySelectorAll("strong")].map((part) => part.textContent)).toEqual([
    "Budget",
    "Edit budget",
  ]);
});
