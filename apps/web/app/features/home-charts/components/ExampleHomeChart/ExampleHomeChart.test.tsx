import { render, screen } from "@testing-library/react";
import { expect, it } from "vite-plus/test";
import { ExampleHomeChart } from "./ExampleHomeChart";

it.each([
  ["ownAndOwe", "You own £2,200 more and owe £970 less"],
  ["inAndOut", "£172 left over a month until March 2027"],
  ["goalMarks", "£12,480 saved beside your 4 goals"],
] as const)("draws the example household's %s chart", (type, title) => {
  render(<ExampleHomeChart id="example" type={type} />);
  expect(screen.getByRole("heading", { level: 3, name: title })).toBeDefined();
});
