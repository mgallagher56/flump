import { CalendarCheck } from "@flump/icons/web";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { HomeNoticeRow } from "./HomeNoticeRow";

vi.mock("react-router", async () => await vi.importActual("react-router"));

it("says one line under a heading for screen readers, with one link", () => {
  render(
    <MemoryRouter>
      <HomeNoticeRow
        action="Do it"
        heading="Something to do"
        icon={CalendarCheck}
        id="notice"
        line="One line"
        to="/app/there"
      />
    </MemoryRouter>,
  );
  expect(screen.getByRole("region", { name: "Something to do" }).textContent).toContain("One line");
  expect(screen.getByRole("link", { name: "Do it" }).getAttribute("href")).toBe("/app/there");
});
