import { AI_SET_UP, aiSetUpApp } from "@flump/copy/aiSetUp";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { FiguresArriving } from "./FiguresArriving";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const exit = { label: "Save and exit", onExit: vi.fn(), isSaving: false, error: null };

const page = (isReady: boolean) => (
  <MemoryRouter>
    <FiguresArriving
      app={aiSetUpApp("claude")}
      counts={{ accounts: 5, balances: 1200, budgetLines: 0, other: 0 }}
      exit={exit}
      isReady={isReady}
      name="Claude"
      onCheck={vi.fn()}
      waiting={null}
    />
  </MemoryRouter>
);
const rows = () => [...screen.getByTestId("ai-set-up-counts").children].map((r) => r.textContent);

it("says what is still to come, then only what came", async () => {
  const { rerender } = render(page(false));
  expect(rows()).toEqual(["Accounts5", "Monthly balances1,200", "Budget linesStill to come"]);
  expect(screen.getByRole("link", { name: "Open Claude" })).toBeDefined();
  expect(
    screen.getByRole("heading", { level: 1, name: "Your figures are arriving" }),
  ).toBeDefined();
  rerender(page(true));
  expect(screen.getByRole("heading", { level: 1, name: "Check your figures" })).toBeDefined();
  expect(rows()).toEqual(["Accounts5", "Monthly balances1,200"]);
  expect(screen.queryByRole("link", { name: "Open Claude" })).toBeNull();
  await vi.waitFor(() =>
    expect(screen.getByRole("status").textContent).toContain(AI_SET_UP.arriving.ready),
  );
});
