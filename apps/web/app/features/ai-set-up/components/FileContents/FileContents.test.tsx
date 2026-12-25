import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, expect, it, vi } from "vite-plus/test";
import { DATA_ACCESS_CONFLICT } from "~/features/ai-connections/useAiDataAccess";
import { FileContents } from "./FileContents";

vi.mock("react-router", async () => await vi.importActual("react-router"));
const { save, reload } = vi.hoisted(() => ({
  save: vi.fn<(choice: object) => Promise<void>>(),
  reload: vi.fn(),
}));
vi.mock("~/features/ai-connections/useAiDataAccess", () => ({
  DATA_ACCESS_CONFLICT: "Changed somewhere else",
  useAiDataAccess: () => ({
    access: { showPersonalDetails: false },
    status: "ready",
    reload,
    save,
  }),
}));

const exit = { label: "Save and exit", onExit: vi.fn(), isSaving: false, error: null };
const onSaved = vi.fn();
const next = () => fireEvent.click(screen.getByRole("button", { name: "Next" }));

beforeEach(() => {
  vi.clearAllMocks();
  render(
    <MemoryRouter>
      <FileContents
        app="Claude"
        exit={exit}
        offered={["accounts", "budget", "profile"]}
        onSaved={onSaved}
        saved={["budget"]}
      />
    </MemoryRouter>,
  );
});

it("starts from what is saved, and saves the parts in their own order", async () => {
  fireEvent.click(screen.getByTestId("ai-set-up-data-accounts"));
  save.mockResolvedValue(undefined);
  next();
  await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
  expect(save).toHaveBeenCalledWith({
    dataSets: ["accounts", "budget"],
    showPersonalDetails: false,
  });
});

it("stays with the reason when the save fails, and reads the choice again", async () => {
  save.mockRejectedValueOnce(new Error("offline"));
  next();
  expect(await screen.findByText(AI_SET_UP.data.failed)).toBeDefined();
  save.mockRejectedValueOnce(new Error(DATA_ACCESS_CONFLICT));
  next();
  expect(await screen.findByText(DATA_ACCESS_CONFLICT)).toBeDefined();
  expect(reload).toHaveBeenCalledTimes(2);
  expect(onSaved).not.toHaveBeenCalled();
});
