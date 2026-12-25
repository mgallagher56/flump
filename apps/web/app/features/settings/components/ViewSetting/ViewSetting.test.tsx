import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { ViewSetting } from "./ViewSetting";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const show = (clearView: boolean, onSave = vi.fn().mockResolvedValue(undefined)) => {
  render(
    <MemoryRouter>
      <ViewSetting clearView={clearView} onSave={onSave} />
    </MemoryRouter>,
  );
  return onSave;
};
const choice = (name: RegExp) => screen.getByRole<HTMLInputElement>("radio", { name });

describe("<ViewSetting />", () => {
  it("saves the view as soon as it is picked", async () => {
    const onSave = show(false);
    expect(choice(/^Full view/).checked).toBe(true);
    await userEvent.click(choice(/^Clear view/));
    expect(onSave).toHaveBeenCalledWith({ clearView: true });
    expect(choice(/^Clear view/).checked).toBe(true);
  });

  it("goes back and says so when the save fails", async () => {
    show(false, vi.fn().mockRejectedValue(new Error("no")));
    await userEvent.click(choice(/^Clear view/));
    await waitFor(() => expect(choice(/^Full view/).checked).toBe(true));
    expect(screen.getByRole("group", { name: "Choose a view" }).textContent).toMatch(/could not/);
  });

  it("leads to the figures once Clear view is saved", () => {
    show(true);
    expect(screen.getByRole("link", { name: "Go to your figures" }).getAttribute("href")).toBe("/");
  });
});
