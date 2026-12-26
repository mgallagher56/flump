/**
 * Document card pictures (STYLE-GUIDE 8.3, slice F3): tilted cards and paper documents with
 * sample content and an "Example" tag, redrawn from prototype 11's picture set as plain shape
 * lists (STYLE-GUIDE IL4).
 *
 * This file is pure data with no imports, so the web (`DocumentShapeList`, SVG) and the mobile app
 * (`react-native-svg`, slice S9b, through `@repo/ui/illustration-data`) draw the same list. Every
 * position is in a 300-wide grid (`DOCUMENT_GRID_WIDTH`); a picture is never drawn narrower than
 * `DOCUMENT_MIN_WIDTH` CSS pixels, so its smallest text (`DOCUMENT_MIN_TEXT`) never falls under
 * 12px. Colours are roles, mapped to semantic tokens in `documentRoleTokens`.
 */

/** The grid every document picture is drawn in. */
export const DOCUMENT_GRID_WIDTH = 300;
/** The narrowest a document picture is ever drawn, in CSS pixels. */
export const DOCUMENT_MIN_WIDTH = 280;
/** The smallest text size in the grid: 13 grid units is 12.1px at the narrowest width. */
export const DOCUMENT_MIN_TEXT = 13;

/** The "Example" tag: real text, never drawn as shapes. */
export const EXAMPLE_TAG = { text: "Example", width: 66, height: 22, size: 13 } as const;

/** What a card or a filled shape is made of. Each surface has the inks that clear AA on it. */
/** `mark` is a graphic-only fill (a seal): no text ever sits on it. */
export type DocumentSurface = "paper" | "charcoal" | "mint" | "soft" | "band" | "mark";
export type DocumentInk = "ink" | "inkSecondary" | "primary" | "onCharcoal" | "onBand";
export type DocumentFill = DocumentSurface | "line" | "primary" | "tag" | "markOnCharcoal";
export type DocumentStroke = "edge" | "rule" | "slot" | "primary" | "onBand" | "onCharcoal";

/**
 * The marketing home page's opt-in look (`palette="orb"` on the `Illustration` document variant):
 * prototype 11's colours on the few shapes F3 recoloured under rule MC1. A marked shape keeps its
 * default role everywhere else, so the apps never see these. Tokens are in
 * `documentOrbRoleTokens` (`Illustration.styles.ts`, the one file allowed the orb colours).
 * - `violet` and `rose`: a graphic fill or line (the pension mark and rule, the ticket's top band,
 *   the check-in tab's edge). No text sits on them.
 * - `teal`: a fill words sit on (the calendar band, the question bubble), with `onBand` ink.
 * - `violetTint` and `tealTint`: a piece's own fill (the not-found tabs), with `ink` text.
 */
export type DocumentOrbAccent = "violet" | "rose" | "teal" | "violetTint" | "tealTint";

/** Which look a document picture is drawn in: the apps' (default) or the opt-in orb colours. */
export type DocumentPalette = "app" | "orb";

/** The inks allowed on each orb accent that text sits on (checked in `Illustration.test.tsx`). */
export const documentOrbInksByAccent: Record<DocumentOrbAccent, ReadonlyArray<DocumentInk>> = {
  violet: [],
  rose: [],
  teal: ["onBand"],
  violetTint: ["ink", "inkSecondary"],
  tealTint: ["ink", "inkSecondary"],
};

/** Semantic token for each role. The web maps them in `documentClasses`; mobile reads its theme. */
export const documentRoleTokens = {
  surface: {
    paper: "material.paper.fill",
    charcoal: "surface.contrast",
    mint: "primary.subtle",
    soft: "primary.subtle",
    // Text sits on the band, so it is the text-bearing fill (ui-laws section 2), not `primary`.
    band: "primary.solid",
    mark: "primary",
  },
  ink: {
    ink: "text.primary",
    inkSecondary: "text.secondary",
    primary: "primary",
    onCharcoal: "text.onContrast",
    onBand: "primary.foreground",
  },
  // Any surface can also fill a plain shape (the calendar band's square-off corner).
  fill: {
    paper: "material.paper.fill",
    charcoal: "surface.contrast",
    mint: "primary.subtle",
    soft: "primary.subtle",
    band: "primary.solid",
    mark: "primary",
    line: "border",
    primary: "primary",
    tag: "surface.sunken",
    markOnCharcoal: "text.onContrast",
  },
  stroke: {
    edge: "material.paper.edge",
    rule: "border",
    slot: "border.strong",
    primary: "primary",
    onBand: "primary.foreground",
    onCharcoal: "text.onContrast",
  },
} as const;

/**
 * The effects a drawer needs beyond the roles, so the web and mobile draw them alike. The web's
 * Panda classes (`documentClasses`) hold the same numbers; `Illustration.test.tsx` checks them.
 */
