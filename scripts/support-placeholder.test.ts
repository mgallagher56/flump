import { expect, test } from "bun:test";
import { SUPPORT_EMAIL } from "../apps/web/app/utils/support";
import { BUSINESS_DETAILS } from "../packages/business-details/src/index";
import { scanText } from "./lib/launch-placeholders";

// If SUPPORT_EMAIL is renamed to something the scanner misses, the launch guard would let a
// placeholder mailbox ship. Keep this in step with E24-T8.
test("the T1 launch placeholder scanner flags SUPPORT_EMAIL only while it is a placeholder", () => {
  const hits = scanText("build/client/app.js", `const m = "${SUPPORT_EMAIL}";`);
  expect(hits.length > 0).toBe(BUSINESS_DETAILS.supportEmail.isPlaceholder);
});

test("the T1 launch placeholder scanner flags the placeholder support mailbox", () => {
  const hits = scanText("build/client/app.js", `const m = "support@example.invalid";`);
  expect(hits.length).toBeGreaterThan(0);
});
