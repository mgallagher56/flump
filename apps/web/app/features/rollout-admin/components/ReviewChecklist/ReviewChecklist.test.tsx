import type { FeatureReviewDto } from "@flump/api-contract";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { ReviewChecklist } from "./ReviewChecklist";

const REVIEWS: Array<FeatureReviewDto> = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    step: "copy",
    checkedBy: "Marc",
    checkedOn: "2026-12-14",
    link: "https://example.com/pr/12",
    note: "Read every string on the page.",
    createdAt: "2026-12-14T10:00:00.000Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    step: "walkThrough",
    checkedBy: "Sam",
    checkedOn: "2026-12-02",
    link: null,
    note: null,
    createdAt: "2026-12-02T10:00:00.000Z",
  },
];

describe("<ReviewChecklist />", () => {
  it("shows all seven steps in order, with each recorded step's records", () => {
    render(<ReviewChecklist featureName="Budget" reviews={REVIEWS} onDelete={vi.fn()} />);
    const list = screen.getByRole("list", { name: "Review steps for Budget" });
    const steps = within(list)
      .getAllByRole("listitem")
      .filter((item) => item.parentElement === list);
    expect(steps).toHaveLength(7);
    expect(steps[0].textContent).toContain("Walk-through on web and phone");
    expect(steps[0].textContent).toContain("Recorded");
    expect(steps[0].textContent).toContain("Checked by Sam on 2 Dec 2026");
    expect(steps[1].textContent).toContain("Automated tests green");
    expect(steps[1].textContent).toContain("Not recorded");
    expect(steps[3].textContent).toContain("Checked by Marc on 14 Dec 2026");
    expect(steps[3].textContent).toContain("Read every string on the page.");
    expect(
      within(steps[3])
        .getByRole("link", { name: /example\.com\/pr\/12/ })
        .getAttribute("href"),
    ).toBe("https://example.com/pr/12");
    expect(steps[6].textContent).toContain("Two testers for a week and no blocking bugs");
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });

  it("deletes the record whose button is pressed and disables it while deleting", () => {
    const onDelete = vi.fn();
    const { rerender } = render(
      <ReviewChecklist featureName="Budget" reviews={REVIEWS} onDelete={onDelete} />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Delete Copy check record for Budget, 14 Dec 2026" }),
    );
    expect(onDelete).toHaveBeenCalledWith(REVIEWS[0].id);
    rerender(
      <ReviewChecklist
        featureName="Budget"
        pendingId={REVIEWS[0].id}
        reviews={REVIEWS}
        onDelete={onDelete}
      />,
    );
    const pending = screen.getByRole("button", { name: /^Deleting… Copy check/ });
    expect(pending).toHaveProperty("disabled", true);
    const other = screen.getByRole("button", { name: /^Delete Walk-through/ });
    expect(other).toHaveProperty("disabled", false);
  });

  it("marks every step not recorded when there are no records", () => {
    render(<ReviewChecklist featureName="Budget" reviews={[]} onDelete={vi.fn()} />);
    expect(screen.getAllByText("Not recorded")).toHaveLength(7);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});
