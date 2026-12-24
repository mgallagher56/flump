import { describe, expect, it } from "vite-plus/test";
import { contactEmail, legalRuns } from "./legalDocument.js";

describe("legalRuns", () => {
  it("leaves plain words as one stretch", () => {
    expect(legalRuns("Plain words.")).toEqual([{ text: "Plain words." }]);
  });

  it("splits bold words and links out of the line, in order", () => {
    expect(legalRuns("**You** can read [our notice](/privacy#rights) today.")).toEqual([
      { text: "You", strong: true },
      { text: " can read " },
      { text: "our notice", link: "/privacy#rights" },
      { text: " today." },
    ]);
  });

  it("keeps a link inside bold words bold", () => {
    expect(legalRuns("**See [this](/terms)**")).toEqual([
      { text: "See ", strong: true },
      { text: "this", strong: true, link: "/terms" },
    ]);
  });

  it("brackets that are not a link stay as written", () => {
    expect(legalRuns("Tax [2026] (or later)")).toEqual([{ text: "Tax [2026] (or later)" }]);
  });

  it("the contact mailbox is a link that opens an email with its subject", () => {
    const [run] = legalRuns(contactEmail("My data"));
    expect(run?.link).toMatch(/^mailto:.+\?subject=My%20data$/);
    expect(run?.link).toContain(run?.text);
  });
});
