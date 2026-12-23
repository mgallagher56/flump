import type { AdminFeatureDto, FeatureKey } from "@flump/api-contract";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { FeatureFlagList } from "./FeatureFlagList";

vi.mock("react-router", () => ({
  useFetcher: () => ({ state: "idle", data: undefined, submit: vi.fn() }),
}));

const feature = (key: FeatureKey, state: AdminFeatureDto["state"]): AdminFeatureDto => ({
  key,
  state,
  defaultState: "off",
  saved: false,
  updatedAt: null,
  reviews: [],
});

const isOpen = (name: string) =>
  screen.getByRole("button", { name }).getAttribute("aria-expanded") === "true";

describe("<FeatureFlagList />", () => {
  it("starts with every area closed and opens one at a time", () => {
    render(
      <FeatureFlagList
        features={[feature("budget", "on"), feature("bankSync", "off")]}
        today="2026-12-16"
      />,
    );
    expect([isOpen("Budget"), isOpen("Connected banks")]).toEqual([false, false]);
    fireEvent.click(screen.getByRole("button", { name: "Budget" }));
    expect([isOpen("Budget"), isOpen("Connected banks")]).toEqual([true, false]);
    fireEvent.click(screen.getByRole("button", { name: "Connected banks" }));
    expect([isOpen("Budget"), isOpen("Connected banks")]).toEqual([false, true]);
    fireEvent.click(screen.getByRole("button", { name: "Connected banks" }));
    expect([isOpen("Budget"), isOpen("Connected banks")]).toEqual([false, false]);
  });
});
