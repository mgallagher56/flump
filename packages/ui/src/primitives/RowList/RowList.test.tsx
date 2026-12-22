import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { fakeAnimations } from "../../testing/fakeAnimations";
import { RowList } from "./RowList";

let animations = fakeAnimations();

const accounts = (names: ReadonlyArray<string>) => (
  <RowList aria-label="Accounts" ids={names}>
    {names.map((name) => (
      <li key={name}>{name}</li>
    ))}
  </RowList>
);

beforeEach(() => {
  animations = fakeAnimations();
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(56);
});

afterEach(() => {
  vi.restoreAllMocks();
  animations.restore();
});

describe("RowList", () => {
  it("is a named list of its rows", () => {
    render(accounts(["Cash ISA", "Easy access"]));
    expect(screen.getByRole("list", { name: "Accounts" })).toBeDefined();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("opens the space of a new row and folds a deleted one away", () => {
    const { rerender } = render(accounts(["Cash ISA", "Easy access"]));
    rerender(accounts(["Cash ISA", "Easy access", "Holiday fund"]));
    expect(animations.played.map((a) => a.element.textContent)).toEqual(["Holiday fund"]);
    rerender(accounts(["Easy access", "Holiday fund"]));
    expect(animations.played.at(-1)?.keyframes[0]).toEqual({ marginTop: "56px" });
  });
});
