import { getCategoriesForSource } from "@flump/finance-engine/self-assessment";
import { CATEGORY_SHORT_LABEL, categoryShortLabel, recordTypeCounts } from "./selfAssessment";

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

const of = (income: number, expenses: number) => [
  ...Array.from({ length: income }, () => ({ type: "income" as const })),
  ...Array.from({ length: expenses }, () => ({ type: "expense" as const })),
];

describe("recordTypeCounts", () => {
  it("says what a group holds as web's heading does: income first, a type with none left out", () => {
    expect(recordTypeCounts(of(3, 1))).toBe("3 income, 1 expense");
    expect(recordTypeCounts(of(1, 5))).toBe("1 income, 5 expenses");
    expect(recordTypeCounts(of(2, 0))).toBe("2 income");
    expect(recordTypeCounts(of(0, 2))).toBe("2 expenses");
    expect(recordTypeCounts(of(1200, 0))).toBe("1,200 income");
  });
});
