import { getCategoriesForSource } from "@flump/finance-engine/self-assessment";
import { CATEGORY_SHORT_LABEL, categoryShortLabel } from "./selfAssessment";

describe("Self Assessment words", () => {
  it("every category the engine offers has a short name, so none falls back to the long one", () => {
    for (const source of ["self-employed", "rental", "savings", "paye"] as const) {
      for (const category of getCategoriesForSource(source)) {
        expect(Object.keys(CATEGORY_SHORT_LABEL)).toContain(category.id);
      }
    }
  });

  it("a category id no list holds reads as the engine's own name", () => {
    expect(categoryShortLabel({ id: "office_costs", name: "Long HMRC name" })).toBe(
      "Office, phone and internet",
    );
    expect(categoryShortLabel({ id: "consulting", name: "Consulting" })).toBe("Consulting");
  });
});