export const documentEffects = {
  /** A soft drop under each piece: inset from its sides, moved down, blurred, faint. */
  shadow: {
    token: "surface.contrast",
    inset: 6,
    offsetY: 10,
    blur: 8,
    opacity: { light: 0.14, dark: 0.6 },
  },
  /** The "Example" tag: on paper a sunken pill with a hairline; on charcoal an outline only. */
  tag: {
    fill: "surface.sunken",
    edge: "border",
    ink: "text.secondary",
    onCharcoalInk: "text.onContrast",
    onCharcoalEdgeOpacity: 0.6,
  },
  /** The `onCharcoal` stroke (the chip's contact lines) is drawn at half strength. */
  onCharcoalStrokeOpacity: 0.5,
  /** Dashed lines: dash and gap, in grid units. */
  dash: [3, 3],
} as const;

/** The inks allowed on each surface (every pair is in `PASSING_PAIRS`, `@flump/tokens`). */
export const documentInksBySurface: Record<DocumentSurface, ReadonlyArray<DocumentInk>> = {
  paper: ["ink", "inkSecondary", "primary"],
  charcoal: ["onCharcoal"],
  mint: ["ink", "inkSecondary"],
  soft: ["ink", "inkSecondary"],
  band: ["onBand"],
  mark: [],
};

export interface DocumentText {
  kind: "text";
  x: number;
  /** Baseline of the first line. */
  y: number;
  /** One string per line: SVG text does not wrap. */
  lines: ReadonlyArray<string>;
  size: number;
  weight?: 400 | 500 | 600 | 700;
  ink: DocumentInk;
  anchor?: "start" | "middle" | "end";
  font?: "display" | "body";
  /** Figures: drawn with tabular numbers. */
  numeric?: boolean;
  lineHeight?: number;
}

/** The "Example" tag. `x` is its left edge (`anchor: "start"`) or right edge (`"end"`). */
export interface DocumentTag {
  kind: "tag";
  x: number;
  y: number;
  anchor: "start" | "end";
  tone: "paper" | "onCharcoal";
}

export interface DocumentRect {
  kind: "rect";
  x: number;
  y: number;
  width: number;
  height: number;
  rx?: number;
  fill?: DocumentFill;
  stroke?: DocumentStroke;
  dashed?: boolean;
  opacity?: number;
  /** Takes this orb colour under `palette="orb"` only. */
  orb?: DocumentOrbAccent;
}

export interface DocumentCircle {
  kind: "circle";
  cx: number;
  cy: number;
  r: number;
  fill: DocumentFill;
  opacity?: number;
  /** Takes this orb colour under `palette="orb"` only. */
  orb?: DocumentOrbAccent;
}

export interface DocumentPath {
  kind: "path";
  d: string;
  fill?: DocumentFill;
  stroke?: DocumentStroke;
  strokeWidth?: number;
  dashed?: boolean;
  opacity?: number;
  /** Takes this orb colour under `palette="orb"` only. */
  orb?: DocumentOrbAccent;
}

/** A card or a sheet of paper: its own surface, tilted about its centre, holding shapes. */
export interface DocumentPiece {
  kind: "piece";
  x: number;
  y: number;
  width: number;
  height: number;
  /** Degrees, about the piece's centre. Six at most. */
  rotate: number;
  surface: DocumentSurface;
  rx?: number;
  /** A soft drop shadow under the piece. */
  shadow?: boolean;
  /** A hairline edge (paper and soft pieces). */
  edge?: boolean;
  /** A torn, zig-zag bottom edge (receipts). */
  torn?: boolean;
  /** No body of its own: only its shapes are drawn (an empty, dashed space). */
  bare?: boolean;
  /** Its body takes this orb colour under `palette="orb"` only. */
  orb?: DocumentOrbAccent;
  shapes: ReadonlyArray<DocumentShape>;
}

export type DocumentShape =
  | DocumentText
  | DocumentTag
  | DocumentRect
  | DocumentCircle
  | DocumentPath
  | DocumentPiece;

/** A point in a picture's own grid: `DOCUMENT_GRID_WIDTH` wide, the picture's `height` tall. */
export interface DocumentPoint {
  readonly x: number;
  readonly y: number;
}

export interface DocumentPicture {
  /** Height in grid units; the width is always `DOCUMENT_GRID_WIDTH`. */
  height: number;
  /** What the picture shows, for stories and the image sheet. The picture itself is decorative. */
  subject: string;
  pieces: ReadonlyArray<DocumentPiece>;
  /**
   * Just under the middle of the picture's key figure (a slip's total), in the picture's grid,
   * with the piece's tilt applied. A note's arrow points here (the intro's example pictures), so
   * it points at the figure and not at the picture as a whole (owner, 20 December 2026).
   */
  focus?: DocumentPoint;
}

/* ---------------------------------------------------------------------------------------------
 * Builders. Pure functions, so mobile can call them too.
 * ------------------------------------------------------------------------------------------- */

/** The zig-zag along a receipt's torn bottom edge, in the piece's own grid. */
export function tornEdgePath(width: number, height: number, tooth = 8): string {
  const teeth = Math.max(1, Math.round(width / tooth));
  const step = width / teeth;
  let d = `M0 ${height}`;
  for (let i = 0; i < teeth; i++) {
    d += ` L${(i * step + step / 2).toFixed(1)} ${height + tooth / 2} L${((i + 1) * step).toFixed(1)} ${height}`;
  }
  return `${d} Z`;
}

