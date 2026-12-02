/*
 * PROTOTYPE ONLY (app design prototypes branch, never merged): the bespoke stamp icon artwork,
 * round six sample (owner, 2 Dec 2026: "Redraw them now"). Twelve glyphs drawn for the stamp, not
 * library glyphs pressed into a seal.
 *
 * One source for every take and every platform: each glyph is plain SVG path data on a 24-unit
 * grid, so the chosen take can be extended to all 73 and exported to web (inline SVG or a sprite)
 * and native (react-native-svg takes the same paths, masks included).
 *
 * The grid
 *   - 24 x 24 units, live area 2 to 22 (two units clear on every side).
 *   - Keylines: circle radius 9 (centre 12, 12), square 18 (3 to 21), landscape 19 x 13.
 *   - Line form: one stroke weight, 2 units, round caps and round joins.
 *   - Corners: 2 units on outer corners, 1 unit on small inner corners; no sharp outer corner
 *     except where a point is the shape (a roof, a warning triangle, a leaf tip).
 *   - Solid form: the same outlines filled, inner detail cut out of the ink at the same weight
 *     (2 units, or 1.6 for fine detail), dots 2.5 units across.
 */

export type ArtTone = "teal" | "accent" | "sage" | "apricot" | "sky" | "neutral";

export interface IconArtwork {
  id: string;
  label: string;
  /** Where the sample icon stands in for its group. */
  use: "Navigation" | "Action" | "Status" | "Empty state";
  /** The area colour; debt is apricot, never rose. */
  tone: ArtTone;
  /** The library glyph used today, for the side-by-side comparison. */
  lucide: string;
  /** Line form: stroked paths, 2 units, round caps and joins. */
  line: string[];
  /** Solid form, for the inked rubber stamp. */
  solid: {
    /** Filled shapes. */
    fill: string[];
    /** Stroked ink at `inkWidth` (default 2), for stems and lids that are lines in any form. */
    ink?: string[];
    inkWidth?: number;
    /** Lines cut out of the ink at `cutWidth` (default 2). */
    cut?: string[];
    cutWidth?: number;
    /** Shapes cut out of the ink. */
    hole?: string[];
  };
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const polar = (r: number, deg: number): string => {
  const a = (deg * Math.PI) / 180;
  return `${r2(12 + r * Math.cos(a))} ${r2(12 + r * Math.sin(a))}`;
};

/** A settings cog: six teeth, flat-topped, on the radius-9 circle keyline. */
const cog = (outer = 9.2, body = 6.9): string => {
  const teeth = 6;
  let d = `M${polar(body, -90 - 19)}`;
  for (let i = 0; i < teeth; i++) {
    const c = -90 + i * (360 / teeth);
    d += `L${polar(outer, c - 11)}A${outer} ${outer} 0 0 1 ${polar(outer, c + 11)}`;
    d += `L${polar(body, c + 19)}A${body} ${body} 0 0 1 ${polar(body, c + 60 - 19)}`;
  }
  return `${d}Z`;
};

/** A circle as a path, so it can be filled, stroked or cut the same way as the rest. */
export const circle = (cx: number, cy: number, r: number): string =>
  `M${r2(cx - r)} ${cy}a${r} ${r} 0 1 0 ${r2(2 * r)} 0a${r} ${r} 0 1 0 ${r2(-2 * r)} 0Z`;

export const ICON_ARTWORK: readonly IconArtwork[] = [
  {
    id: "home",
    label: "Home",
    use: "Navigation",
    tone: "teal",
    lucide: "House",
    line: [
      "M3.5 10.5 12 3.5l8.5 7",
      "M5.5 9v10a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9",
      "M10 20.5V15h4v5.5",
    ],
    solid: {
      fill: [
        "M12 2.5l9.2 7.6a1 1 0 0 1-1.2 1.6l-.5-.4V19a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-7.7l-.5.4a1 1 0 0 1-1.2-1.6Z",
      ],
      hole: ["M10 21.2v-5.7a.5.5 0 0 1 .5-.5h3a.5.5 0 0 1 .5.5v5.7Z"],
    },
  },
  {
    id: "accounts",
    label: "Accounts",
    use: "Navigation",
    tone: "accent",
    lucide: "Landmark",
    // Three columns, not four: the fourth closes up at 16px.
    line: ["M3.5 8.5 12 4l8.5 4.5Z", "M7 11.5v6", "M12 11.5v6", "M17 11.5v6", "M3.5 20.5h17"],
    solid: {
      fill: [
        "M12 2.8l8.9 4.8a1 1 0 0 1-.5 1.9H3.6a1 1 0 0 1-.5-1.9Z",
        "M5.75 11h2.5v7h-2.5Z",
        "M10.75 11h2.5v7h-2.5Z",
        "M15.75 11h2.5v7h-2.5Z",
        "M3 19.25h18a1 1 0 0 1 1 1v.5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-.5a1 1 0 0 1 1-1Z",
      ],
      hole: [circle(12, 7, 1)],
    },
  },
  {
    id: "savings",
    label: "Savings",
    use: "Navigation",
    tone: "sage",
    lucide: "PiggyBank",
    // The hardest shape: a body, a snout, an ear, two legs and a coin slot in 20 units.
    line: [
      "M4.5 13a6.5 6.5 0 0 1 6.5-6.5h3a6.5 6.5 0 0 1 5.6 3.2l.9.1a1 1 0 0 1 1 1v3.4a1 1 0 0 1-1 1h-1.1a6.5 6.5 0 0 1-2.4 2.5v2.8h-2.5V19h-3.5v1.5H8.5v-2.3A6.5 6.5 0 0 1 4.5 13Z",
      "M8.6 7.2 8.3 3.8l3.2 2.4",
      "M10.5 10h3",
      "M16 11.25h.01",
    ],
    solid: {
      fill: [
        "M4.5 13a6.5 6.5 0 0 1 6.5-6.5h3a6.5 6.5 0 0 1 5.6 3.2l.9.1a1 1 0 0 1 1 1v3.4a1 1 0 0 1-1 1h-1.1a6.5 6.5 0 0 1-2.4 2.5v2.8h-2.5V19h-3.5v1.5H8.5v-2.3A6.5 6.5 0 0 1 4.5 13Z",
        "M8.2 7.6 7.8 3.6a.6.6 0 0 1 .95-.5l3.6 2.8Z",
      ],
      cut: ["M10.25 10h3.5"],
      cutWidth: 1.6,
      hole: [circle(16, 11.25, 1.2)],
    },
  },
  {
    id: "debt",
    label: "Cards and loans",
    use: "Navigation",
    tone: "apricot",
    lucide: "CreditCard",
    line: [
      "M4.5 5.5h15a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Z",
      "M2.5 10h19",
      "M6 14.5h3",
    ],
    solid: {
      fill: ["M4.5 4.5h15a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-15a3 3 0 0 1-3-3v-9a3 3 0 0 1 3-3Z"],
      cut: ["M1 9.75h22", "M5.75 14.75h3.5"],
    },
  },
  {
    id: "pension",
    label: "Pension",
    use: "Navigation",
    tone: "sky",
    lucide: "Sprout",
    line: [
      "M12 20.5V12",
      "M12 12c0-3.9-2.6-6.5-7.5-6.5 0 3.9 2.6 6.5 7.5 6.5Z",
      "M12 10c0-3.4 2.2-6 7.5-6 0 3.4-2.4 6-7.5 6Z",
      "M7 20.5h10",
    ],
    solid: {
      fill: [
        "M12.6 12.6c0-4.6-3.1-7.8-8.6-7.8a.6.6 0 0 0-.6.6c0 4.6 3.1 7.8 8.6 7.8Z",
        "M11.4 10.6c0-4 2.6-7.2 8.6-7.2a.6.6 0 0 1 .6.6c0 4-2.8 7.2-8.6 7.2Z",
      ],
      ink: ["M12 21v-9", "M6.5 21h11"],
      cut: ["M6.2 7.2 10.6 11", "M18.2 5.4 13.4 8.9"],
      cutWidth: 1.2,
    },
  },
  {
    id: "settings",
    label: "Settings",
    use: "Navigation",
    tone: "neutral",
    lucide: "Settings",
    // Six flat-topped teeth: Lucide's eight rounded teeth blur into a disc at 16px.
    line: [cog(), circle(12, 12, 2.8)],
    solid: { fill: [cog(9.6, 7.2)], hole: [circle(12, 12, 3)] },
  },
  {
    id: "add",
    label: "Add",
    use: "Action",
    tone: "neutral",
    lucide: "Plus",
    line: ["M12 5v14", "M5 12h14"],
    solid: { fill: [], ink: ["M12 4.5v15", "M4.5 12h15"], inkWidth: 3.4 },
  },
  {
    id: "delete",
    label: "Delete",
    use: "Action",
    tone: "neutral",
    lucide: "Trash2",
    line: [
      "M4 6.5h16",
      "M9 6.5v-2a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2",
      "M6 6.5l.9 12.6a1.5 1.5 0 0 0 1.5 1.4h7.2a1.5 1.5 0 0 0 1.5-1.4L18 6.5",
      "M10 10.5v6",
      "M14 10.5v6",
    ],
    solid: {
      fill: ["M5.5 8h13l-.95 11.2a1.8 1.8 0 0 1-1.8 1.65h-7.5a1.8 1.8 0 0 1-1.8-1.65Z"],
      ink: ["M3.5 5.25h17", "M9 5.25V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1.25"],
      cut: ["M10 11v5.5", "M14 11v5.5"],
      cutWidth: 1.6,
    },
  },
  {
    id: "info",
    label: "How it is worked out",
    use: "Status",
    tone: "neutral",
    lucide: "Info",
    line: [circle(12, 12, 9), "M12 11v5.5", "M12 7.75h.01"],
    solid: {
      fill: [circle(12, 12, 10)],
      cut: ["M12 11v5.5"],
      cutWidth: 2.2,
      hole: [circle(12, 7.6, 1.3)],
    },
  },
  {
    id: "attention",
    label: "Attention",
    use: "Status",
    tone: "neutral",
    lucide: "TriangleAlert",
    line: [
      "M10.3 4.2 2.9 17.5A2 2 0 0 0 4.6 20.5h14.8a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z",
      "M12 9.5v4",
      "M12 17h.01",
    ],
    solid: {
      fill: [
        "M10.1 3.3 1.9 17.9A2.4 2.4 0 0 0 4 21.4h16a2.4 2.4 0 0 0 2.1-3.5L13.9 3.3a2.2 2.2 0 0 0-3.8 0Z",
      ],
      cut: ["M12 9v4.5"],
      cutWidth: 2.2,
      hole: [circle(12, 17, 1.3)],
    },
  },
  {
    id: "done",
    label: "Done",
    use: "Status",
    tone: "neutral",
    lucide: "CircleCheck",
    line: [circle(12, 12, 9), "M8.5 12.25 11 14.75l4.75-5"],
    solid: { fill: [circle(12, 12, 10)], cut: ["M8 12.25 11 15.25l5-5.5"], cutWidth: 2.2 },
  },
  {
    id: "empty",
    label: "Nothing here yet",
    use: "Empty state",
    tone: "neutral",
    lucide: "Inbox",
    line: [
      "M5.4 5.6 2.5 13.5v4.5a2 2 0 0 0 2 2h15a2 2 0 0 0 2-2v-4.5l-2.9-7.9a2 2 0 0 0-1.9-1.3H7.3a2 2 0 0 0-1.9 1.3Z",
      "M2.5 13.5h5l1.5 2.5h6l1.5-2.5h5",
    ],
    solid: {
      fill: [
        "M4.5 5.2 1.6 13.2a2 2 0 0 0-.1.6V18a3 3 0 0 0 3 3h15a3 3 0 0 0 3-3v-4.2a2 2 0 0 0-.1-.6l-2.9-8a3 3 0 0 0-2.8-1.9H7.3a3 3 0 0 0-2.8 1.9Z",
      ],
      hole: ["M7.7 5.8h8.6l2.4 6.7h-3.3l-1.5 2.5h-3.8l-1.5-2.5H5.3Z"],
    },
  },
];

/** A seal's scalloped edge: 18 small lobes on radius 10.7, for the cut-out seal at 40px. */
export const scallopedSeal = (lobes = 18, r = 10.7, lobe = 2.1): string => {
  let d = `M${polar(r, -90)}`;
  for (let i = 1; i <= lobes; i++)
    d += `A${lobe} ${lobe} 0 0 1 ${polar(r, -90 + (i * 360) / lobes)}`;
  return `${d}Z`;
};

/**
 * Where the ink failed to take, for the inked stamp at 40px: fixed specks (seeded, so every
 * render and every export is the same), cut out of the ink as tiny circles. Pure vector.
 */
export const INK_SPECKS: readonly string[] = (() => {
  let s = 20261202;
  const rand = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out: string[] = [];
  for (let i = 0; i < 46; i++) {
    const x = 2.5 + rand() * 19;
    const y = 2.5 + rand() * 19;
    const r = 0.14 + rand() * 0.26;
    out.push(circle(r2(x), r2(y), r2(r)));
  }
  return out;
})();

/** The three takes on "stamped" when the glyph is drawn for it. */
export const ART_TAKES = [
  {
    id: "deboss",
    name: "A. Debossed line",
    note: "The line glyph pressed into a paper seal: a lit lower edge and a shadowed upper edge on every stroke, the ring pressed in at 24 and 40px. Closest to today, with the glyphs drawn for it.",
  },
  {
    id: "ink",
    name: "B. Inked rubber stamp",
    note: "A solid glyph as a rubber stamp leaves it: flat ink straight on the surface, detail cut out of the ink. At 24 and 40px a thin inked ring; at 40px a few specks where the ink did not take.",
  },
  {
    id: "seal",
    name: "C. Cut-out seal",
    note: "A disc of the area's ink with the line glyph cut out of it, so the surface shows through. A pressed inner ring at 24 and 40px and a scalloped seal edge at 40px.",
  },
] as const;

export type ArtTake = (typeof ART_TAKES)[number]["id"];
