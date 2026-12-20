import { PROJECTION_NOTICE_TEXT } from "@repo/ui";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import { SCOTTISH_BANDS_NOTE } from "../../tax-labels";
import { TAX_UNVERIFIED_LEAD, TaxEstimateNotice } from "./TaxEstimateNotice";

const draw = (props: Parameters<typeof TaxEstimateNotice>[0]) =>
  render(
    <MemoryRouter>
      <TaxEstimateNotice {...props} />
    </MemoryRouter>,
  );

describe("TaxEstimateNotice", () => {
  it("shows only the short lead on the page, with the fixed sentences one tap away", () => {
    draw({ scottish: false, shareNotice: null });
    const notice = screen.getByRole("note", { name: "Unverified estimate" });
    // The visible words are the lead alone, not the caveat or "Guidance, not advice".
    expect(notice.textContent).toBe("Unverified estimate");
    fireEvent.click(screen.getByRole("button", { name: "About this estimate" }));
    const detail = document.getElementById("tax-estimate-notice-detail");
    // Both fixed sentences, word for word (COPY-GUIDE 7.3).
    expect(detail?.textContent).toContain(
      "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them.",
    );
    expect(detail?.textContent).toContain(TAX_UNVERIFIED_LEAD);
    expect(detail?.textContent).toContain(PROJECTION_NOTICE_TEXT);
    expect(detail?.textContent).toContain("Guidance, not advice.");
  });

  it("keeps the Scottish rates note and the share note in view", () => {
    draw({ scottish: true, shareNotice: "no-rental-property" });
    const notice = screen.getByRole("note", { name: "Unverified estimate" });
    expect(notice.textContent).toContain(SCOTTISH_BANDS_NOTE);
    // The unit setup draws a router Link as its text.
    expect(screen.getByTestId("rental-share-notice").textContent).toBe(
      "Rental records are counted in full. Add the property in Accounts to set your share.",
    );
    expect(notice.textContent).not.toContain("Guidance, not advice.");
  });

  it("names a different share note without a link", () => {
    draw({ scottish: false, shareNotice: "shares-differ" });
    expect(screen.getByTestId("rental-share-notice").textContent).toBe(
      "Your rental properties have different shares. Link each rental record to its property so the right share is used.",
    );
  });
});