const text = (
  x: number,
  y: number,
  line: string | ReadonlyArray<string>,
  size: number,
  ink: DocumentInk,
  options: Omit<DocumentText, "kind" | "x" | "y" | "lines" | "size" | "ink"> = {},
): DocumentText => ({
  kind: "text",
  x,
  y,
  lines: typeof line === "string" ? [line] : line,
  size,
  ink,
  ...options,
});

const title = (x: number, y: number, line: string | ReadonlyArray<string>, size = 16) =>
  text(x, y, line, size, "ink", { weight: 700, font: "display" });

const tag = (x: number, y: number, tone: DocumentTag["tone"] = "paper"): DocumentTag => ({
  kind: "tag",
  x,
  y,
  anchor: "end",
  tone,
});

const rule = (x1: number, x2: number, y: number): DocumentPath => ({
  kind: "path",
  d: `M${x1} ${y}H${x2}`,
  stroke: "rule",
  strokeWidth: 1,
  dashed: true,
});

interface Row {
  label: string;
  value: string;
  /** The total row: bold, larger figure, no rule under it. */
  total?: boolean;
  /** A tick before the label (a finished check-in). */
  tick?: boolean;
}

/**
 * Spacing inside illustration cards (owner, 2 Dec 2026: text close to the edges, elements close
 * together). Grid units, so about 1px at 300 wide (0.93 to 1.33px between the smallest and largest
 * size). Every picture keeps to these; `Illustration.test.tsx` checks the ones it can from the data.
 */
export const DOCUMENT_SPACING = {
  /** Cards and sheets: no text or tag closer than this to any edge, descenders included. */
  cardPadding: 20,
  /** Tabs, labels and chips: their sides; height 40 so a 14-unit line has 12 or more above and below. */
  tabPaddingX: 16,
  tabHeight: 40,
  /** Inner panels (the question and answer bubbles). */
  panelPadding: 16,
  /** The "Example" tag's top-right corner sits this far in from the card's top and right edges. */
  tagInset: 20,
  /** A 15 or 16-unit title's baseline, in line with the tag's words. */
  titleBaseline: 38,
  /** Title (or heading row) to the first thing under it; a tag to the title beside it. */
  afterTitle: 16,
  /** A mark (discs, chip, seal, tick) to any words. */
  markGap: 16,
  /** A big figure to the line under it. */
  figureGap: 8,
  /** Rows: baseline to baseline, the dashed rule 12 under each baseline; a label to its figure 16. */
  rowStep: 32,
  ruleOffset: 12,
  labelGap: 16,
  /** Columns: 24 between columns, the divider in the middle of the gap. */
  columnGap: 24,
  /** Lines of one block: line height at least 1.3 times the size. */
  lineHeight: 1.3,
  /** A piece laid over another stays this far from the lower piece's words. */
  overlapClear: 12,
} as const;

const S = DOCUMENT_SPACING;

/** A list of label and figure rows with dashed rules between them. */
function rows(
  x: number,
  right: number,
  top: number,
  list: ReadonlyArray<Row>,
  step: number = S.rowStep,
): Array<DocumentShape> {
  const out: Array<DocumentShape> = [];
  list.forEach((row, i) => {
    const y = top + i * step;
    // The tick is 16 wide; its label starts 10 after it.
    const labelX = row.tick ? x + 26 : x;
    if (row.tick) {
      out.push(
        { kind: "circle", cx: x + 8, cy: y - 5, r: 8, fill: "primary" },
        {
          kind: "path",
          d: `M${x + 4.5} ${y - 5}l2.5 2.5 4.5-5`,
          stroke: "onBand",
          strokeWidth: 2,
        },
      );
    }
    out.push(
      text(labelX, y, row.label, 14, "ink", { weight: row.total ? 600 : 400 }),
      text(right, y, row.value, row.total ? 17 : 14, "ink", {
        weight: row.total ? 700 : 600,
        anchor: "end",
        numeric: true,
        font: row.total ? "display" : "body",
      }),
    );
    if (i < list.length - 1) {
      out.push(rule(x, right, y + S.ruleOffset));
    }
  });
  return out;
}

const piece = (
  x: number,
  y: number,
  width: number,
  height: number,
  rotate: number,
  surface: DocumentSurface,
  shapes: ReadonlyArray<DocumentShape>,
  options: Partial<Pick<DocumentPiece, "rx" | "shadow" | "edge" | "torn" | "bare" | "orb">> = {},
): DocumentPiece => ({
  kind: "piece",
  x,
  y,
  width,
  height,
  rotate,
  surface,
  shadow: true,
  edge: surface === "paper" || surface === "soft" || surface === "mint",
  rx: surface === "charcoal" || surface === "mint" ? 14 : 6,
  ...options,
  shapes,
});

/** A blank sheet under the main one, for depth. */
const underSheet = (x: number, y: number, width: number, height: number, rotate: number) =>
  piece(x, y, width, height, rotate, "paper", []);

