import { TOOL_GROUPS } from "./toolGroups";
import { TOOL_ITEMS } from "./toolItems";

const slugs = TOOL_GROUPS.flatMap(({ lead, rest }) => [lead.slug, ...rest.map((t) => t.slug)]);

describe("TOOL_GROUPS", () => {
  it("holds every open tool once, and no closed one", () => {
    const open = TOOL_ITEMS.map(({ slug }) => slug);
    expect([...slugs].sort()).toEqual([...open].sort());
    expect(slugs).not.toContain("student-loan-or-pension-calculator");
  });

  it("ends with the £100,000 tool, which never leads a section", () => {
    expect(slugs.at(-1)).toBe("uk-100k-tax-trap-calculator");
    expect(TOOL_GROUPS.map(({ lead }) => lead.slug)).not.toContain("uk-100k-tax-trap-calculator");
  });

  it("never draws debt in rose", () => {
    expect(TOOL_GROUPS.find(({ key }) => key === "debt")?.lead.tint).toBe("violet");
  });
});
