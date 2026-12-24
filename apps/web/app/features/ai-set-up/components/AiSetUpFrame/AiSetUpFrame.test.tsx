import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { AiSetUpFrame, AiSetUpWait, NextAction } from "./AiSetUpFrame";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const exit = { label: "Save and exit", onExit: vi.fn(), isSaving: false, error: null };

it("has the way out, the step and the way back, and says why an exit failed", () => {
  const onBack = vi.fn();
  render(
    <MemoryRouter>
      <AiSetUpFrame
        exit={{ ...exit, error: "Not saved" }}
        onBack={onBack}
        progress={{ step: 2, of: 4 }}
        title="Send Claude your file"
      >
        <p>Page</p>
      </AiSetUpFrame>
    </MemoryRouter>,
  );
  expect(screen.getByText("Step 2 of 4")).toBeDefined();
  expect(screen.getByRole("alert").textContent).toContain("Not saved");
  fireEvent.click(screen.getByRole("button", { name: "Save and exit" }));
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(exit.onExit).toHaveBeenCalledOnce();
  expect(onBack).toHaveBeenCalledOnce();
});

it("has a heading and the way out while it waits to read the visit", () => {
  render(
    <MemoryRouter>
      <AiSetUpWait exit={exit} />
    </MemoryRouter>,
  );
  expect(screen.getByRole("heading", { level: 1, name: "Set up Flump" })).toBeDefined();
  expect(screen.getByRole("button", { name: "Save and exit" })).toBeDefined();
});

const ownHeading = (focusTitle: boolean) => (
  <MemoryRouter>
    <AiSetUpFrame exit={exit} focusTitle={focusTitle}>
      <h1>Check your figures</h1>
    </AiSetUpFrame>
  </MemoryRouter>
);

it("moves the focus to the heading, its own or the one its page brings, only when asked", () => {
  vi.spyOn(window, "scrollTo").mockReturnValue(undefined);
  const first = render(ownHeading(false));
  expect(document.activeElement).toBe(document.body);
  first.unmount();
  render(ownHeading(true));
  expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
  expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
});

it("reads out why Next is off with the button", () => {
  render(<NextAction onNext={vi.fn()} whyOff="Pick your AI app to carry on." />);
  const next = screen.getByRole<HTMLButtonElement>("button", { name: "Next" });
  expect(next.disabled).toBe(true);
  const why = document.getElementById(next.getAttribute("aria-describedby") ?? "");
  expect(why?.textContent).toBe("Pick your AI app to carry on.");
});