/** The chip on a savings card: a rounded square with its contact lines. */
const chip = (x: number, y: number): Array<DocumentShape> => [
  { kind: "rect", x, y, width: 28, height: 22, rx: 5, fill: "markOnCharcoal", opacity: 0.55 },
  {
    kind: "path",
    d: `M${x + 9.5} ${y}v22M${x + 18.5} ${y}v22M${x} ${y + 11}h28`,
    stroke: "onCharcoal",
    strokeWidth: 1,
  },
];

/** The two overlapping discs on a credit card: 34 wide, `x` is the left disc's centre. */
const discs = (x: number, y: number): Array<DocumentShape> => [
  { kind: "circle", cx: x, cy: y, r: 10, fill: "primary", opacity: 0.45 },
  { kind: "circle", cx: x + 14, cy: y, r: 10, fill: "primary", opacity: 0.3 },
];

/** A diagonal light across a card's face. */
const cardSheen = (width: number, height: number): DocumentPath => ({
  kind: "path",
  d: `M${width * 0.42} 0H${width * 0.62}L${width * 0.38} ${height}H${width * 0.18}Z`,
  fill: "markOnCharcoal",
  opacity: 0.07,
});

/** A card's big figure and the line under it: the line's baseline 23 above the bottom edge. */
const FIGURE_BASE = 47;
const META_BASE = 23;

/** A tab: one line of words, 40 high, an arrow on one side. */
function tab(
  x: number,
  y: number,
  label: string,
  wordsWidth: number,
  rotate: number,
  side: "back" | "next",
  orb: DocumentOrbAccent,
): DocumentPiece {
  const arrow = 13;
  const gap = 10;
  const width = S.tabPaddingX * 2 + arrow + gap + wordsWidth;
  const mid = S.tabHeight / 2;
  const shapes: Array<DocumentShape> =
    side === "back"
      ? [
          {
            kind: "path",
            d: `M${S.tabPaddingX + arrow} ${mid}H${S.tabPaddingX + 1}M${S.tabPaddingX + 6} ${mid - 6}l-6 6 6 6`,
            stroke: "primary",
            strokeWidth: 2,
          },
          text(S.tabPaddingX + arrow + gap, mid + 5, label, 14, "ink", {
            weight: 700,
            font: "display",
          }),
        ]
      : [
          text(S.tabPaddingX, mid + 5, label, 14, "ink", { weight: 700, font: "display" }),
          {
            kind: "path",
            d: `M${width - S.tabPaddingX - arrow} ${mid}H${width - S.tabPaddingX - 1}M${width - S.tabPaddingX - 6} ${mid - 6}l6 6-6 6`,
            stroke: "primary",
            strokeWidth: 2,
          },
        ];
  return piece(x, y, width, S.tabHeight, rotate, "soft", shapes, { rx: 8, orb });
}

/* ---------------------------------------------------------------------------------------------
 * Shared pieces.
 * ------------------------------------------------------------------------------------------- */

/** The savings card. The chip sits at the right of the figure, clear of the title and the words. */
function savingsCard(
  x: number,
  y: number,
  width: number,
  height: number,
  rotate: number,
): DocumentPiece {
  const P = S.cardPadding;
  return piece(x, y, width, height, rotate, "charcoal", [
    cardSheen(width, height),
    text(P, S.titleBaseline, "Cash and savings", 14, "onCharcoal", {
      weight: 600,
      font: "display",
    }),
    tag(width - S.tagInset, S.tagInset, "onCharcoal"),
    ...chip(width - P - 28, height - FIGURE_BASE - 22),
    text(P, height - FIGURE_BASE, "£5,000", 30, "onCharcoal", {
      weight: 700,
      font: "display",
      numeric: true,
    }),
    text(P, height - META_BASE, "3.5% AER", 13, "onCharcoal", { numeric: true }),
  ]);
}

/**
 * The credit card. The discs sit at the right of the figure; on a card with no figure (and so no
 * tag) they take the tag's place, top right.
 */
function creditCard(
  x: number,
  y: number,
  width: number,
  height: number,
  rotate: number,
  options: { figure?: boolean; meta?: string } = {},
): DocumentPiece {
  const P = S.cardPadding;
  const shapes: Array<DocumentShape> = [
    text(P, S.titleBaseline, "Credit card", 15, "ink", { weight: 600, font: "display" }),
  ];
  // A card with no figure carries no tag (STYLE-GUIDE 8.3).
  if (options.figure !== false) {
    shapes.push(
      tag(width - S.tagInset, S.tagInset),
      ...discs(width - P - 24, height - FIGURE_BASE - 11),
      text(P, height - FIGURE_BASE, "£1,200", 30, "ink", {
        weight: 700,
        font: "display",
        numeric: true,
      }),
      text(P, height - META_BASE, options.meta ?? "22.9% APR", 13, "inkSecondary", {
        numeric: true,
      }),
    );
  } else {
    shapes.push(...discs(width - P - 24, P + 11));
  }
  return piece(x, y, width, height, rotate, "mint", shapes);
}

/* ---------------------------------------------------------------------------------------------
 * The owner's picks (27 November 2026). Subjects are from the prototype's image sheet.
 * ------------------------------------------------------------------------------------------- */

