import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { WaitingAppRow } from "./WaitingAppRow";

// The global test setup stubs Link to its children; these tests need real anchors.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const show = (...names: Array<string | null>) =>
  render(
    <MemoryRouter>
      <WaitingAppRow waiting={names.map((clientName) => ({ clientName }))} />
    </MemoryRouter>,
  );

describe("WaitingAppRow", () => {
  it("shows nothing when no app waits", () => {
    expect(show().container.textContent).toBe("");
  });

  it("names the one app that waits, and links to Connect AI", () => {
    show("Claude");
    expect(screen.getByTestId("waiting-app").textContent).toContain(
      "Claude is waiting for your approval. It can read nothing until then.",
    );
    expect(screen.getByRole("link", { name: "Review in Connect AI" }).getAttribute("href")).toBe(
      "/app/settings?tab=connect-ai",
    );
  });

  it("has words for an app with no name, and for several", () => {
    const { unmount } = show(null);
    expect(screen.getByText(/^Unnamed AI app is waiting/)).toBeDefined();
    unmount();
    show("Claude", null);
    expect(screen.getByText(/^2 AI apps are waiting/)).toBeDefined();
  });
});
