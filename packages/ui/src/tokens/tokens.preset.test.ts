// @vitest-environment node
/**
 * How `@repo/ui` wires the shared tokens (`@flump/tokens`) into Panda, ships fonts and draws card
 * edges. The token values themselves are tested in packages/tokens.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  densityRadii,
  densitySizes,
  densitySpacing,
  fontSizes,
  marketingDeviceColors,
  marketingDurations,
  marketingEasings,
  marketingPhoneShadow,
  motionKeyframes,
  pageSpacing,
  semanticTokens,
  textStyles,
} from "@flump/tokens";
import { describe, expect, it } from "vite-plus/test";
import flumpPreset, { appLookTheme, flumpMarketingPreset } from "../../panda.preset";

const extend = flumpPreset.theme.extend;

describe("E15 preset wiring", () => {
  it("passes the shared token objects through unchanged", () => {
    expect(extend.tokens.fontSizes).toBe(fontSizes);
    expect(extend.semanticTokens.radii).toBe(densityRadii.radii);
    expect(semanticTokens.radii).toBe(densityRadii.radii);
    expect(extend.tokens.spacing.page).toBe(pageSpacing.page);
  });

  it("registers the new token groups, textStyles and keyframes", () => {
    for (const group of [
      "lineHeights",
      "fontWeights",
      "letterSpacings",
      "durations",
      "easings",
      "zIndex",
      "sizes",
    ]) {
      expect(extend.tokens, group).toHaveProperty(group);
    }
    expect(extend.textStyles).toBe(textStyles);
    // The orbs' drift keyframes are the web app's look's own (appLookTheme), not the shared preset's.
    const { drift, driftCross, ...shared } = motionKeyframes;
    expect(extend.keyframes).toEqual(shared);
    expect(appLookTheme.keyframes).toEqual({ drift, driftCross });
    expect(extend.semanticTokens.sizes).toBe(densitySizes);
    expect(extend.semanticTokens.spacing).toBe(densitySpacing);
  });

  it("declares the compact density condition", () => {
    expect(flumpPreset.conditions.extend.compact).toBe("[data-density=compact] &");
  });

  // Generated output is gitignored; skipped when `bun run generate` has not run.
  const generatedTokens = new URL("../../styled-system/tokens/index.js", import.meta.url);
  it.skipIf(!existsSync(generatedTokens))("panda codegen emits primary.solid", () => {
    expect(readFileSync(generatedTokens, "utf8")).toContain('"colors.primary.solid"');
  });
});

describe("F2 marketing calm scale wiring (STYLE-GUIDE 11, UX-GUIDELINES M2)", () => {
  const root = path.resolve(__dirname, "../../../..");
  const config = (app: string) => readFileSync(path.join(root, app, "panda.config.ts"), "utf8");

  it("the marketing preset adds the calm scale under durations.marketing and easings.marketing", () => {
    const tokens = flumpMarketingPreset.theme.extend.tokens;
    expect(tokens.durations.marketing).toBe(marketingDurations);
    expect(tokens.easings.marketing).toBe(marketingEasings);
  });

  it("the marketing preset adds the phone's colours and shadow, and the shared preset does not", () => {
    const semantic = flumpMarketingPreset.theme.extend.semanticTokens;
    // Each carries the dark value for JavaScript off too (D30), as the shared tokens do.
    expect(semantic.colors.device.rim.value).toMatchObject({
      ...marketingDeviceColors.rim.value,
      _systemDark: marketingDeviceColors.rim.value._dark,
    });
    expect(semantic.shadows.phone.value).toMatchObject({
      ...marketingPhoneShadow.value,
      _systemDark: marketingPhoneShadow.value._dark,
    });
    expect(semanticTokens.colors).not.toHaveProperty("device");
    expect(semanticTokens.shadows).not.toHaveProperty("phone");
  });

  it("the shared preset carries no calm scale, so the web app never gets it", () => {
    expect(extend.tokens.durations).not.toHaveProperty("marketing");
    expect(extend.tokens.easings).not.toHaveProperty("marketing");
    // Only Storybook, which renders the marketing stories too, adds the marketing preset.
    expect(config("apps/web")).toMatch(
      /\.\.\.\(process\.env\.STORYBOOK === "true" \? \[flumpMarketingPreset\] : \[\]\)/,
    );
    expect(config("apps/web").match(/flumpMarketingPreset/g)).toHaveLength(2);
  });

  it("apps/marketing uses the marketing preset", () => {
    expect(config("apps/marketing")).toMatch(/presets:\s*\[[^\]]*flumpMarketingPreset/);
  });

  it("the web app's look stays out of the shared preset: no area inks, no appLook condition (G11)", () => {
    const preset: object = flumpPreset;
    expect("globalCss" in preset ? preset.globalCss : undefined).toBeUndefined();
    expect(flumpPreset.conditions.extend).not.toHaveProperty("appLook");
    // The page's area ink (`[data-area] { --area-ink }`) is the web app's own global CSS.
    expect(config("apps/web")).toMatch(/globalCss:\s*\{[^}]*\.\.\.areaInkGlobalCss/);
    expect(config("apps/marketing")).not.toContain("areaInk");
  });

  it("the orb sets and card materials reach every app through the shared semantic tokens", () => {
    expect(extend.semanticTokens.colors.orb.violetRose.core).toBeDefined();
    expect(extend.semanticTokens.colors.material.glass).toMatchObject({ fill: expect.anything() });
    expect(extend.semanticTokens.shadows.glass).toBeDefined();
  });
});

describe("E15 self-hosted fonts", () => {
  const root = path.resolve(__dirname, "../..");
  it("fonts.css imports the two variable fonts and is exported from the package", () => {
    const css = readFileSync(path.join(root, "src/fonts/fonts.css"), "utf8");
    for (const pkg of ["inter", "plus-jakarta-sans"]) {
      expect(css).toContain(`@fontsource-variable/${pkg}/wght.css`);
    }
    const pkgJson = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
    expect(pkgJson.exports["./fonts.css"]).toBe("./src/fonts/fonts.css");
    for (const dep of ["inter", "plus-jakarta-sans"]) {
      expect(pkgJson.dependencies[`@fontsource-variable/${dep}`]).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });
});

const read = (rel: string) => readFileSync(path.resolve(__dirname, "..", rel), "utf8");

describe("E16 light card separation", () => {
  it("Card, KpiCard, Table and CollapsibleDrawer draw their outer edge in border (border.DEFAULT)", () => {
    for (const rel of [
      "primitives/Card/Card.styles.ts",
      "primitives/KpiCard/KpiCard.styles.ts",
      "primitives/Table/Table.styles.ts",
      "primitives/CollapsibleDrawer/CollapsibleDrawer.styles.ts",
    ]) {
      // The first borderColor in each recipe is the outer container edge.
      const first = /borderColor:\s*"([^"]+)"/.exec(read(rel))?.[1];
      expect(first, rel).toBe("border");
    }
  });
});
