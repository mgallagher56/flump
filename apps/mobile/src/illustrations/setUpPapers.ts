import { DOCUMENT_GRID_WIDTH } from "@repo/ui/illustration-data";
import type { DocumentPicture, DocumentShape } from "@repo/ui/illustration-data";
import { formatWholePounds } from "../components/Money/Money";

export type SetUpPaperName = "answers" | "figures" | "check";
export type SetUpPaperPicture = Pick<DocumentPicture, "height" | "pieces">;

const MARGIN = 14;
const WIDTH = DOCUMENT_GRID_WIDTH - MARGIN * 2;

const FIGURE_ROWS = [
  ["Current account", "1,380", "1,420"],
  ["Easy access", "6,000", "6,250"],
  ["Cash ISA", "2,900", "3,000"],
  ["Credit card", "1,210", "1,140"],
  ["Rent", "850", "850"],
] as const;
const ROW = 32;
const SHEET_HEIGHT = ROW * (FIGURE_ROWS.length + 1);
const COLUMNS = [136, 204] as const;

const line = (d: string): DocumentShape => ({ kind: "path", d, stroke: "rule", strokeWidth: 1 });
const cell = (x: number, row: number, words: string, weight?: 600): DocumentShape => ({
  kind: "text",
  x,
  y: row * ROW + 21,
  lines: [words],
  size: 14,
  weight,
  ink: "ink",
  anchor: "end",
  numeric: true,
});

const ANSWERS = [
  ["Monthly rent", 850],
  ["Cash and savings", 5000],
] as const;
const ANSWER = 92;
const ANSWERS_HEIGHT = ANSWER * ANSWERS.length + 12;

const CHECKS = [
  ["Accounts", "5"],
  ["Balances", "120"],
  ["Budget", "14"],
] as const;
const CHECK_TOP = 60;
const CHECK_ROW = 46;
const CHECK_HEIGHT = CHECK_TOP + CHECK_ROW * CHECKS.length + 8;

const PAPER_HEIGHT: Readonly<Record<SetUpPaperName, number>> = {
  figures: SHEET_HEIGHT + 40,
  answers: ANSWERS_HEIGHT + 40,
  check: CHECK_HEIGHT + 40,
};

const DRAWN: Readonly<Record<SetUpPaperName, () => SetUpPaperPicture>> = {
  figures: () => ({
    height: PAPER_HEIGHT.figures,
    pieces: [
      {
        kind: "piece",
        x: MARGIN,
        y: 18,
        width: WIDTH,
        height: SHEET_HEIGHT,
        rotate: -3,
        surface: "paper",
        shadow: true,
        edge: true,
        shapes: [
          { kind: "rect", x: 1, y: 1, width: WIDTH - 2, height: ROW - 1, rx: 5, fill: "mint" },
          cell(COLUMNS[1] - 10, 0, "Nov", 600),
          cell(WIDTH - 10, 0, "Dec", 600),
          ...FIGURE_ROWS.flatMap(([name, before, now], index): Array<DocumentShape> => {
            const row = index + 1;
            return [
              line(`M0 ${row * ROW}H${WIDTH}`),
              {
                kind: "text",
                x: 10,
                y: row * ROW + 21,
                lines: [name],
                size: 14,
                ink: "ink",
              },
              cell(COLUMNS[1] - 10, row, before),
              cell(WIDTH - 10, row, now),
            ];
          }),
          ...COLUMNS.map((x) => line(`M${x} 0V${SHEET_HEIGHT}`)),
        ],
      },
    ],
  }),
  answers: () => ({
    height: PAPER_HEIGHT.answers,
    pieces: [
      {
        kind: "piece",
        x: MARGIN,
        y: 18,
        width: WIDTH,
        height: ANSWERS_HEIGHT,
        rotate: 3,
        surface: "paper",
        shadow: true,
        edge: true,
        rx: 10,
        shapes: ANSWERS.flatMap(([label, amount], index): Array<DocumentShape> => {
          const top = index * ANSWER;
          return [
            {
              kind: "text",
              x: 20,
              y: top + 32,
              lines: [label],
              size: 18,
              ink: "inkSecondary",
            },
            {
              kind: "rect",
              x: 20,
              y: top + 44,
              width: WIDTH - 40,
              height: 44,
              rx: 10,
              stroke: "slot",
            },
            {
              kind: "text",
              x: 36,
              y: top + 74,
              lines: [formatWholePounds(amount)],
              size: 22,
              weight: 600,
              ink: "ink",
              numeric: true,
            },
          ];
        }),
      },
    ],
  }),
  check: () => ({
    height: PAPER_HEIGHT.check,
    pieces: [
      {
        kind: "piece",
        x: MARGIN,
        y: 18,
        width: WIDTH,
        height: CHECK_HEIGHT,
        rotate: 3,
        surface: "paper",
        shadow: true,
        edge: true,
        shapes: [
          {
            kind: "text",
            x: 24,
            y: 42,
            lines: ["To check"],
            size: 26,
            weight: 600,
            ink: "ink",
          },
          ...CHECKS.flatMap(([label, count], index): Array<DocumentShape> => {
            const top = CHECK_TOP + index * CHECK_ROW;
            return [
              {
                kind: "path",
                d: `M24 ${top}H${WIDTH - 24}`,
                stroke: "slot",
                strokeWidth: 1,
                dashed: true,
              },
              {
                kind: "text",
                x: 24,
                y: top + 31,
                lines: [label],
                size: 22,
                ink: "inkSecondary",
              },
              {
                kind: "text",
                x: WIDTH - 24,
                y: top + 31,
                lines: [count],
                size: 22,
                weight: 600,
                ink: "ink",
                anchor: "end",
                numeric: true,
              },
            ];
          }),
        ],
      },
    ],
  }),
};

export const setUpPaper = (paper: SetUpPaperName): SetUpPaperPicture => DRAWN[paper]();

export const paperHeightAt = (paper: SetUpPaperName, width: number): number =>
  (PAPER_HEIGHT[paper] / DOCUMENT_GRID_WIDTH) * width;

export const paperWidthIn = (
  paper: SetUpPaperName,
  room: { readonly width: number; readonly height: number },
): number => Math.min(room.width, (room.height * DOCUMENT_GRID_WIDTH) / PAPER_HEIGHT[paper]);
