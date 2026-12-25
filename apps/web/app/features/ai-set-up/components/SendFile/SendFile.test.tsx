import { AI_SET_UP, aiSetUpApp } from "@flump/copy/aiSetUp";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { SendFile } from "./SendFile";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const exit = { label: "Save and exit", onExit: vi.fn(), isSaving: false, error: null };

it("only copies for an app that has no address to open", async () => {
  const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  render(
    <MemoryRouter>
      <SendFile app={aiSetUpApp("other")} exit={exit} name="your AI app" waiting={null} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("button", { name: AI_SET_UP.send.copy }));
  await vi.waitFor(() => expect(writeText).toHaveBeenCalledOnce());
  expect(open).not.toHaveBeenCalled();
  Reflect.deleteProperty(navigator, "clipboard");
});
