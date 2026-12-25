import { DialogStandInContext } from "@repo/ui";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { ExampleNotice } from "./ExampleNotice";

// The shared setup swaps the router\'s Link for a stand-in; this looks at the real one.
vi.unmock("react-router");

it("says nothing is saved, and offers an account or to carry on", () => {
  const onOpenChange = vi.fn();
  render(<ExampleNotice open onOpenChange={onOpenChange} />, { wrapper: MemoryRouter });
  expect(screen.getByRole("dialog", { name: "This is an example" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Create account" }).getAttribute("href")).toBe("/signup");
  fireEvent.click(screen.getByRole("button", { name: "Keep looking around" }));
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

it("opens where it stands in for every other dialog", () => {
  render(
    <DialogStandInContext.Provider value={ExampleNotice}>
      <ExampleNotice open onOpenChange={() => undefined} />
    </DialogStandInContext.Provider>,
    { wrapper: MemoryRouter },
  );
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
});
