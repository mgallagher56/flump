// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { nativeGlyphs } from "./native.generated.js";
import type { NativeGlyph } from "./native.generated.js";
import {
  AlertCircle,
  AlertTriangle,
  ChartLine,
  CircleAlert,
  Ellipsis,
  Home,
  House,
  LineChart,
  MoreHorizontal,
  TriangleAlert,
  webGlyphs,
} from "./web.generated.js";
import type { GlyphComponent } from "./web.generated.js";

const webByName: Record<string, GlyphComponent> = webGlyphs;
const entries = Object.entries(webByName);
/** Primary exports only: an alias is the same component under lucide's other name. */
const primaries = entries.filter(([name, glyph]) => glyph.displayName === name);
const natives: ReadonlyArray<NativeGlyph> = Object.values(nativeGlyphs);

describe("the generated web and native modules (G16)", () => {
  it("carry the same glyphs under the same names", () => {
    expect(primaries.map(([name]) => name).sort()).toEqual(natives.map((g) => g.lucide).sort());
    expect(primaries.length).toBe(84);
  });

  it("carry the same parts: role, path data and weight, in order", () => {
    const byName = new Map(natives.map((g) => [g.lucide, g]));
    for (const [name, glyph] of primaries) {
      const native = byName.get(name);
      expect(native, name).toBeDefined();
      const nativeParts = native?.parts.map((p) => [p.role, p.d, p.w ?? null]);
      expect(
        glyph.parts.map(([role, d, w]) => [role, d, w ?? null]),
        name,
      ).toEqual(nativeParts);
    }
  });

  it("export each alias as the very component it names", () => {
    expect(Home).toBe(House);
    expect(LineChart).toBe(ChartLine);
    expect(AlertCircle).toBe(CircleAlert);
    expect(AlertTriangle).toBe(TriangleAlert);
    expect(MoreHorizontal).toBe(Ellipsis);
    for (const [name, glyph] of entries) {
      expect(typeof glyph.displayName, name).toBe("string");
      expect(webByName[glyph.displayName ?? ""], name).toBe(glyph);
    }
  });
});
