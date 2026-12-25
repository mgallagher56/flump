import { render, screen } from "@testing-library/react";
import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import { createRoutesStub } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { ExamplePick } from "./ExamplePick";

// The shared setup swaps the router's Link for a stand-in; these tests look at the real one.
vi.unmock("react-router");

/** The page's form needs a router that can send it. */
const Shown = createContext<ReactNode>(null);
const Page = () => useContext(Shown);
const Stub = createRoutesStub([{ path: "/", Component: Page }]);
const InRouter = ({ children }: { children: ReactNode }) => (
  <Shown.Provider value={children}>
    <Stub />
  </Shown.Provider>
);

it("describes each example on its card, before it is chosen", () => {
  render(<ExamplePick offered={["renting", "mortgage"]} />, { wrapper: InRouter });
  expect(screen.getByRole("heading", { level: 1, name: "Pick an example" })).toBeTruthy();
  const renting = screen.getByRole("button", { name: "Renting" });
  expect(renting.getAttribute("name")).toBe("example");
  expect(renting.getAttribute("value")).toBe("renting");
  const about = document.querySelector(`#${renting.getAttribute("aria-describedby")}`);
  expect(about?.textContent).toMatch(/£30,000 salary.*See a budget/);
  expect(screen.getByRole("button", { name: "Mortgage" }).getAttribute("value")).toBe("mortgage");
  expect(screen.getAllByRole("link", { name: "Create account" })[0].getAttribute("href")).toBe(
    "/signup",
  );
});

it("shows only the examples on offer", () => {
  render(<ExamplePick offered={["renting"]} />, { wrapper: InRouter });
  expect(screen.queryByRole("button", { name: "Mortgage" })).toBeNull();
});
