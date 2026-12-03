// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";

/** The value, or a clear failure when the test expected one. */
function defined<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error("expected a value");
  }
  return value;
}

/**
 * Grain page rule (G1; docs/design/app-redesign/PRODUCTION-PLAN.md W1). Every card in the app
 * names its grain, and a card that holds a headline figure takes the fainter `figure` tile, so the
 * speckle never sits at full strength behind a figure. KpiCard and HeroFigure carry the figure
 * tile themselves (their own tests). This scans the source, so it sees a figure written inside a
 * card's JSX, not one drawn by a child component.
 */

const REPO = path.resolve(__dirname, "../../../..");
const WEB_APP = path.join(REPO, "apps/web/app");
const UI_SRC = path.join(REPO, "packages/ui/src");

function sourceFiles(dir: string): Array<string> {
  const out: Array<string> = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "styled-system") {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...sourceFiles(full));
    } else if (/\.tsx$/.test(entry.name) && !/\.(test|stories)\.tsx$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/** Markers of a headline figure inside a card's JSX. */
const FIGURE = /<HeroFigure\b|<KpiCard\b|\bdata-figure=|\bdata-kpi-value\b/;
const OPEN = /<Card(?=[\s>/])/g;

/** The end of a JSX opening tag that starts at `from`: the index after its `>`, and if it closes itself. */
function openingTagEnd(src: string, from: number): { end: number; selfClosing: boolean } {
  let braces = 0;
  let quote: string | null = null;
  for (let i = from; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === quote) {
        quote = null;
      }
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      quote = c;
    } else if (c === "{") {
      braces++;
    } else if (c === "}") {
      braces--;
    } else if (c === ">" && braces === 0) {
      return { end: i + 1, selfClosing: src[i - 1] === "/" };
    }
  }
  throw new Error(`Unclosed <Card at ${from}`);
}

interface CardUse {
  line: number;
  tag: string;
  body: string;
}

/** Every `<Card` element in a source: its opening tag and its children's source. */
function cardsIn(src: string): Array<CardUse> {
  const out: Array<CardUse> = [];
  for (const m of src.matchAll(OPEN)) {
    const start = m.index ?? 0;
    const { end, selfClosing } = openingTagEnd(src, start);
    const tag = src.slice(start, end);
    let body = "";
    if (!selfClosing) {
      let depth = 1;
      const tokens = /<Card(?=[\s>/])|<\/Card>/g;
      tokens.lastIndex = end;
      let t: RegExpExecArray | null = tokens.exec(src);
      while (t) {
        if (t[0] === "</Card>") {
          depth--;
        } else if (!openingTagEnd(src, t.index).selfClosing) {
          depth++;
        }
        if (depth === 0) {
          body = src.slice(end, t.index);
          break;
        }
        t = tokens.exec(src);
      }
    }
    out.push({ line: src.slice(0, start).split("\n").length, tag, body });
  }
  return out;
}

const grainOf = (tag: string) => /\bgrain="(standard|figure|none)"/.exec(tag)?.[1] ?? null;

function scan(dir: string) {
  return sourceFiles(dir).flatMap((file) =>
    cardsIn(fs.readFileSync(file, "utf8")).map((card) => ({
      where: `${path.relative(REPO, file)}:${card.line}`,
      ...card,
    })),
  );
}

describe("Grain page rule", () => {
  it("reads opening tags, nesting and self-closing cards", () => {
    const src = [
      '<Card grain="standard" onClick={() => a > b}>',
      '  <Card grain="figure"><span data-figure="x">1</span></Card>',
      '  <Card grain="none" />',
      "</Card>",
    ].join("\n");
    const cards = cardsIn(src);
    expect(cards.map((c) => [c.line, grainOf(c.tag)])).toEqual([
      [1, "standard"],
      [2, "figure"],
      [3, "none"],
    ]);
    expect(defined(cards[0]).body).toContain('<Card grain="none" />');
    expect(defined(cards[1]).body).toBe('<span data-figure="x">1</span>');
    expect(defined(cards[2]).body).toBe("");
    expect(grainOf('<Card padding="lg">')).toBeNull();
  });

  it("flags a figure in a card that is not on the figure tile", () => {
    const card = defined(
      cardsIn('<Card grain="standard"><HeroFigure label="a" value={1} /></Card>')[0],
    );
    expect(FIGURE.test(card.body)).toBe(true);
    expect(grainOf(card.tag)).not.toBe("figure");
    const plain = defined(cardsIn('<Card grain="standard"><Money value={1} /></Card>')[0]);
    // A list amount (Money) is not a headline figure: list cards stay on the standard tile.
    expect(FIGURE.test(plain.body)).toBe(false);
  });

  it("every card in the web app names its grain", () => {
    const cards = scan(WEB_APP);
    expect(cards.length).toBeGreaterThanOrEqual(30);
    const missing = cards.filter((c) => grainOf(c.tag) === null).map((c) => c.where);
    expect(missing, 'Pass grain="standard" or grain="figure" (or "none" off the page)').toEqual([]);
  });

  it("a card holding a headline figure uses the figure tile", () => {
    const offenders = [...scan(WEB_APP), ...scan(UI_SRC)]
      .filter((c) => FIGURE.test(c.body) && grainOf(c.tag) !== "figure")
      .map((c) => c.where);
    expect(offenders).toEqual([]);
  });
});
