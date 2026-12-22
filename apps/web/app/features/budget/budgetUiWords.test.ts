// @vitest-environment node

import { readFileSync } from "node:fs";
import { DEBT_HELP, SCENARIO } from "@flump/copy/budget";
import {
  MONEYHELPER_DEBT_ADVICE_URL,
  PROJECTION_NOTICE_MORE_LABEL,
  PROJECTION_NOTICE_TEXT,
  SCENARIO_ANNOUNCEMENT_PREFIX,
  SCENARIO_HIDE_LABEL,
  SCENARIO_RESET_LABEL,
} from "@repo/ui";
import { describe, expect, it } from "vite-plus/test";

/**
 * `@flump/copy` may not depend on `@repo/ui`, so the phone's copies of the words web draws from
 * `@repo/ui` are tied to them here.
 */
const debtHelp = readFileSync(
  new URL("../../../../../packages/ui/src/patterns/DebtHelpLink/DebtHelpLink.tsx", import.meta.url),
  "utf8",
);

describe("the phone's budget words match @repo/ui's", () => {
  it("in the what-if zone", () => {
    expect(SCENARIO.reset).toBe(SCENARIO_RESET_LABEL);
    expect(SCENARIO.announcementPrefix).toBe(SCENARIO_ANNOUNCEMENT_PREFIX);
    expect(SCENARIO.hide).toBe(SCENARIO_HIDE_LABEL);
  });

  it("in the projection notice", () => {
    expect(SCENARIO.notice).toBe(PROJECTION_NOTICE_TEXT);
    expect(SCENARIO.noticeMore).toBe(PROJECTION_NOTICE_MORE_LABEL);
  });

  it("in the debt help line", () => {
    expect(DEBT_HELP.url).toBe(MONEYHELPER_DEBT_ADVICE_URL);
    expect(debtHelp).toContain(`${DEBT_HELP.lead}{" "}`);
    expect(debtHelp).toContain(`aria-label="${DEBT_HELP.label}"`);
    expect(debtHelp).toContain(`${DEBT_HELP.link}\n`);
  });
});
