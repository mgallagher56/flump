import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { ReviewSaveArea } from "./ReviewSaveArea";

describe("ReviewSaveArea", () => {
  it("puts the summary and the save button after what is reviewed, and reads the summary out", () => {
    render(
      <ReviewSaveArea
        summary="3 new balances, 1 replaced."
        action={<button type="button">Save 4 monthly balances</button>}
      >
        <h2>Review changes</h2>
      </ReviewSaveArea>,
    );
    const heading = screen.getByRole("heading", { name: "Review changes" });
    const summary = screen.getByText("3 new balances, 1 replaced.");
    const save = screen.getByRole("button", { name: "Save 4 monthly balances" });
    expect(heading.compareDocumentPosition(summary)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(summary.compareDocumentPosition(save)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(summary.getAttribute("aria-live")).toBe("polite");
  });
});
