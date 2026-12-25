import { AI_SET_UP_OFFER } from "@flump/copy/aiSetUp";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BringFiguresOffer } from "./BringFiguresOffer";

vi.mock("react-router", async () => await vi.importActual("react-router"));
const { updateProfile } = vi.hoisted(() => ({ updateProfile: vi.fn() }));
vi.mock("~/hooks/useUserProfile", () => ({
  useUserProfile: () => ({ updateProfile, profile: { introsSeen: ["tour"] } }),
}));

describe("<BringFiguresOffer />", () => {
  beforeEach(() => {
    updateProfile.mockReset();
    render(
      <MemoryRouter>
        <BringFiguresOffer />
      </MemoryRouter>,
    );
  });

  it("says the price and opens set-up from a file", () => {
    expect(screen.getByText(/^Flump Plus.*£4\.99/)).toBeDefined();
    expect(screen.getByRole("link", { name: AI_SET_UP_OFFER.action }).getAttribute("href")).toBe(
      "/app/start/ai",
    );
  });

  it("is put away for good by Not now, and says when that failed", async () => {
    updateProfile.mockRejectedValueOnce(new Error("offline"));
    fireEvent.click(screen.getByRole("button", { name: AI_SET_UP_OFFER.notNow }));
    expect(await screen.findByText(AI_SET_UP_OFFER.failed)).toBeDefined();
    fireEvent.click(await screen.findByRole("button", { name: AI_SET_UP_OFFER.notNow }));
    await waitFor(() => expect(screen.queryByText(AI_SET_UP_OFFER.failed)).toBeNull());
    expect(updateProfile).toHaveBeenLastCalledWith({ introsSeen: ["tour", "aiSetUp"] });
  });
});
