import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { buildWorkspacePicture } from "~/utils/financialPicture";
import { BreathingRoomTargetPart } from "./BreathingRoomTargetPart";

/** £5,000 to draw on over £1,000 of essentials a month. */
const known = buildWorkspacePicture({
  accounts: [{ id: "a", name: "Savings", type: "Saving", balance: 5000 }],
  budgetEntries: [
    { id: "b", name: "Food", category: "living", amount: 1000, isIncome: false, isEssential: true },
  ],
}).monthsOfCover;
const unknown = buildWorkspacePicture({ accounts: [], budgetEntries: [] }).monthsOfCover;
const onSave = vi.fn(async () => {});

describe("BreathingRoomTargetPart", () => {
  it.each([
    [{ breathingRoomTargetMonths: 6 }, " Your target: 6 months."],
    [{ breathingRoomTargetMonths: null }, ""],
    [null, ""],
  ])("the summary of %j is %j", (profile, text) => {
    const { container } = render(
      <BreathingRoomTargetPart figure={known} onSave={onSave} part="summary" profile={profile} />,
    );
    expect(container.textContent).toBe(text);
  });

  it("the section measures the saved target against the page's figure, and saves to the profile", async () => {
    render(
      <BreathingRoomTargetPart
        figure={known}
        onSave={onSave}
        part="section"
        profile={{ breathingRoomTargetMonths: 6 }}
      />,
    );
    expect(screen.getByRole("progressbar").getAttribute("aria-valuetext")).toBe("£5,000 of £6,000");
    fireEvent.click(screen.getByRole("button", { name: "Remove target" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ breathingRoomTargetMonths: null }));
  });

  it("with no figure the section keeps a saved target, with no amount", () => {
    render(
      <BreathingRoomTargetPart
        figure={unknown}
        onSave={onSave}
        part="section"
        profile={{ breathingRoomTargetMonths: 6 }}
      />,
    );
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByText("6 months")).toBeDefined();
  });
});
