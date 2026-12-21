import { DELTA_PANEL_COPY } from "@repo/ui";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { UNVERIFIED_DETAIL, UNVERIFIED_LABEL, UnverifiedLabel } from "./UnverifiedLabel";

describe("UnverifiedLabel", () => {
  it("splits the fixed banner into its label and the rest, losing no words", () => {
    expect(UNVERIFIED_LABEL).toBe("Unverified estimate");
    expect(UNVERIFIED_DETAIL).toBe(
      "These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them.",
    );
    // Label, full stop, space, then the rest: together they are the banner, word for word.
    expect(`${UNVERIFIED_LABEL}. ${UNVERIFIED_DETAIL}`).toBe(DELTA_PANEL_COPY.unverifiedBanner);
  });

  it("shows the label, with the sentences one tap away in the tip, on the class it is given", () => {
    render(<UnverifiedLabel className="placed" />);
    const label = screen.getByTestId("unverified-label");
    expect(label.className).toBe("placed");
    expect(label.textContent?.startsWith(UNVERIFIED_LABEL)).toBe(true);
    expect(screen.queryByText(UNVERIFIED_DETAIL)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "About Unverified estimate" }));
    expect(screen.getByText(UNVERIFIED_DETAIL).textContent).toBe(UNVERIFIED_DETAIL);
  });
});
