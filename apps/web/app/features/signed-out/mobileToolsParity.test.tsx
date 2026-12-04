// @vitest-environment node

import { fileURLToPath } from "node:url";
import { webGlyphs } from "@flump/icons/web";
import { ICON_TILE_DOMAIN_TONE } from "@repo/ui";
import { TOOL_CATALOGUE } from "@repo/ui/tools";
import { TOOL_ICONS } from "@repo/ui/tools/icons";
import { describe, expect, it } from "vite-plus/test";

/**
 * The mobile app's Calculators list mirrors web's catalogue (E12 S14, plan 9.10f test 2). The app
 * keeps plain data (`apps/mobile/src/navigation/toolItems.ts`), since it does not depend on
 * `@repo/ui`; this test, run by web's suite so a web-only change fails at once, pins every field.
 * The mobile file sits outside this project, so it is loaded by path, as `mobileNavParity.test.tsx`.
 */
const MOBILE_NAV = new URL("../../../../mobile/src/navigation/", import.meta.url);

interface MobileTool {
  slug: string;
  title: string;
  description: string;
  domain: string;
  icon: string;
}
interface MobileTools {
  TOOL_ITEMS: ReadonlyArray<MobileTool>;
  TOOL_DOMAIN_TONE: Record<string, string>;
  findTool(slug: string): MobileTool | undefined;
  toolWebRoute(slug: string): string;
}

const load = async (): Promise<MobileTools> => {
  const tools: MobileTools = await import(
    /* @vite-ignore */ fileURLToPath(new URL("toolItems.ts", MOBILE_NAV))
  );
  return tools;
};

const pascalOf = (name: string) =>
  name.replaceAll(/(^|-)(\w)/g, (_m, _dash, c: string) => c.toUpperCase());

/** "graduation-cap" -> the GraduationCap stamp glyph (@flump/icons, named as the lucide glyph). */
const glyphOf = (name: string) =>
  Object.entries(webGlyphs).find(([glyph]) => glyph === pascalOf(name))?.[1];

describe("the mobile Calculators list mirrors TOOL_CATALOGUE", () => {
  it("has web's tools in web's order, with the same slug, title, description and domain", async () => {
    const { TOOL_ITEMS } = await load();
    expect(
      TOOL_ITEMS.map(({ slug, title, description, domain }) => ({
        slug,
        title,
        description,
        domain,
      })),
    ).toEqual(
      TOOL_CATALOGUE.map(({ slug, title, description, domain }) => ({
        slug,
        title,
        description,
        domain,
      })),
    );
  });

  it("draws each tool's icon with web's glyph", async () => {
    const { TOOL_ITEMS } = await load();
    TOOL_CATALOGUE.forEach((tool, i) => {
      const mobile = TOOL_ITEMS[i];
      expect([tool.slug, glyphOf(mobile?.icon ?? "")]).toEqual([tool.slug, TOOL_ICONS[tool.icon]]);
    });
  });

  it("colours each domain's tile as web's ICON_TILE_DOMAIN_TONE", async () => {
    const { TOOL_DOMAIN_TONE } = await load();
    for (const domain of new Set(TOOL_CATALOGUE.map((tool) => tool.domain))) {
      expect([domain, TOOL_DOMAIN_TONE[domain]]).toEqual([domain, ICON_TILE_DOMAIN_TONE[domain]]);
    }
    expect(Object.keys(TOOL_DOMAIN_TONE).sort()).toEqual(
      [...new Set(TOOL_CATALOGUE.map((tool) => tool.domain))].sort(),
    );
  });

  it("finds a tool by its slug, links its page on the website, and knows no other", async () => {
    const { findTool, toolWebRoute } = await load();
    for (const tool of TOOL_CATALOGUE) {
      expect(findTool(tool.slug)?.title).toBe(tool.title);
      expect(toolWebRoute(tool.slug)).toBe(`/tools/${tool.slug}`);
    }
    // An alias redirects on the web (TOOL_SLUG_ALIASES); the app has none (S14 scope).
    expect(findTool("mortgage-overpay-vs-isa")).toBeUndefined();
  });
});
