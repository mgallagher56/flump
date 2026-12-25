import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { ExampleBar } from "./ExampleBar";

// The shared setup swaps the router\'s Link for a stand-in; this looks at the real one.
vi.unmock("react-router");

it("says the figures are an example, offers an account, and has nothing to close it", () => {
  render(<ExampleBar />, { wrapper: MemoryRouter });
  expect(screen.getByRole("region", { name: "Example figures" }).textContent).toContain(
    "Nothing here is saved",
  );
  expect(screen.getByRole("link", { name: "Create account" }).getAttribute("href")).toBe("/signup");
  expect(screen.queryByRole("button")).toBeNull();
});
