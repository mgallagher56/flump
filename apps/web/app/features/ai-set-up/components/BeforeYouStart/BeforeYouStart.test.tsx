import { AI_SET_UP, aiSetUpApp } from "@flump/copy/aiSetUp";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { BeforeYouStart } from "./BeforeYouStart";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const exit = { label: "Save and exit", onExit: vi.fn(), isSaving: false, error: null };

const show = (hasPlus: boolean) => {
  const app = aiSetUpApp("claude");
  if (!app) {
    throw new Error("expected Claude");
  }
  return render(
    <MemoryRouter>
      <BeforeYouStart
        app={app}
        exit={exit}
        hasPlus={hasPlus}
        isBuying={false}
        offersQuestions
        onBuy={vi.fn()}
        onNext={vi.fn()}
        outcome={null}
      />
    </MemoryRouter>,
  );
};

it("says first who the file goes to, then what it costs", () => {
  show(false);
  const points = within(screen.getByTestId("ai-set-up-points")).getAllByRole("listitem");
  expect(points[0]?.textContent).toBe(
    "Your file goes to Anthropic, who make Claude. Anthropic's own terms and privacy policy cover it.",
  );
  expect(screen.getByRole("heading", { name: AI_SET_UP.before.needsPlus })).toBeDefined();
  expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
});

it("asks nobody who has Plus to pay again", () => {
  show(true);
  expect(screen.queryByRole("radio")).toBeNull();
  expect(screen.getByRole("button", { name: "Next" })).toBeDefined();
});
