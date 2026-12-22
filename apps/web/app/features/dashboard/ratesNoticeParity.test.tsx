// @vitest-environment node

import { ratesNoticeSentence } from "@flump/copy/home";
import { TaxRatesStatusBanner } from "@repo/ui";
import type { TaxRatesStatusBannerProps } from "@repo/ui";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

// The rates notice is written twice: in @repo/ui's banner (web), which may not depend on
// @flump/copy, and in @flump/copy (the phone). This holds them to the same sentence.
describe("the rates notice is the same on web and the phone", () => {
  it.each([
    { calendarYear: "2027/28", ratesYear: "2027/28", isFallback: false, kind: "provisional" },
    { calendarYear: "2028/29", ratesYear: "2027/28", isFallback: true },
    { calendarYear: "2027/28", ratesYear: "2026/27", isFallback: false },
    { calendarYear: "2026/27", ratesYear: "2026/27", isFallback: false },
  ] satisfies Array<TaxRatesStatusBannerProps>)("for %j", (rates) => {
    const banner = renderToStaticMarkup(createElement(TaxRatesStatusBanner, rates));
    const web = /<span>([^<]*)<\/span>/.exec(banner)?.[1] ?? "";
    expect(ratesNoticeSentence(rates)).toBe(web);
  });
});
