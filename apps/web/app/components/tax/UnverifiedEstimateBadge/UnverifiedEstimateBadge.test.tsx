import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { UnverifiedEstimateBadge } from "./UnverifiedEstimateBadge";

describe("UnverifiedEstimateBadge", () => {
  it("shows the badge and opens the fixed sentence word for word", () => {
    render(<UnverifiedEstimateBadge id="test-unverified" />);
    const badge = screen.getByRole("button", { name: "Unverified estimate" });
    expect(badge.textContent).toBe("Unverified estimate");
    expect(screen.queryByTestId("test-unverified-notice")).toBeNull();
    fireEvent.click(badge);
    // COPY-GUIDE 7.3 fixed wording, typed out here rather than read from the constant.
    expect(screen.getByTestId("test-unverified-notice").textContent).toBe(
      "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them.",
    );
  });

  it("marks itself as a figure's aside only when asked", () => {
    const { unmount } = render(<UnverifiedEstimateBadge id="a" />);
    expect(screen.getByTestId("a-badge").hasAttribute("data-figure-aside")).toBe(false);
    unmount();
    render(<UnverifiedEstimateBadge figureAside id="b" />);
    expect(screen.getByTestId("b-badge").hasAttribute("data-figure-aside")).toBe(true);
  });
});
