import { FINISH_SETUP } from "@flump/copy/home";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { FinishSetupRow } from "./FinishSetupRow";

vi.mock("react-router", async () => await vi.importActual("react-router"));

it("leads back to set-up", () => {
  render(
    <MemoryRouter>
      <FinishSetupRow />
    </MemoryRouter>,
  );
  expect(screen.getByRole("link", { name: FINISH_SETUP.action }).getAttribute("href")).toBe(
    "/app/onboarding",
  );
});
