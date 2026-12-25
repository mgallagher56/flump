import { THINGS_TO_TRY, TRY_DETAIL, TRY_NAME } from "@flump/copy/thingsToTry";
import { PLAN_TRIES } from "@flump/finance-engine/plans";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));
const plusOn = vi.hoisted(() => vi.fn<() => boolean>());
vi.mock("~/features/plus/usePlusOn", () => ({ usePlusOn: plusOn }));

import { ThingsToTry } from "./ThingsToTry";

const show = () =>
  render(
    <MemoryRouter>
      <ThingsToTry />
    </MemoryRouter>,
  );

describe("<ThingsToTry />", () => {
  beforeEach(() => plusOn.mockReturnValue(true));

  it("links the five options in their fixed order, with no figure", () => {
    show();
    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(
      PLAN_TRIES.map((option) => TRY_NAME[option] + TRY_DETAIL[option]),
    );
    expect(links.map((link) => link.getAttribute("href"))).toEqual(
      PLAN_TRIES.map((option) => `/app/plan-a-change/new?try=${option}`),
    );
    expect(document.body.textContent).not.toMatch(/£|\d/);
  });

  it("says it is part of Flump Plus only while Plus is on sale", () => {
    const { unmount } = show();
    expect(screen.getByText(THINGS_TO_TRY.plus)).toBeDefined();
    unmount();
    plusOn.mockReturnValue(false);
    show();
    expect(screen.queryByText(THINGS_TO_TRY.plus)).toBeNull();
  });
});
