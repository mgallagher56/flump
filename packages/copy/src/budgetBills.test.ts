import { describe, expect, it } from "vite-plus/test";
import { DUE_MONTHS, ONE_OFF, oneOffPreview, oneOffProblemText } from "./budgetBills.js";

describe("the words for yearly and one-off bills", () => {
  it("names the entry in a form's title, or says what the form is for", () => {
    expect(DUE_MONTHS.title("Car insurance")).toBe("When Car insurance is paid");
    expect(DUE_MONTHS.title("")).toBe("When this entry is paid");
    expect(ONE_OFF.title("Boiler", false)).toBe("Boiler, once");
    expect(ONE_OFF.title("", false)).toBe("A cost that happens once");
    expect(ONE_OFF.title("", true)).toBe("Money in once");
  });

  it("says what a one-off does to the budget before it is saved", () => {
    expect(oneOffPreview(300, "2027-01", "2027-08")).toBe(
      "£300 a month counts from January 2027 to August 2027.",
    );
    expect(oneOffPreview(2400, "2027-08", "2027-08")).toBe("£2,400 counts in August 2027 only.");
  });

  it("says what is wrong with each field", () => {
    expect(oneOffProblemText("amount")).toBe("Enter an amount more than £0.");
    expect(oneOffProblemText("dueMonth")).toBe("Choose a month.");
    expect(oneOffProblemText("fromMonth")).toBe("Choose a month.");
    expect(oneOffProblemText("fromAfterDue")).toBe("This must be the month it is due or earlier.");
  });
});
