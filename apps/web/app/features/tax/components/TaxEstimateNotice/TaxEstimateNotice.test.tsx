import { carriedForwardLine, HERO, noticeLead } from "@flump/copy/selfAssessment";
import { DELTA_PANEL_COPY, section24CarriedForward } from "@repo/ui";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import { SCOTTISH_BANDS_NOTE } from "../../tax-labels";
import { TaxEstimateNotice } from "./TaxEstimateNotice";

const draw = (props: Parameters<typeof TaxEstimateNotice>[0]) =>
  render(
    <MemoryRouter>
      <TaxEstimateNotice {...props} />
    </MemoryRouter>,
  );

/** COPY-GUIDE 7.3 fixed wording, typed out here rather than read from the code under test. */
const UNVERIFIED_SENTENCE =
  "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them.";

describe("TaxEstimateNotice", () => {
  it("is the standard projection notice, led by the badge, with Guidance, not advice in view", () => {
    draw({ scottish: false, shareNotice: null });
    const notice = screen.getByRole("note", { name: "Guidance, not advice" });
    expect(notice.getAttribute("data-notice")).toBe("projection");
    // The badge leads; the short line is always visible, never hidden (owner, 19 Dec 2026, R6).
    expect(notice.textContent).toBe(
      "Unverified estimate Guidance, not advice. About these estimates",
    );
    expect(notice.textContent).not.toContain(UNVERIFIED_SENTENCE);
    expect(within(notice).getByRole("button", { name: "About these estimates" })).toBeTruthy();
  });

  it("opens only the tax sentence from the badge, word for word", () => {
    draw({ scottish: false, shareNotice: null });
    fireEvent.click(screen.getByRole("button", { name: "Unverified estimate" }));
    const popover = screen.getByTestId("tax-estimate-unverified-notice");
    expect(popover.textContent).toBe(UNVERIFIED_SENTENCE);
    expect(popover.textContent).not.toContain("Guidance, not advice.");
  });

  it("keeps the Scottish rates note and the share note in the lead", () => {
    draw({ scottish: true, shareNotice: "no-rental-property" });
    const notice = screen.getByRole("note", { name: "Guidance, not advice" });
    expect(notice.textContent).toContain(SCOTTISH_BANDS_NOTE);
    // The unit setup draws a router Link as its text.
    expect(screen.getByTestId("rental-share-notice").textContent).toBe(
      "Rental records are counted in full. Add the property in Accounts to set your share.",
    );
    expect(notice.textContent).toContain("Guidance, not advice.");
  });

  it("names the years when the share note is about other years' bills", () => {
    draw({ scottish: false, shareNotice: "no-rental-property", shareYears: ["2025/26"] });
    expect(screen.getByTestId("rental-share-notice").textContent).toBe(
      "Rental records for the 2025 to 2026 tax year are counted in full. Add the property in Accounts to set your share.",
    );
  });

  it("names a different share note without a link", () => {
    draw({ scottish: false, shareNotice: "shares-differ" });
    expect(screen.getByTestId("rental-share-notice").textContent).toBe(
      "Your rental properties have different shares. Link each rental record to its property so the right share is used.",
    );
  });
});

describe("the phone's copies of @repo/ui words", () => {
  it("match the words web shows", () => {
    expect(HERO.estimateLabel).toBe(DELTA_PANEL_COPY.unverifiedBadge);
    expect(noticeLead(false, null)).toBe(DELTA_PANEL_COPY.unverifiedBanner);
    expect(carriedForwardLine(1570)).toBe(section24CarriedForward("£1,570"));
  });
});
