import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { ChooseAiApp } from "./ChooseAiApp";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const exit = { label: "Save and exit", onExit: vi.fn(), isSaving: false, error: null };

it("goes on with the app picked before, and leaves out the questions after set-up", () => {
  const onPick = vi.fn();
  render(
    <MemoryRouter>
      <ChooseAiApp exit={exit} offersQuestions={false} onPick={onPick} picked="codex" />
    </MemoryRouter>,
  );
  expect(screen.queryByRole("link", { name: /questions/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(onPick).toHaveBeenCalledExactlyOnceWith("codex");
});
