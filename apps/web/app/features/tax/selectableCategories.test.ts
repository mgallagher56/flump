import { describe, expect, it } from "vite-plus/test";
import { selectableCategories } from "./selectableCategories";

const ids = (...args: Parameters<typeof selectableCategories>) =>
  selectableCategories(...args).map((category) => category.id);

describe("selectableCategories", () => {
  it("offers no PAYE salary to a new record, and keeps it on a record saved as salary", () => {
    expect(ids("paye", "income")).not.toContain("paye_salary");
    expect(ids("paye", "income")).not.toHaveLength(0);
    expect(ids("paye", "income", "paye_salary")).toContain("paye_salary");
  });
});
