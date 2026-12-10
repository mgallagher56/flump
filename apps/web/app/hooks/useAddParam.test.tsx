import { act, render, screen } from "@testing-library/react";
import type { FC } from "react";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { useAddParam } from "./useAddParam";

const Probe: FC<{ open: () => void }> = ({ open }) => {
  useAddParam(open);
  const { search } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output aria-label="search">{search}</output>
      <button type="button" onClick={() => void navigate("/app/debt?add=1")}>
        Follow
      </button>
    </>
  );
};

const renderAt = (path: string, open = vi.fn()) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Probe open={open} />
    </MemoryRouter>,
  );
  return open;
};

const search = () => screen.getByRole("status", { name: "search" }).textContent;

describe("useAddParam", () => {
  it("?add=1 opens the flow once, then drops the parameter and keeps the others", () => {
    const open = renderAt("/app/debt?add=1&tab=x");
    expect(open).toHaveBeenCalledTimes(1);
    expect(search()).toBe("?tab=x");
  });

  it("opens nothing without the parameter", () => {
    const open = renderAt("/app/debt?tab=x");
    expect(open).not.toHaveBeenCalled();
    expect(search()).toBe("?tab=x");
  });

  it("drops another value without opening", () => {
    const open = renderAt("/app/debt?add=yes");
    expect(open).not.toHaveBeenCalled();
    expect(search()).toBe("");
  });

  it("opens again when the link is followed while the page is open", () => {
    const open = renderAt("/app/debt");
    act(() => screen.getByRole("button", { name: "Follow" }).click());
    expect(open).toHaveBeenCalledTimes(1);
    expect(search()).toBe("");
  });
});
