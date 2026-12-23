import { colors, semanticTokens } from "@flump/tokens";
import { contrast, PASSING_PAIRS } from "@flump/tokens/contrast";
import type { Theme } from "@flump/tokens/contrast";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { EmptyState } from "../../patterns/EmptyState/EmptyState";
import { Illustration } from "./Illustration";
import {
  DOCUMENT_GRID_WIDTH,
  DOCUMENT_MIN_TEXT,
  DOCUMENT_MIN_WIDTH,
  DOCUMENT_SPACING,
  documentAppIds,
  documentDefinitions,
  documentEffects,
  documentInksBySurface,
  documentOrbInksByAccent,
  documentRoleTokens,
  documentSceneIds,
  documentScenes,
  EXAMPLE_TAG,
  pointOnPiece,
  walkDocument,
} from "./Illustration.documents";
import type { DocumentOrbAccent, DocumentPiece, DocumentShape } from "./Illustration.documents";
import { illustrationScenes } from "./Illustration.scenes";
import { documentClasses, documentOrbClasses, documentOrbRoleTokens } from "./Illustration.styles";

describe("Illustration primitive", () => {
  it("offers all nine scenes from the shared shape definitions", () => {
    expect(illustrationScenes).toEqual([
      "empty-accounts",
      "empty-goals",
      "empty-savings",
      "empty-debt",
      "empty-pension",
      "check-in",
      "check-in-done",
      "onboarding",
      "not-found",
    ]);
  });

  it.each(illustrationScenes)("draws the %s scene as decorative, hidden artwork", (scene) => {
    const { container } = render(<Illustration id="art" scene={scene} />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("focusable")).toBe("false");
    expect(svg?.getAttribute("role")).toBe("presentation");
    expect(svg?.getAttribute("data-scene")).toBe(scene);
    expect(svg?.hasAttribute("data-scene-settle")).toBe(true);
    expect(svg?.getAttribute("data-testid")).toBe("art");
    expect(svg?.querySelectorAll("title, text")).toHaveLength(0);
    expect(svg?.querySelector('[data-scene-part="sun"]')).not.toBeNull();
    expect(svg?.children.length).toBeGreaterThan(3);
  });

  it("tags sprout shapes on scenes that grow a sprout", () => {
    for (const scene of ["empty-pension", "onboarding"] as const) {
      const { container } = render(<Illustration scene={scene} />);
      expect(container.querySelector('[data-scene-part="sprout"]')).not.toBeNull();
    }
  });

  it("never embeds a raw colour", () => {
    for (const scene of illustrationScenes) {
      const { container } = render(<Illustration scene={scene} />);
      const html = container.innerHTML;
      expect(html).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(html).not.toMatch(/fill="(?!none)/);
      expect(html).not.toMatch(/stroke="/);
    }
  });

  it("slots into EmptyState with the wrapper hidden from assistive technology", () => {
    const { container } = render(
      <EmptyState illustration={<Illustration scene="empty-accounts" />} title="No accounts yet" />,
    );
    expect(container.querySelector("#empty-state-illustration")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
    expect(container.querySelector('svg[data-scene="empty-accounts"]')).not.toBeNull();
  });

  it("marks sun and sprout parts with data-scene-part and supports data-scene-settle", () => {
    const { container } = render(<Illustration scene="onboarding" settle />);
    const svg = container.querySelector("svg");
    expect(svg?.hasAttribute("data-scene-settle")).toBe(true);
    expect(svg?.querySelector('[data-scene-part="sun"]')).not.toBeNull();
    expect(svg?.querySelector('[data-scene-part="sprout"]')).not.toBeNull();
  });

  it("drops data-scene-settle when settle is false", () => {
    const { container } = render(<Illustration scene="onboarding" settle={false} />);
    const svg = container.querySelector("svg");
    expect(svg?.hasAttribute("data-scene-settle")).toBe(false);
  });

  it.each([
    ["sm", "max-w_140px"],
    ["lg", "max-w_260px"],
    ["xl", "max-w_xs"],
  ] as const)("caps the %s size with %s", (size, maxWidthClass) => {
    const { container } = render(<Illustration scene="check-in" settle={false} size={size} />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain(maxWidthClass);
  });
});

/** Sample figures: an amount, a rate, or a length of time such as "10.2 months". */
const FIGURE = /£|%|\d+(\.\d+)? months?/;

const texts = (shapes: ReadonlyArray<DocumentShape>) =>
  shapes.flatMap((shape): Array<string> =>
    shape.kind === "text"
      ? [...shape.lines]
      : shape.kind === "piece"
        ? texts(shape.shapes)
        : shape.kind === "tag"
          ? [EXAMPLE_TAG.text]
          : [],
  );

const hasTag = (piece: DocumentPiece): boolean =>
  piece.shapes.some((shape) => shape.kind === "tag" || (shape.kind === "piece" && hasTag(shape)));

const estimateTextWidth = (line: string, size: number, weight = 400): number => {
  let units = 0;
  for (const ch of line) {
    if ("iIl1.,:;|!' -".includes(ch)) {
      units += 0.28;
    } else if ("WMm%&@£".includes(ch)) {
      units += 0.7;
    } else {
      units += 0.52;
    }
  }
  return units * size * (weight >= 600 ? 1.04 : 1);
};

type Box = { left: number; right: number; top: number; bottom: number };
const textBox = (shape: Extract<DocumentShape, { kind: "text" }>): Box => {
  const ascent = shape.size * 0.72;
  const lastLine = shape.lines.at(-1) ?? "";
  const descent = /[gjpqy]/.test(lastLine) ? shape.size * 0.2 : 0;
  const lh = shape.lineHeight ?? Math.round(shape.size * DOCUMENT_SPACING.lineHeight);
  const width = Math.max(
    ...shape.lines.map((line) => estimateTextWidth(line, shape.size, shape.weight)),
  );
  const anchor = shape.anchor ?? "start";
  const left =
    anchor === "start" ? shape.x : anchor === "end" ? shape.x - width : shape.x - width / 2;
  return {
    left,
    right: left + width,
    top: shape.y - ascent,
    bottom: shape.y + (shape.lines.length - 1) * lh + descent,
  };
};

const tagBox = (shape: Extract<DocumentShape, { kind: "tag" }>): Box => ({
  left: shape.anchor === "end" ? shape.x - EXAMPLE_TAG.width : shape.x,
  right: shape.anchor === "end" ? shape.x : shape.x + EXAMPLE_TAG.width,
  top: shape.y,
  bottom: shape.y + EXAMPLE_TAG.height,
});

const boxGap = (a: Box, b: Box): number => {
  const dx = Math.max(0, a.left - b.right, b.left - a.right);
  const dy = Math.max(0, a.top - b.bottom, b.top - a.bottom);
  return Math.max(dx, dy);
};

describe("Illustration document pictures (STYLE-GUIDE 8.3)", () => {
  it("words the AI connection's breathing room as the app does, to the nearest half month", () => {
    // 5,000 saved / 1,570 essentials = 3.18, stored 3.2, nearest half month 3: "About 3 months".
    const lines = documentDefinitions["feature-ai-connection"].pieces.flatMap((p) => texts([p]));
    expect(lines).toContain("About 3 months,");
    expect(lines.join(" ")).not.toContain("3.2");
  });

  it("keeps the flat scenes as the default style", () => {
    const { container } = render(<Illustration scene="check-in" settle={false} />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("viewBox")).toBe("0 0 240 180");
    expect(svg?.hasAttribute("data-variant")).toBe(false);
    expect(svg?.querySelector("text")).toBeNull();
  });

  it("offers the owner's nine picks under the flat scenes' names, then the tiles, security and app scenes", () => {
    expect([...documentSceneIds]).toEqual(illustrationScenes);
    expect([...documentAppIds]).toEqual(["not-found-app", "nursery-bill", "mortgage-overpayment"]);
    expect(documentScenes).toEqual([
      ...illustrationScenes,
      "feature-accounts",
      "feature-budget",
      "feature-pay",
      "feature-savings-pension",
      "feature-debt",
      "feature-ai-connection",
      "security",
      "not-found-app",
      "nursery-bill",
      "mortgage-overpayment",
    ]);
  });

  it.each(documentScenes)("draws %s as decorative SVG in the 300-wide grid", (scene) => {
    const { container } = render(<Illustration id="doc" scene={scene} variant="document" />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("focusable")).toBe("false");
    expect(svg?.getAttribute("data-variant")).toBe("document");
    expect(svg?.getAttribute("data-scene")).toBe(scene);
    expect(svg?.getAttribute("viewBox")).toBe(`0 0 300 ${documentDefinitions[scene].height}`);
    // Still: no settle hook on a document picture.
    expect(svg?.hasAttribute("data-scene-settle")).toBe(false);
    // The words are real text, in order, exactly as the data lists them (a multi-line text draws
    // its lines as tspans inside one text element).
    const drawn = [...(svg?.querySelectorAll("text") ?? [])].map((t) => t.textContent);
    const listed = documentDefinitions[scene].pieces.flatMap(function flat(
      shape: DocumentShape,
    ): Array<string> {
      if (shape.kind === "piece") {
        return shape.shapes.flatMap(flat);
      }
      if (shape.kind === "text") {
        return [shape.lines.join("")];
      }
      if (shape.kind === "tag") {
        return [EXAMPLE_TAG.text];
      }
      return [];
    });
    expect(listed.length).toBeGreaterThan(0);
    expect(drawn).toEqual(listed);
  });

  it("draws the Example tag as real text, not shapes", () => {
    const { container } = render(<Illustration scene="empty-savings" variant="document" />);
    const tags = container.querySelectorAll("[data-doc-tag]");
    expect(tags).toHaveLength(1);
    const label = tags[0]?.querySelector("text");
    expect(label?.textContent).toBe("Example");
    expect(label?.getAttribute("font-size")).toBe("13");
  });

  it.each(documentScenes)(
    "tags the cards in %s that show a sample figure, and no others",
    (scene) => {
      for (const piece of documentDefinitions[scene].pieces) {
        const showsFigure = texts(piece.shapes).some((line) => FIGURE.test(line));
        // A tag exactly where a card shows a figure: never missing, never on a card without one.
        expect(hasTag(piece), `${scene}: piece at ${piece.x},${piece.y}`).toBe(showsFigure);
      }
    },
  );

  it("leaves the tag off the pictures that show no figure, as the owner picked them", () => {
    const untagged = documentScenes.filter(
      (scene) => !documentDefinitions[scene].pieces.some(hasTag),
    );
    expect(untagged).toEqual(["empty-goals", "check-in", "not-found", "security", "not-found-app"]);
  });

  it("keeps every word at 12px or more at the narrowest width", () => {
    // 13 grid units drawn at 280px of a 300 grid: 13 * 280 / 300 = 12.13px.
    expect(DOCUMENT_GRID_WIDTH).toBe(300);
    expect(DOCUMENT_MIN_WIDTH).toBe(280);
    expect(DOCUMENT_MIN_TEXT).toBe(13);
    expect((DOCUMENT_MIN_TEXT * DOCUMENT_MIN_WIDTH) / DOCUMENT_GRID_WIDTH).toBeGreaterThanOrEqual(
      12,
    );
    expect(EXAMPLE_TAG.size).toBeGreaterThanOrEqual(DOCUMENT_MIN_TEXT);
    for (const scene of documentScenes) {
      for (const { shape } of walkDocument(documentDefinitions[scene])) {
        if (shape.kind === "text") {
          expect(shape.size, `${scene}: ${shape.lines[0]}`).toBeGreaterThanOrEqual(13);
        }
      }
    }
  });

  it.each(["sm", "md", "lg", "xl"] as const)(
    "never draws a %s document picture narrower than 280px",
    (size) => {
      const { container } = render(
        <Illustration scene="onboarding" size={size} variant="document" />,
      );
      expect(container.querySelector("svg")?.getAttribute("class")).toContain("min-w_280px");
    },
  );

  it("puts only inks that clear AA on each surface, in both themes", () => {
    for (const scene of documentScenes) {
      for (const { shape, surface } of walkDocument(documentDefinitions[scene])) {
        if (shape.kind !== "text") {
          continue;
        }
        expect(
          documentInksBySurface[surface],
          `${scene}: ${shape.lines[0]} on ${surface}`,
        ).toContain(shape.ink);
      }
    }
    // Each allowed pair is a checked pair in @flump/tokens (tokens.a11y.test.ts runs them).
    for (const [surface, inks] of Object.entries(documentInksBySurface)) {
      for (const ink of inks) {
        const fg = documentRoleTokens.ink[ink];
        const bg = documentRoleTokens.surface[surface as keyof typeof documentRoleTokens.surface];
        const checked = PASSING_PAIRS.some(
          (pair) =>
            pair.fg === fg &&
            pair.bg === bg &&
            pair.min === 4.5 &&
            pair.themes.includes("light") &&
            pair.themes.includes("dark"),
        );
        expect(checked, `${fg} on ${bg}`).toBe(true);
      }
    }
    // The tag's own pairs: secondary text on the sunken pill, light text on the charcoal card.
    const both = (fg: string, bg: string) =>
      PASSING_PAIRS.some(
        (p) =>
          p.fg === fg &&
          p.bg === bg &&
          p.min === 4.5 &&
          p.themes.includes("light") &&
          p.themes.includes("dark"),
      );
    expect(both(documentEffects.tag.ink, documentEffects.tag.fill)).toBe(true);
    expect(both(documentEffects.tag.onCharcoalInk, "surface.contrast")).toBe(true);
  });

  it("uses no violet, rose or raw colour (STYLE-GUIDE MC1)", () => {
    const tokens = JSON.stringify(documentRoleTokens);
    expect(tokens).not.toMatch(/violet|rose|purple|pink|series4|series5|#/);
    for (const scene of documentScenes) {
      const { container } = render(<Illustration scene={scene} variant="document" />);
      expect(container.innerHTML).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(container.innerHTML).not.toMatch(/fill="(?!none)/);
      // The default look never reaches the opt-in orb colours.
      expect(container.innerHTML).not.toMatch(/orb\.|data-doc-orb|data-palette/);
    }
  });

  it("tilts no piece more than six degrees", () => {
    for (const scene of documentScenes) {
      for (const piece of documentDefinitions[scene].pieces) {
        expect(Math.abs(piece.rotate), scene).toBeLessThanOrEqual(6);
      }
    }
  });

  it("exposes DOCUMENT_SPACING constants and keeps every document card within G9 padding", () => {
    expect(DOCUMENT_SPACING).toEqual({
      cardPadding: 20,
      tabPaddingX: 16,
      tabHeight: 40,
      panelPadding: 16,
      tagInset: 20,
      titleBaseline: 38,
      afterTitle: 16,
      markGap: 16,
      figureGap: 8,
      rowStep: 32,
      ruleOffset: 12,
      labelGap: 16,
      columnGap: 24,
      lineHeight: 1.3,
      overlapClear: 12,
    });

    for (const scene of documentScenes) {
      const pic = documentDefinitions[scene];
      const checkPiece = (piece: DocumentPiece) => {
        if (piece.bare || piece.surface === "mark") {
          return;
        }

        if (piece.height === DOCUMENT_SPACING.tabHeight) {
          for (const shape of piece.shapes) {
            if (shape.kind !== "text") {
              continue;
            }
            const box = textBox(shape);
            expect(box.left, `${scene} tab ${shape.lines[0]} left`).toBeGreaterThanOrEqual(
              DOCUMENT_SPACING.tabPaddingX,
            );
            expect(box.right, `${scene} tab ${shape.lines[0]} right`).toBeLessThanOrEqual(
              piece.width - DOCUMENT_SPACING.tabPaddingX,
            );
            expect(box.top, `${scene} tab ${shape.lines[0]} top`).toBeGreaterThanOrEqual(12);
            expect(
              piece.height - box.bottom,
              `${scene} tab ${shape.lines[0]} bottom`,
            ).toBeGreaterThanOrEqual(12);
          }
          return;
        }

        const edgePad =
          piece.surface === "soft" || piece.surface === "band"
            ? DOCUMENT_SPACING.panelPadding
            : DOCUMENT_SPACING.cardPadding;

        const itemBoxes: Array<{ label: string; box: Box }> = [];
        for (const shape of piece.shapes) {
          if (shape.kind === "piece") {
            checkPiece(shape);
            const innerBox: Box = {
              left: shape.x,
              right: shape.x + shape.width,
              top: shape.y,
              bottom: shape.y + shape.height,
            };
            itemBoxes.push({ label: shape.surface, box: innerBox });
            continue;
          }
          if (shape.kind === "tag") {
            expect(shape.x, `${scene} tag x`).toBe(piece.width - DOCUMENT_SPACING.tagInset);
            expect(shape.y, `${scene} tag top`).toBeGreaterThanOrEqual(DOCUMENT_SPACING.tagInset);
            expect(shape.y + EXAMPLE_TAG.height, `${scene} tag bottom`).toBeLessThanOrEqual(
              piece.height - edgePad,
            );
            itemBoxes.push({ label: "Example", box: tagBox(shape) });
          }
          if (shape.kind === "text") {
            const box = textBox(shape);
            expect(box.left, `${scene}: ${shape.lines[0]} left`).toBeGreaterThanOrEqual(edgePad);
            expect(box.right, `${scene}: ${shape.lines[0]} right`).toBeLessThanOrEqual(
              piece.width - edgePad,
            );
            expect(box.top, `${scene}: ${shape.lines[0]} top`).toBeGreaterThanOrEqual(edgePad);
            if (shape.lines.length > 1 && shape.lineHeight !== undefined) {
              expect(
                shape.lineHeight,
                `${scene}: ${shape.lines[0]} lineHeight`,
              ).toBeGreaterThanOrEqual(Math.round(shape.size * DOCUMENT_SPACING.lineHeight));
            }
            expect(
              piece.height - box.bottom,
              `${scene}: ${shape.lines[0]} bottom`,
            ).toBeGreaterThanOrEqual(edgePad);
            itemBoxes.push({ label: shape.lines[0] ?? "", box });
          }
        }

        // Different items inside a piece stay at least figureGap (8) apart.
        for (let i = 0; i < itemBoxes.length; i++) {
          const first = itemBoxes[i];
          if (!first) {
            continue;
          }
          for (let j = i + 1; j < itemBoxes.length; j++) {
            const second = itemBoxes[j];
            if (!second) {
              continue;
            }
            expect(
              boxGap(first.box, second.box),
              `${scene}: ${first.label} vs ${second.label}`,
            ).toBeGreaterThanOrEqual(DOCUMENT_SPACING.figureGap);
          }
        }

        // Rows generated by rows() keep rowStep (32), ruleOffset (12) and labelGap (16).
        const startTexts = piece.shapes.filter(
          (s): s is Extract<DocumentShape, { kind: "text" }> =>
            s.kind === "text" && (s.anchor ?? "start") === "start",
        );
        const endTexts = piece.shapes.filter(
          (s): s is Extract<DocumentShape, { kind: "text" }> =>
            s.kind === "text" && s.anchor === "end",
        );
        const rowPairs = startTexts
          .map((labelShape) => ({
            label: labelShape,
            value: endTexts.find((endShape) => endShape.y === labelShape.y),
          }))
          .filter(
            (pair): pair is { label: typeof pair.label; value: NonNullable<typeof pair.value> } =>
              Boolean(pair.value),
          );
        for (let i = 0; i < rowPairs.length; i++) {
          const row = rowPairs[i];
          if (!row) {
            continue;
          }
          const gap = textBox(row.value).left - textBox(row.label).right;
          expect(gap, `${scene} row ${row.label.lines[0]} labelGap`).toBeGreaterThanOrEqual(
            DOCUMENT_SPACING.labelGap,
          );
          if (i < rowPairs.length - 1) {
            const nextRow = rowPairs[i + 1];
            if (!nextRow) {
              continue;
            }
            expect(nextRow.label.y - row.label.y, `${scene} rowStep`).toBe(
              DOCUMENT_SPACING.rowStep,
            );
            const hasRule = piece.shapes.some(
              (s) =>
                s.kind === "path" &&
                s.dashed &&
                s.d.includes(` ${row.label.y + DOCUMENT_SPACING.ruleOffset}H`),
            );
            expect(hasRule, `${scene} rule at ${row.label.y + DOCUMENT_SPACING.ruleOffset}`).toBe(
              true,
            );
          }
        }

        // Card marks (savings chip, credit-card discs) keep markGap (16) from words on their row.
        const chipRect = piece.shapes.find(
          (s): s is Extract<DocumentShape, { kind: "rect" }> =>
            s.kind === "rect" && s.fill === "markOnCharcoal",
        );
        if (chipRect) {
          const chipBox: Box = {
            left: chipRect.x,
            right: chipRect.x + chipRect.width,
            top: chipRect.y,
            bottom: chipRect.y + chipRect.height,
          };
          for (const item of itemBoxes) {
            expect(
              boxGap(chipBox, item.box),
              `${scene} chip vs ${item.label}`,
            ).toBeGreaterThanOrEqual(DOCUMENT_SPACING.markGap);
          }
        }
        const discCircles = piece.shapes.filter(
          (s): s is Extract<DocumentShape, { kind: "circle" }> =>
            s.kind === "circle" && s.fill === "primary" && s.r === 10 && s.opacity !== undefined,
        );
        if (discCircles.length > 0) {
          const discsBox: Box = {
            left: Math.min(...discCircles.map((c) => c.cx - c.r)),
            right: Math.max(...discCircles.map((c) => c.cx + c.r)),
            top: Math.min(...discCircles.map((c) => c.cy - c.r)),
            bottom: Math.max(...discCircles.map((c) => c.cy + c.r)),
          };
          for (const item of itemBoxes) {
            expect(
              boxGap(discsBox, item.box),
              `${scene} discs vs ${item.label}`,
            ).toBeGreaterThanOrEqual(DOCUMENT_SPACING.markGap);
          }
        }
      };

      for (let i = 0; i < pic.pieces.length; i++) {
        const lower = pic.pieces[i];
        if (!lower) {
          continue;
        }
        checkPiece(lower);
        if (lower.bare) {
          continue;
        }
        // Any overlying piece stays overlapClear (12) away from the lower piece's words.
        for (let j = i + 1; j < pic.pieces.length; j++) {
          const upper = pic.pieces[j];
          if (!upper || upper.bare) {
            continue;
          }
          const upperBox: Box = {
            left: upper.x,
            right: upper.x + upper.width,
            top: upper.y,
            bottom: upper.y + upper.height,
          };
          for (const shape of lower.shapes) {
            if (shape.kind !== "text" && shape.kind !== "tag") {
              continue;
            }
            const local = shape.kind === "text" ? textBox(shape) : tagBox(shape);
            const global: Box = {
              left: lower.x + local.left,
              right: lower.x + local.right,
              top: lower.y + local.top,
              bottom: lower.y + local.bottom,
            };
            expect(
              boxGap(global, upperBox),
              `${scene}: lower piece word vs upper piece`,
            ).toBeGreaterThanOrEqual(DOCUMENT_SPACING.overlapClear);
          }
        }
      }
    }
  });

  it("provides the still not-found-app variant whose tabs read Home and Accounts", () => {
    const { container } = render(
      <Illustration id="doc-404" scene="not-found-app" variant="document" />,
    );
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("data-scene")).toBe("not-found-app");
    expect(svg?.getAttribute("viewBox")).toBe("0 0 300 214");
    expect(svg?.hasAttribute("data-scene-settle")).toBe(false);
    expect(svg?.querySelectorAll("[data-doc-tag]")).toHaveLength(0);
    const textsDrawn = [...(svg?.querySelectorAll("text") ?? [])].map((t) => t.textContent);
    expect(textsDrawn).toEqual(["Where next?", "Home", "Accounts"]);
  });

  it("supports opt-in settle on document pictures while staying still by default", () => {
    const { container, rerender } = render(
      <Illustration scene="empty-accounts" variant="document" />,
    );
    expect(container.querySelector("svg")?.hasAttribute("data-scene-settle")).toBe(false);

    rerender(<Illustration scene="empty-accounts" settle variant="document" />);
    expect(container.querySelector("svg")?.getAttribute("data-scene-settle")).toBe("");

    rerender(<Illustration scene="empty-accounts" settle={false} variant="document" />);
    expect(container.querySelector("svg")?.hasAttribute("data-scene-settle")).toBe(false);
  });
});

describe("document picture effects are one set of numbers for web and mobile", () => {
  it("draws the shadow, the tags, the charcoal strokes and the dashes from documentEffects", () => {
    const { shadow, tag, onCharcoalStrokeOpacity, dash } = documentEffects;
    expect(documentClasses.shadow).toBe(
      `fill_${shadow.token} fill-opacity_${shadow.opacity.light} dark:fill-opacity_${shadow.opacity.dark} systemDark:fill-opacity_${shadow.opacity.dark} filter_blur(${shadow.blur}px)`,
    );
    expect(documentClasses.tagPaper).toBe(`fill_${tag.fill} stk_${tag.edge} stk-w_1`);
    expect(documentClasses.tagOnCharcoal).toBe(
      `fill_none stk_${tag.onCharcoalInk} stk-op_${tag.onCharcoalEdgeOpacity}`,
    );
    expect(documentClasses.stroke.onCharcoal).toBe(
      `stk_text.onContrast stk-op_${onCharcoalStrokeOpacity}`,
    );
    expect(documentClasses.dashed).toBe(`stk-dsh_${dash.join("_")}`);
  });

  it("insets and drops the shadow by the shared numbers", () => {
    const { container } = render(<Illustration scene="feature-pay" variant="document" />);
    const shadow = container.querySelector("[data-doc-shadow]");
    const piece = documentDefinitions["feature-pay"].pieces[0];
    expect(shadow?.getAttribute("x")).toBe(String(documentEffects.shadow.inset));
    expect(shadow?.getAttribute("y")).toBe(String(documentEffects.shadow.offsetY));
    expect(shadow?.getAttribute("width")).toBe(
      String((piece?.width ?? 0) - 2 * documentEffects.shadow.inset),
    );
  });
});

/* -------------------------------------------------------------------------------------------------
 * The opt-in orb look (`palette="orb"`, marketing home page only; STYLE-GUIDE 8.3, MK5).
 * ----------------------------------------------------------------------------------------------- */

const REF = /^\{(.+)\}$/;
const lookup = (root: unknown, path: ReadonlyArray<string>): unknown =>
  path.reduce<unknown>(
    (node, key) =>
      node !== null && typeof node === "object" && key in node
        ? (node as Record<string, unknown>)[key]
        : undefined,
    root,
  );
function resolveRaw(value: unknown, theme: Theme): string {
  if (typeof value === "string") {
    const ref = REF.exec(value)?.[1];
    if (!ref) {
      return value;
    }
    const path = ref.split(".");
    return resolveRaw(
      lookup({ colors }, path) ?? lookup({ colors: semanticTokens.colors }, path),
      theme,
    );
  }
  if (value && typeof value === "object" && "value" in value) {
    return resolveRaw(value.value, theme);
  }
  if (value && typeof value === "object" && "base" in value) {
    const cond = value as { base: unknown; _dark?: unknown };
    return resolveRaw(theme === "dark" && cond._dark !== undefined ? cond._dark : cond.base, theme);
  }
  throw new Error(`Cannot resolve ${JSON.stringify(value)}`);
}
/** A semantic path ("primary" is primary.DEFAULT) to its colour in a theme. */
function resolveColor(path: string, theme: Theme): string {
  let node = lookup(semanticTokens.colors, path.split("."));
  if (node && typeof node === "object" && !("value" in node)) {
    node = (node as { DEFAULT?: unknown }).DEFAULT;
  }
  if (node === undefined) {
    throw new Error(`Unresolved token ${path}`);
  }
  return resolveRaw(node, theme);
}
const ratio = (fg: string, bg: string, theme: Theme) =>
  contrast(
    resolveColor(fg, theme),
    resolveColor(bg, theme),
    resolveColor("material.paper.fill", theme),
  );

/** Every marked shape in a picture, with what it marks and the text inside a marked piece. */
const marked = (scene: (typeof documentScenes)[number]) =>
  walkDocument(documentDefinitions[scene])
    .map(({ shape }) => shape)
    .concat(documentDefinitions[scene].pieces)
    .filter(
      (shape): shape is Exclude<DocumentShape, { kind: "text" | "tag" }> =>
        "orb" in shape && shape.orb !== undefined,
    );

describe('the opt-in orb look (palette="orb")', () => {
  it("marks only prototype 11's recoloured shapes", () => {
    const accents = Object.fromEntries(
      documentScenes
        .map((scene) => [scene, marked(scene).map((shape) => shape.orb)] as const)
        .filter(([, list]) => list.length > 0),
    );
    expect(accents).toEqual({
      "empty-pension": ["violet", "violet"],
      "check-in": ["teal", "teal", "rose"],
      onboarding: ["violet"],
      "not-found": ["violetTint", "tealTint"],
      "feature-ai-connection": ["teal"],
      "not-found-app": ["violetTint", "tealTint"],
    });
  });

  it.each(documentScenes)("draws %s with the same shapes and words as the default", (scene) => {
    const plain = render(<Illustration scene={scene} variant="document" />).container;
    const orb = render(<Illustration palette="orb" scene={scene} variant="document" />).container;
    const svg = orb.querySelector("svg");
    expect(svg?.getAttribute("data-palette")).toBe("orb");
    expect(svg?.querySelectorAll("*").length).toBe(
      plain.querySelector("svg")?.querySelectorAll("*").length,
    );
    expect(svg?.textContent).toBe(plain.textContent);
    expect(orb.innerHTML).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(svg?.querySelectorAll("[data-doc-orb]").length).toBe(marked(scene).length);
  });

  it("gives each marked shape its orb colour class, and only marked shapes", () => {
    const orbClasses = [
      ...Object.values(documentOrbClasses.fill),
      ...Object.values(documentOrbClasses.stroke),
    ];
    for (const scene of documentScenes) {
      const { container } = render(<Illustration palette="orb" scene={scene} variant="document" />);
      for (const el of container.querySelectorAll("rect, circle, path")) {
        const own = el.closest("[data-doc-orb]");
        const accent = (el.getAttribute("data-doc-orb") ??
          (el.hasAttribute("data-doc-body")
            ? own?.getAttribute("data-doc-orb")
            : null)) as DocumentOrbAccent | null;
        const cls = el.getAttribute("class") ?? "";
        if (accent) {
          expect(cls, `${scene}: ${accent}`).toMatch(documentOrbRoleTokens[accent]);
        } else {
          for (const orbClass of orbClasses) {
            expect(cls.split(" "), scene).not.toContain(orbClass);
          }
        }
      }
    }
  });

  it("is the only path to violet and rose in the document pictures (MK5)", () => {
    const violetRose = /violetRose|violet-rose|violet|rose|purple|pink|series4|series5/;
    // The default roles and the data never name them; only the opt-in token map does.
    expect(JSON.stringify(documentRoleTokens)).not.toMatch(violetRose);
    expect(JSON.stringify(documentDefinitions)).not.toMatch(/violetRose|purple|pink|series[45]/);
    expect(Object.values(documentOrbRoleTokens).filter((t) => violetRose.test(t))).toEqual([
      "orb.violetRose.core",
      "orb.violetRose.shade",
      "orb.violetRose.bubble",
    ]);
    for (const scene of documentScenes) {
      const plain = render(<Illustration scene={scene} variant="document" />).container.innerHTML;
      expect(plain, scene).not.toMatch(violetRose);
      const app = render(<Illustration palette="app" scene={scene} variant="document" />).container
        .innerHTML;
      expect(app, scene).toBe(plain);
    }
  });

  it("keeps every ink at 4.5:1 on its orb fill, and every orb mark at 3:1 on paper, in both themes", () => {
    for (const scene of documentScenes) {
      for (const shape of marked(scene)) {
        const accent = shape.orb as DocumentOrbAccent;
        const words =
          shape.kind === "piece"
            ? shape.shapes.filter(
                (s): s is Extract<DocumentShape, { kind: "text" }> => s.kind === "text",
              )
            : [];
        for (const word of words) {
          expect(documentOrbInksByAccent[accent], `${scene}: ${word.lines[0]}`).toContain(word.ink);
        }
      }
    }
    for (const theme of ["light", "dark"] as const) {
      for (const [accent, inks] of Object.entries(documentOrbInksByAccent)) {
        const bg = documentOrbRoleTokens[accent as DocumentOrbAccent];
        for (const ink of inks) {
          const fg = documentRoleTokens.ink[ink];
          expect(ratio(fg, bg, theme), `${fg} on ${bg} (${theme})`).toBeGreaterThanOrEqual(4.5);
        }
      }
      // The not-found tabs' arrows (primary lines) on the tints are graphics: 3:1.
      for (const tint of ["violetTint", "tealTint"] as const) {
        expect(ratio("primary", documentOrbRoleTokens[tint], theme)).toBeGreaterThanOrEqual(3);
      }
      // The violet and rose marks sit on paper: graphics, 3:1.
      for (const mark of ["violet", "rose"] as const) {
        expect(
          ratio(documentOrbRoleTokens[mark], "material.paper.fill", theme),
        ).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe("document picture focus (owner, 20 December 2026)", () => {
  it("places a point on a tilted piece as the piece is drawn", () => {
    // A 100 by 50 piece at (10, 20) turned 90 degrees: its centre is (60, 45); the local point
    // (100, 25) is 50 right of the centre, which a quarter turn carries to 50 below it: (60, 95).
    const on: DocumentPiece = {
      kind: "piece",
      x: 10,
      y: 20,
      width: 100,
      height: 50,
      rotate: 90,
      surface: "paper",
      shapes: [],
    };
    const point = pointOnPiece(on, 100, 25);
    expect(point.x).toBeCloseTo(60, 6);
    expect(point.y).toBeCloseTo(95, 6);
  });

  it("puts the budget slip's focus just under its left over figure", () => {
    // The slip: piece (46, 16), 208 by 156, turned 2 degrees; centre (104, 78) in its grid.
    // The total "£307" is the third row: baseline 70 + 2 x 32 = 134, right-aligned at 188.
    // Four characters at 17 x 0.55 = 9.35 each: 37.4 wide, so its middle is at 188 - 18.7 = 169.3;
    // the tip sits 6 under the baseline, y 140. From the centre: dx 65.3, dy 62.
    // x = 46 + 104 + 65.3 cos 2 - 62 sin 2 = 150 + 65.2602 - 2.1637 = 213.0965
    // y = 16 + 78 + 65.3 sin 2 + 62 cos 2 = 94 + 2.2789 + 61.9622 = 158.2411
    const focus = documentDefinitions["feature-budget"].focus;
    expect(focus?.x).toBeCloseTo(213.1, 1);
    expect(focus?.y).toBeCloseTo(158.24, 1);
  });

  it("gives every scene with a note's arrow a focus inside the picture", () => {
    for (const scene of ["feature-budget", "feature-pay", "feature-savings-pension"] as const) {
      const picture = documentDefinitions[scene];
      expect(picture.focus, scene).toBeDefined();
      expect(picture.focus?.x, scene).toBeGreaterThan(0);
      expect(picture.focus?.x, scene).toBeLessThan(DOCUMENT_GRID_WIDTH);
      expect(picture.focus?.y, scene).toBeGreaterThan(0);
      expect(picture.focus?.y, scene).toBeLessThan(picture.height);
    }
  });
});
