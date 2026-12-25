import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { updateAiSetUpVisit } from "../../aiSetUpVisit";
import { SetUpStart } from "./SetUpStart";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const exit = { label: "Save and exit", onExit: vi.fn(), isSaving: false, error: null };

it("offers the free questions first and the file with its price", () => {
  render(
    <MemoryRouter>
      <SetUpStart exit={exit} />
    </MemoryRouter>,
  );
  const [questions, file] = ["set-up-with-questions", "set-up-with-a-file"].map((id) =>
    screen.getByTestId(id),
  );
  expect(questions?.getAttribute("href")).toBe("/app/onboarding");
  expect(questions?.textContent).toContain("Free");
  expect(file?.getAttribute("href")).toBe("/app/start/ai");
  expect(file?.textContent).toMatch(/Flump Plus.*£4\.99/);
});

it("removes the kept place in the file set-up when the questions are chosen instead", () => {
  updateAiSetUpVisit("user_1", { app: "claude" });
  render(
    <MemoryRouter>
      <SetUpStart exit={exit} />
    </MemoryRouter>,
  );
  expect(window.sessionStorage.getItem("flump_ai_set_up")).toContain("claude");
  fireEvent.click(screen.getByTestId("set-up-with-questions"));
  expect(window.sessionStorage.getItem("flump_ai_set_up")).toBeNull();
});
