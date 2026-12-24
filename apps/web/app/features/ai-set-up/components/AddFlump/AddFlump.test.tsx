import { AI_SET_UP, aiSetUpApp } from "@flump/copy/aiSetUp";
import type { AiSetUpAppId } from "@flump/copy/aiSetUp";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { AddFlump } from "./AddFlump";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const exit = { label: "Save and exit", onExit: vi.fn(), isSaving: false, error: null };
const ADDRESS = "https://api.example.test/mcp";

const show = (id: AiSetUpAppId, isOnPhone = false) => {
  const app = aiSetUpApp(id);
  if (!app) {
    throw new Error("expected an app");
  }
  return render(
    <MemoryRouter>
      <AddFlump
        address={ADDRESS}
        app={app}
        exit={exit}
        isOnPhone={isOnPhone}
        name={app.short}
        waiting={null}
      />
    </MemoryRouter>,
  );
};

it("gives Claude's four steps with the address to copy, and opens claude.ai in its own tab", () => {
  show("claude");
  expect(screen.getByTestId("ai-set-up-steps").children).toHaveLength(4);
  expect(screen.getByText(ADDRESS)).toBeDefined();
  expect(screen.getByRole("button", { name: "Copy the address" })).toBeDefined();
  const open = screen.getByRole("link", { name: "Open claude.ai" });
  expect(open.getAttribute("rel")).toContain("noopener");
  expect(screen.queryByText(AI_SET_UP.connect.computerTitle)).toBeNull();
});

it("on a phone says how to carry on from a computer, and opens nothing it has no address for", () => {
  show("codex", true);
  expect(screen.getByText(AI_SET_UP.connect.computerTitle)).toBeDefined();
  expect(screen.queryByTestId("ai-set-up-open-app")).toBeNull();
});
