// @vitest-environment node
import { describe, expect, test } from "vite-plus/test";
import { currentFooterRow } from "./currentFooterRow";

describe("currentFooterRow", () => {
  test.each([
    ["/app/settings", "", "settings"],
    ["/app/settings", "?tab=security", "settings"],
    ["/app/settings", "?tab=what-you-use", "whatYouUse"],
    ["/app/settings", "?tab=connect-ai", "connectAi"],
    ["/app/settings", "?tab=ai_connections", "connectAi"],
    ["/app/profile", "", "settings"],
    ["/app/settingsx", "", undefined],
    ["/tools", "", "tools"],
    ["/tools/mortgage-overpayment-vs-isa-calculator", "", "tools"],
    ["/learn", "", "learn"],
    ["/learn/reading-your-payslip", "", "learn"],
    ["/learn/help", "", "moneyHelp"],
    ["/learn/help-with-living-costs", "", "learn"],
    ["/learning", "", undefined],
    ["/app/mortgage", "", undefined],
    ["/app/budget", "", undefined],
    ["/toolsmith", "", undefined],
  ])("%s%s marks %s", (pathname, search, row) => {
    expect(currentFooterRow(pathname, search)).toBe(row);
  });
});