export type DocumentScene =
  | "empty-accounts"
  | "empty-goals"
  | "empty-savings"
  | "empty-debt"
  | "empty-pension"
  | "check-in"
  | "check-in-done"
  | "onboarding"
  | "not-found"
  | "not-found-app"
  | "feature-accounts"
  | "feature-budget"
  | "feature-pay"
  | "feature-savings-pension"
  | "feature-debt"
  | "feature-ai-connection"
  | "security"
  | "nursery-bill"
  | "mortgage-overpayment";

const CHECK_ROWS = [
  { label: "Cash and savings", value: "£5,000" },
  { label: "Pension", value: "£21,000" },
  { label: "Credit card", value: "£1,200" },
] as const;

const P = S.cardPadding;
const T = S.titleBaseline;

/**
 * A point given in a piece's own grid, placed in the picture: moved by the piece's x and y and
 * turned by its tilt about its centre, as `DocumentShapeList` draws it.
 */
export function pointOnPiece(on: DocumentPiece, x: number, y: number): DocumentPoint {
  const cx = on.width / 2;
  const cy = on.height / 2;
  const turn = (on.rotate * Math.PI) / 180;
  const dx = x - cx;
  const dy = y - cy;
  return {
    x: on.x + cx + dx * Math.cos(turn) - dy * Math.sin(turn),
    y: on.y + cy + dx * Math.sin(turn) + dy * Math.cos(turn),
  };
}

/** A total's figure is drawn at 17 units; an average character is about 0.55 of that wide. */
const TOTAL_SIZE = 17;
const TOTAL_CHAR_WIDTH = TOTAL_SIZE * 0.55;
/** The arrow's tip sits this far under the total's baseline, clear of the figure. */
const FOCUS_BELOW_BASELINE = 6;

/**
 * Just under the middle of the total in a piece's `rows`: the figure is right-aligned at `right`,
 * on the total row's baseline.
 */
function totalFocus(
  on: DocumentPiece,
  right: number,
  top: number,
  list: ReadonlyArray<Row>,
): DocumentPoint {
  const index = list.findIndex((row) => row.total === true);
  const total = list[index];
  if (!total) {
    throw new Error("totalFocus needs a total row");
  }
  const baseline = top + index * S.rowStep;
  const halfWidth = (total.value.length * TOTAL_CHAR_WIDTH) / 2;
  return pointOnPiece(on, right - halfWidth, baseline + FOCUS_BELOW_BASELINE);
}

const BUDGET_ROWS: ReadonlyArray<Row> = [
  { label: "Comes in", value: "£2,277" },
  { label: "Goes out", value: "£1,970" },
  { label: "Left over", value: "£307", total: true },
];
const budgetSlip = piece(
  46,
  16,
  208,
  156,
  2,
  "paper",
  [
    title(P, T, "This month", 16),
    tag(208 - S.tagInset, S.tagInset),
    ...rows(P, 188, 70, BUDGET_ROWS),
  ],
  { torn: true },
);

/** An example amount. Both drawers write its symbol in the person's own currency. */
const amount = (figure: string) => `£${figure}`;

const PAYSLIP_ROWS: ReadonlyArray<Row> = [
  { label: "Salary a year", value: amount("35,000") },
  { label: "Gross this month", value: amount("2,917") },
  { label: "Net pay", value: amount("2,277"), total: true },
];
/** A slip with a tear line along its top, a title and three rows. */
const slip = (name: string, list: ReadonlyArray<Row>): DocumentPiece =>
  piece(26, 16, 248, 166, -1, "paper", [
    { kind: "path", d: "M20 14H228", stroke: "slot", strokeWidth: 1, dashed: true },
    title(P, 46, name, 16),
    tag(248 - S.tagInset, 30),
    ...rows(P, 228, 78, list),
  ]);
const payslip = slip("Payslip", PAYSLIP_ROWS);

const SAVINGS_ROWS: ReadonlyArray<Row> = [
  { label: "Cash and savings", value: "£5,000" },
  { label: "Pension", value: "£21,000" },
  { label: "Together", value: "£26,000", total: true },
];
const savingsStatement = piece(10, 14, 280, 160, -2, "paper", [
  title(P, T, "Savings and retirement", 14),
  tag(280 - S.tagInset, S.tagInset),
  ...rows(P, 260, 72, SAVINGS_ROWS),
]);

/** The "Where next?" card the not-found pictures share. */
const whereNext = () =>
  piece(70, 10, 180, 136, -2, "paper", [
    title(P, T, "Where next?", 16),
    { kind: "rect", x: P, y: 58, width: 140, height: 7, rx: 3.5, fill: "line" },
    { kind: "rect", x: P, y: 75, width: 108, height: 7, rx: 3.5, fill: "line" },
  ]);

