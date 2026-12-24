import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { SWITCHED_PAGES } from "../../utils/switchedPages";
import { HeroPicture } from "./HeroPicture";

const words = {
  GroupExpensesPage: ["Dinner", "£90.00", "£30.00"],
  SelfEmployedPage: ["Invoice 0042", "£800.00", "01:24:10", "Paid"],
  ForTwoPage: ["Rent", "Groceries", "£1,400"],
};

describe("HeroPicture", () => {
  it.each(SWITCHED_PAGES.map(({ page }) => page))(
    "draws %s with its example figures, tagged and hidden from a screen reader",
    (page) => {
      const { container } = render(<HeroPicture page={page} />);
      const picture = container.querySelector(`[data-hero-picture="${page}"]`);
      expect(picture?.getAttribute("aria-hidden")).toBe("true");
      expect(picture?.textContent).toContain("Example");
      for (const word of words[page]) {
        expect(picture?.textContent).toContain(word);
      }
    },
  );
});
