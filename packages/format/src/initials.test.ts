import { describe, expect, it } from "vite-plus/test";
import { getUserInitials, resolveUserInitials } from "./initials.js";

describe("getUserInitials", () => {
  it("returns initials from full names", () => {
    expect(getUserInitials("Marc Gallagher")).toBe("MG");
    expect(getUserInitials("John Doe")).toBe("JD");
    expect(getUserInitials("Alice Bob Charlie")).toBe("AC");
  });

  it("handles single-word names", () => {
    expect(getUserInitials("Marc")).toBe("MA");
    expect(getUserInitials("M")).toBe("M");
  });

  it("handles email addresses", () => {
    expect(getUserInitials("mg@example.invalid")).toBe("MG");
    expect(getUserInitials("john.doe@example.com")).toBe("JD");
    expect(getUserInitials("user@example.com")).toBe("US");
  });

  it("handles empty or whitespace strings", () => {
    expect(getUserInitials("")).toBe("U");
    expect(getUserInitials("   ")).toBe("U");
    expect(getUserInitials(null)).toBe("U");
    expect(getUserInitials(undefined)).toBe("U");
  });
});

describe("resolveUserInitials", () => {
  it("prioritizes the profile first and last name over the user object", () => {
    expect(
      resolveUserInitials({
        firstName: "Jane",
        lastName: "Doe",
        user: { email: "other@example.com" },
      }),
    ).toBe("JD");
  });

  it("falls back to user firstName and lastName", () => {
    expect(
      resolveUserInitials({
        user: { firstName: "Jane", lastName: "Smith" },
      }),
    ).toBe("JS");
  });

  it("falls back to user full name", () => {
    expect(
      resolveUserInitials({
        user: { name: "Bob Martin" },
      }),
    ).toBe("BM");
  });

  it("falls back to user email", () => {
    expect(
      resolveUserInitials({
        user: { email: "alice.jones@test.com" },
      }),
    ).toBe("AJ");
  });

  it("falls back to explicit firstName and lastName options", () => {
    expect(resolveUserInitials({ firstName: "Alice", lastName: "Smith" })).toBe("AS");
    expect(resolveUserInitials({ firstName: "Alice" })).toBe("AL");
    expect(resolveUserInitials({ lastName: "Smith" })).toBe("SM");
  });

  it("handles metadata and single names on user object", () => {
    expect(
      resolveUserInitials({
        user: { user_metadata: { first_name: "Tom", last_name: "Hanks" } },
      }),
    ).toBe("TH");
    expect(
      resolveUserInitials({
        user: { firstName: "Tom" },
      }),
    ).toBe("TO");
    expect(
      resolveUserInitials({
        user: { lastName: "Hanks" },
      }),
    ).toBe("HA");
    expect(
      resolveUserInitials({
        user: { user_metadata: { full_name: "Charlie Brown" } },
      }),
    ).toBe("CB");
  });

  it("falls back to U when no details exist", () => {
    expect(resolveUserInitials({ user: null })).toBe("U");
  });
});

describe("getUserInitials edge cases", () => {
  it("ignores separators at the start or end of a name", () => {
    expect(getUserInitials("marc_@example.com")).toBe("MA");
    expect(getUserInitials(".ada")).toBe("AD");
  });

  it("is U when the email has nothing before the @", () => {
    expect(getUserInitials("@example.com")).toBe("U");
  });
});

describe("resolveUserInitials skips names that are only spaces", () => {
  const user = { name: "Ada Lovelace", email: "grace.hopper@example.com" };

  it("skips a blank explicit first or last name", () => {
    expect(resolveUserInitials({ firstName: "  ", user })).toBe("AL");
    expect(resolveUserInitials({ lastName: "  ", user })).toBe("AL");
  });

  it("skips a blank first or last name on the user", () => {
    expect(resolveUserInitials({ user: { ...user, firstName: "  " } })).toBe("AL");
    expect(resolveUserInitials({ user: { ...user, lastName: "  " } })).toBe("AL");
  });

  it("skips a blank full name and uses the email", () => {
    expect(resolveUserInitials({ user: { ...user, name: "  " } })).toBe("GH");
  });
});