export const documentDefinitions: Record<DocumentScene, DocumentPicture> = {
  /** A: stacked cards, nothing linked yet, a space for the next one. */
  "empty-accounts": {
    height: 286,
    subject: "Stacked cards with nothing linked yet",
    pieces: [
      piece(
        150,
        6,
        142,
        112,
        0,
        "paper",
        [
          {
            kind: "rect",
            x: 0,
            y: 0,
            width: 142,
            height: 112,
            rx: 12,
            stroke: "slot",
            dashed: true,
          },
        ],
        { bare: true },
      ),
      creditCard(88, 14, 204, 120, 4, { figure: false }),
      savingsCard(8, 96, 240, 128, -3),
      piece(
        176,
        238,
        116,
        S.tabHeight,
        0,
        "paper",
        [text(58, 25, "No bank login", 13, "ink", { weight: 600, anchor: "middle" })],
        { rx: 20 },
      ),
    ],
  },

  /** A: a blank "New goal" slip with a flag. No figures, so no tag. */
  "empty-goals": {
    height: 244,
    subject: "A blank goal slip with a flag",
    pieces: [
      piece(46, 44, 208, 186, -3, "paper", [
        { kind: "path", d: "M178 4V-40", stroke: "slot", strokeWidth: 2 },
        { kind: "path", d: "M178 -40l32 9-32 9z", fill: "primary" },
        title(P, T, "New goal"),
        text(P, 75, "Target", 14, "ink"),
        { kind: "rect", x: 78, y: 58, width: 110, height: 24, rx: 5, stroke: "slot", dashed: true },
        text(P, 111, "By", 14, "ink"),
        { kind: "rect", x: 78, y: 94, width: 110, height: 24, rx: 5, stroke: "slot", dashed: true },
        { kind: "rect", x: P, y: 134, width: 168, height: 6, rx: 3, fill: "line" },
        text(P, 162, "Not started yet", 13, "inkSecondary"),
      ]),
    ],
  },

  /** B: one savings statement card with its year as a line. */
  "empty-savings": {
    height: 230,
    subject: "A savings statement with its year as a line",
    pieces: [
      piece(26, 12, 248, 206, -2, "paper", [
        text(P, T, "Cash and savings", 15, "ink", { weight: 600, font: "display" }),
        tag(248 - S.tagInset, S.tagInset),
        text(P, 78, "£5,000", 28, "ink", { weight: 700, font: "display", numeric: true }),
        {
          kind: "path",
          d: "M20 126L64 120L106 114L148 106L172 112L228 100",
          stroke: "primary",
          strokeWidth: 2,
        },
        ...rows(P, 228, 152, [
          { label: "Interest", value: "3.5% AER" },
          { label: "Added each month", value: "£150" },
        ]),
      ]),
    ],
  },

  /** A: the credit card with a "Paying off" slip, the slip clear of the card's words. */
  "empty-debt": {
    height: 304,
    subject: "The credit card with a paying-off slip",
    pieces: [
      creditCard(8, 12, 204, 128, -4),
      piece(
        100,
        132,
        188,
        156,
        3,
        "paper",
        [
          title(P, T, "Paying off", 15),
          tag(188 - S.tagInset, S.tagInset),
          ...rows(P, 168, 70, [
            { label: "Nov 2026", value: "£6,000" },
            // More than a year ahead: a projection, so "~" (UX-GUIDELINES B9). The sample card
            // and loan at their minimums: about £929 + £3,021 = £3,950 after 14 months.
            { label: "Jan 2028", value: "~£4,000" },
            { label: "Jan 2030", value: "£0", total: true },
          ]),
        ],
        { torn: true },
      ),
    ],
  },

  /** A: a pension statement. */
  "empty-pension": {
    height: 228,
    subject: "A pension statement",
    pieces: [
      underSheet(70, 26, 214, 170, 4),
      piece(28, 12, 244, 202, -2, "paper", [
        { kind: "circle", cx: 30, cy: 30, r: 10, fill: "primary", orb: "violet" },
        { kind: "rect", x: 50, y: 21, width: 92, height: 5, rx: 2.5, fill: "line" },
        { kind: "rect", x: 50, y: 34, width: 62, height: 5, rx: 2.5, fill: "line" },
        tag(244 - S.tagInset, S.tagInset),
        { kind: "path", d: "M20 58H224", stroke: "primary", strokeWidth: 2, orb: "violet" },
        title(P, 84, "Pension statement", 15),
        ...rows(P, 224, 116, [
          { label: "Pot value", value: "£21,000", total: true },
          { label: "You pay in", value: "5% of salary" },
          // 35,000 x 5% / 12 = 145.83.
          { label: "Each month", value: "£145.83" },
        ]),
      ]),
    ],
  },

  /** B: a calendar page for 26 November with a "Check-in day" tab. A date, not a figure: no tag. */
  "check-in": {
    height: 228,
    subject: "A calendar page with a check-in day tab",
    pieces: [
      underSheet(112, 22, 142, 152, 5),
      piece(76, 14, 142, 164, -3, "paper", [
        {
          kind: "piece",
          x: 0,
          y: 0,
          width: 142,
          height: 44,
          rotate: 0,
          surface: "band",
          rx: 6,
          orb: "teal",
          shapes: [
            // Squares off the band's lower corners where it meets the page.
            { kind: "rect", x: 0, y: 30, width: 142, height: 14, fill: "band", orb: "teal" },
            text(71, 28, "November", 16, "onBand", {
              weight: 700,
              anchor: "middle",
              font: "display",
            }),
          ],
        },
        text(71, 108, "26", 52, "ink", {
          weight: 700,
          anchor: "middle",
          font: "display",
          numeric: true,
        }),
        text(71, 136, "Thursday", 13, "inkSecondary", { anchor: "middle" }),
      ]),
      piece(
        166,
        178,
        128,
        S.tabHeight,
        6,
        "paper",
        [
          { kind: "rect", x: 0, y: 0, width: 4, height: S.tabHeight, fill: "primary", orb: "rose" },
          text(20, 25, "Check-in day", 14, "ink", { weight: 700, font: "display" }),
        ],
        { rx: 4 },
      ),
    ],
  },

  /** A: the monthly check-in slip, ticked. */
  "check-in-done": {
    height: 222,
    subject: "The ticked monthly check-in slip",
    pieces: [
      underSheet(78, 22, 196, 164, 4),
      piece(20, 14, 260, 190, -2, "paper", [
        title(P, T, "Monthly check-in", 16),
        tag(260 - S.tagInset, S.tagInset),
        ...rows(
          P,
          240,
          72,
          CHECK_ROWS.map((row) => ({ ...row, tick: true })),
        ),
        text(P, 166, "Updated 26 November", 13, "inkSecondary"),
      ]),
    ],
  },

  /**
   * B: the "Getting started" ticket in three parts: three 66-wide columns 24 apart with the dashed
   * dividers in the middle of each gap, and the three rows (number, label, detail) level across.
   */
  onboarding: {
    height: 216,
    subject: "A getting started ticket in three parts",
    pieces: [
      piece(8, 20, 284, 176, -2, "paper", [
        {
          kind: "path",
          d: "M0 6a6 6 0 0 1 6-6H278a6 6 0 0 1 6 6V7H0Z",
          fill: "primary",
          orb: "violet",
        },
        title(P, 40, "Getting started", 16),
        // The band is the top edge here: the tag sits 16 under it and 20 from the right.
        tag(284 - S.tagInset, 24),
        {
          kind: "path",
          d: "M98 62V156M188 62V156",
          stroke: "slot",
          strokeWidth: 1.5,
          dashed: true,
        },
        text(20, 78, "1", 24, "primary", { weight: 700, font: "display", numeric: true }),
        text(20, 98, ["Ballpark", "figures"], 14, "ink", { weight: 700, lineHeight: 18 }),
        text(20, 137, "£2,277 in", 13, "inkSecondary", { numeric: true }),
        text(110, 78, "2", 24, "primary", { weight: 700, font: "display", numeric: true }),
        text(110, 98, ["Your", "picture"], 14, "ink", { weight: 700, lineHeight: 18 }),
        text(110, 137, ["£40,000", "net worth"], 13, "inkSecondary", {
          numeric: true,
          lineHeight: 17,
        }),
        text(200, 78, "3", 24, "primary", { weight: 700, font: "display", numeric: true }),
        text(200, 98, "Check in", 14, "ink", { weight: 700 }),
        text(200, 137, ["Once a", "month"], 13, "inkSecondary", { lineHeight: 17 }),
      ]),
    ],
  },

  /** B: a "Where next?" card with two direction tabs. No figures, so no tag. */
  "not-found": {
    height: 222,
    subject: "A card with two direction tabs",
    pieces: [
      whereNext(),
      tab(4, 172, "Flump features", 102, -4, "back", "violetTint"),
      tab(162, 116, "Home page", 78, 4, "next", "tealTint"),
    ],
  },

  "not-found-app": {
    height: 214,
    subject: "A card with two direction tabs named after app pages",
    pieces: [
      whereNext(),
      tab(12, 164, "Home", 40, -4, "back", "violetTint"),
      tab(166, 154, "Accounts", 66, 4, "next", "tealTint"),
    ],
  },

  "nursery-bill": {
    height: 200,
    subject: "A nursery bill less Tax-Free Childcare",
    pieces: [
      slip("Nursery bill", [
        { label: "Cost a month", value: amount("600") },
        // Tax-Free Childcare adds £2 for every £8 paid: £480 paid in brings £120.
        { label: "Tax-Free Childcare", value: `−${amount("120")}` },
        { label: "You pay", value: amount("480"), total: true },
      ]),
    ],
  },

  "mortgage-overpayment": {
    height: 200,
    subject: "A mortgage with an extra payment each month",
    pieces: [
      slip("Mortgage", [
        { label: "Balance left", value: amount("180,000") },
        { label: "Interest rate", value: "4.5%" },
        { label: "Extra a month", value: amount("100"), total: true },
      ]),
    ],
  },

  /* -------------------------------------------------------------------------------------------
   * Feature tiles: one small piece per area, as drawn.
   * ----------------------------------------------------------------------------------------- */

  "feature-accounts": {
    height: 200,
    subject: "A cash and savings card",
    pieces: [savingsCard(16, 14, 268, 168, -2)],
  },

  "feature-budget": {
    height: 200,
    subject: "This month's budget slip",
    pieces: [budgetSlip],
    focus: totalFocus(budgetSlip, 188, 70, BUDGET_ROWS),
  },

  "feature-pay": {
    height: 200,
    subject: "A payslip",
    pieces: [payslip],
    focus: totalFocus(payslip, 228, 78, PAYSLIP_ROWS),
  },

  /** Option B: one statement, cash and savings, pension, together. */
  "feature-savings-pension": {
    height: 200,
    subject: "One statement: cash and savings, pension, together",
    pieces: [underSheet(60, 26, 222, 146, 4), savingsStatement],
    focus: totalFocus(savingsStatement, 260, 72, SAVINGS_ROWS),
  },

  "feature-debt": {
    height: 200,
    subject: "A credit card",
    pieces: [creditCard(16, 14, 268, 168, -2, { meta: "22.9% APR, £40 a month" })],
  },

  "feature-ai-connection": {
    height: 282,
    subject: "A question about your figures and its answer",
    pieces: [
      piece(24, 10, 252, 258, -2, "paper", [
        text(P, T, ["Ask about your", "figures"], 16, "ink", {
          weight: 700,
          font: "display",
          lineHeight: 21,
        }),
        tag(252 - S.tagInset, S.tagInset),
        {
          kind: "piece",
          x: 40,
          y: 82,
          width: 192,
          height: 80,
          rotate: 0,
          surface: "band",
          rx: 12,
          orb: "teal",
          shapes: [
            text(96, 26, ["How long would my", "savings cover the", "essentials?"], 13, "onBand", {
              weight: 600,
              anchor: "middle",
              lineHeight: 17,
            }),
          ],
        },
        {
          kind: "piece",
          x: P,
          y: 174,
          width: 192,
          height: 64,
          rotate: 0,
          surface: "soft",
          rx: 12,
          shapes: [
            // 5,000 / 1,570 = 3.18, stored 3.2, shown to the nearest half month as "About 3
            // months" (the engine's breathingRoomValue wording; this file has no imports).
            text(96, 26, ["About 3 months,", "from your saved figures."], 13, "ink", {
              weight: 600,
              anchor: "middle",
              numeric: true,
              lineHeight: 17,
            }),
          ],
        },
      ]),
    ],
  },

  /** The security card: what Flump can and cannot do, with a seal. No figures, so no tag. */
  security: {
    height: 212,
    subject: "A card that says what Flump can and cannot do",
    pieces: [
      piece(14, 26, 240, 176, 0, "paper", [
        { kind: "circle", cx: 31, cy: 32, r: 11, fill: "primary" },
        title(54, T, "Your figures", 16),
        { kind: "path", d: "M20 60H220", stroke: "primary", strokeWidth: 2 },
        ...rows(P, 220, 88, [
          { label: "Bank login", value: "Not needed" },
          { label: "Payments", value: "None" },
          { label: "Typed in by", value: "You", total: true },
        ]),
      ]),
      piece(
        224,
        4,
        64,
        64,
        0,
        "mark",
        [
          {
            kind: "path",
            d: "M32 15l13 5.5v9.5c0 8.3-5.5 15.1-13 18.5-7.5-3.4-13-10.2-13-18.5V20.5z",
            stroke: "onBand",
            strokeWidth: 2.5,
          },
          { kind: "path", d: "M26 32l4.5 4.5 8-8.5", stroke: "onBand", strokeWidth: 2.5 },
        ],
        { rx: 32 },
      ),
    ],
  },
};

