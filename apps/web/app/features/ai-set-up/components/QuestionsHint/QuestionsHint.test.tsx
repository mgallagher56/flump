import { act, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { AI_SET_UP_VISIT_KEY } from "~/utils/userStorage";
import { updateAiSetUpVisit } from "../../aiSetUpVisit";
import { QuestionsHint } from "./QuestionsHint";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const Where = () => (
  <p data-testid="where" id="where">
    {useLocation().pathname}
  </p>
);
const kept = () => window.sessionStorage.getItem(AI_SET_UP_VISIT_KEY);

it("leads to the questions and forgets the file, but not when they open in another tab", async () => {
  updateAiSetUpVisit("user_1", { agreed: true });
  render(
    <MemoryRouter initialEntries={["/app/start/ai"]}>
      <Where />
      <QuestionsHint title="Would you rather not?" />
    </MemoryRouter>,
  );
  const link = screen.getByRole("link", { name: /Would you rather not/ });
  expect(link.getAttribute("href")).toBe("/app/onboarding");
  const newTab = createEvent.click(link, { ctrlKey: true });
  await act(async () => void fireEvent(link, newTab));
  expect(newTab.defaultPrevented).toBe(false);
  expect(kept()).not.toBeNull();
  await act(async () => void fireEvent.click(link));
  expect(screen.getByTestId("where").textContent).toBe("/app/onboarding");
  expect(kept()).toBeNull();
});
