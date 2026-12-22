// @vitest-environment node

import { PHONE, THEME_SWITCH } from "@flump/copy/settings";
import { ThemeToggle } from "@repo/ui";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

// The theme choice's names are written twice: in @repo/ui's ThemeToggle (web), which may not
// depend on @flump/copy, and in @flump/copy (the phone). This holds them to the same words.
const markup = renderToStaticMarkup(
  createElement(ThemeToggle, { preference: "system", onChange: () => {} }),
);

describe("the theme choice's names are the same on web and the phone", () => {
  it.each(["system", "light", "dark"] as const)("names %s", (value) => {
    expect(markup).toContain(`aria-label="${THEME_SWITCH[value]}"`);
    expect(markup).toContain(`data-testid="theme-toggle-${value}"`);
  });

  it("names the group", () => {
    expect(markup).toContain(`aria-label="${PHONE.themeTitle}"`);
  });
});