/** The owner's nine picked scene pictures, in the flat scenes' order. */
export const documentSceneIds = [
  "empty-accounts",
  "empty-goals",
  "empty-savings",
  "empty-debt",
  "empty-pension",
  "check-in",
  "check-in-done",
  "onboarding",
  "not-found",
] as const satisfies ReadonlyArray<DocumentScene>;

/** The features tiles' pictures and the security card. */
export const documentExtraIds = [
  "feature-accounts",
  "feature-budget",
  "feature-pay",
  "feature-savings-pension",
  "feature-debt",
  "feature-ai-connection",
  "security",
] as const satisfies ReadonlyArray<DocumentScene>;

/** App-only pictures: a variant of a shared scene, and the phone's calculators page's two slips. */
export const documentAppIds = [
  "not-found-app",
  "nursery-bill",
  "mortgage-overpayment",
] as const satisfies ReadonlyArray<DocumentScene>;

export const documentScenes: ReadonlyArray<DocumentScene> = [
  ...documentSceneIds,
  ...documentExtraIds,
  ...documentAppIds,
];

/** Every shape in a picture, with the surface it sits on, depth first. */
export function walkDocument(
  picture: DocumentPicture,
): Array<{ shape: DocumentShape; surface: DocumentSurface; piece: DocumentPiece }> {
  const out: Array<{ shape: DocumentShape; surface: DocumentSurface; piece: DocumentPiece }> = [];
  const visit = (p: DocumentPiece) => {
    for (const shape of p.shapes) {
      out.push({ shape, surface: p.surface, piece: p });
      if (shape.kind === "piece") {
        visit(shape);
      }
    }
  };
  for (const p of picture.pieces) {
    visit(p);
  }
  return out;
}
