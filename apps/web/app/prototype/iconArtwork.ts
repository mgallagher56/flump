/*
 * PROTOTYPE ONLY (app design prototypes branch, never merged): the bespoke stamp icon set, take B
 * "inked rubber stamp" (owner, 2 Dec 2026: "I like B"). All 73 glyphs the app uses.
 *
 * One source for every form and every platform. Each glyph is a list of parts on a 24-unit grid,
 * and both forms are drawn from the same parts:
 *
 *   part     line form            solid form (take B)
 *   body     stroked, 2 units     filled, plus a 2-unit stroke so the silhouette matches the line
 *   stem     stroked, 2 units     stroked in ink, 2.5 units (or its own weight)
 *   detail   stroked, 2 units     cut out of the ink, 1.75 units (or its own weight)
 *   hole     stroked, 2 units     cut out of the ink as a filled shape
 *   slash    stroked, 2 units     inked at 2.2 units over a 4.4-unit cut, so it stands clear
 *
 * The grid
 *   - 24 x 24 units, live area 2 to 22 (two units clear on every side).
 *   - Keylines: circle radius 9 (centre 12, 12), square 18 (3 to 21), landscape 19 x 13.
 *   - One stroke weight, 2 units, round caps and round joins.
 *   - Corners: 2 units on outer corners, 1 to 1.5 on small ones; a point only where the point is
 *     the shape (a roof, a warning triangle, a leaf tip, a pencil nib).
 *
 * `artSvg` draws any glyph in any variant as an SVG string: the sheet inlines it, and the prototype
 * screens use it as a CSS mask, so the screens and the sheet cannot drift apart. The same path data
 * exports to native (react-native-svg takes paths and masks as they are).
 */

export type ArtTone =
  | "teal"
  | "accent"
  | "sage"
  | "apricot"
  | "sky"
  | "rose"
  | "violet"
  | "neutral";
export type ArtGroup =
  | "Navigation and areas"
  | "Actions"
  | "Status and notices"
  | "Empty states and pages";

type Role = "body" | "stem" | "detail" | "hole" | "slash";
interface Part {
  role: Role;
  d: string;
  /** Solid-form weight for a stem or a detail. */
  w?: number;
}

export interface Glyph {
  /** The library glyph it replaces (the import name). */
  lucide: string;
  /** Extra class names the library puts on the same glyph (aliases). */
  classes?: string[];
  label: string;
  group: ArtGroup;
  tone: ArtTone;
  /** Status icons never carry ink specks: on them a speck would read as damage. */
  status?: boolean;
  /** Carries its meaning without a label somewhere in the app (needs the contrast margin most). */
  unlabelled?: boolean;
  /** What was simplified from the library glyph, if anything. */
  simplified?: string;
  parts: Part[];
}

const body = (d: string): Part => ({ role: "body", d });
const stem = (d: string, w?: number): Part => ({ role: "stem", d, w });
const detail = (d: string, w?: number): Part => ({ role: "detail", d, w });
const hole = (d: string): Part => ({ role: "hole", d });
const slash = (d: string): Part => ({ role: "slash", d });

const r2 = (n: number) => Math.round(n * 100) / 100;
const polar = (r: number, deg: number, cx = 12, cy = 12): string => {
  const a = (deg * Math.PI) / 180;
  return `${r2(cx + r * Math.cos(a))} ${r2(cy + r * Math.sin(a))}`;
};

/** A circle as a path, so it can be filled, stroked or cut like every other part. */
export const circle = (cx: number, cy: number, r: number): string =>
  `M${r2(cx - r)} ${cy}a${r} ${r} 0 1 0 ${r2(2 * r)} 0a${r} ${r} 0 1 0 ${r2(-2 * r)} 0Z`;

/** A rounded rectangle as a path. */
const rect = (x: number, y: number, w: number, h: number, r = 2): string =>
  `M${x + r} ${y}h${r2(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${r2(h - 2 * r)}a${r} ${r} 0 0 1-${r} ${r}h-${r2(w - 2 * r)}a${r} ${r} 0 0 1-${r}-${r}v-${r2(h - 2 * r)}a${r} ${r} 0 0 1 ${r}-${r}Z`;

/** A settings cog: six flat-topped teeth on the radius-9 circle keyline. */
const cog = (outer = 9.2, inner = 6.9): string => {
  let d = `M${polar(inner, -90 - 19)}`;
  for (let i = 0; i < 6; i++) {
    const c = -90 + i * 60;
    d += `L${polar(outer, c - 11)}A${outer} ${outer} 0 0 1 ${polar(outer, c + 11)}`;
    d += `L${polar(inner, c + 19)}A${inner} ${inner} 0 0 1 ${polar(inner, c + 41)}`;
  }
  return `${d}Z`;
};

/** A dashed circle as separate arcs (CircleDashed: "not set"). */
const dashedCircle = (r = 9, n = 8): string[] =>
  Array.from({ length: n }, (_, i) => {
    const a = -90 + (i * 360) / n + 360 / n / 5;
    const b = a + ((360 / n) * 3) / 5;
    return `M${polar(r, a)}A${r} ${r} 0 0 1 ${polar(r, b)}`;
  });

/* Shared pieces. */
const calendarBody = rect(3, 5, 18, 15.5, 2);
const calendarRings = [stem("M8 3v4"), stem("M16 3v4")];
const calendarHeader = detail("M3.5 10h17");
const person = (cx: number) => [
  body(circle(cx, 8, 3.5)),
  body(`M${cx - 6} 20.5v-.5a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v.5Z`),
];
const clipboard = [
  body("M8 4.5H6.5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-12a2 2 0 0 0-2-2H16"),
  body(rect(8.5, 2.5, 7, 4, 1)),
];
const tray = stem("M4 16.5v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2");
const statusCircle = body(circle(12, 12, 9));

export const GLYPHS: readonly Glyph[] = [
  /* ---------------------------------------------------------------- Navigation and areas */
  {
    lucide: "House",
    classes: ["home"],
    label: "Home",
    group: "Navigation and areas",
    tone: "teal",
    parts: [
      body("M3.5 10.5 12 3.5l8.5 7V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19Z"),
      detail("M10 20.5V15h4v5.5"),
    ],
  },
  {
    lucide: "Landmark",
    label: "Accounts",
    group: "Navigation and areas",
    tone: "accent",
    simplified: "Three columns, not four: the fourth closes up at 16px.",
    parts: [
      body("M3.5 8.5 12 4l8.5 4.5Z"),
      stem("M7 11.5v6"),
      stem("M12 11.5v6"),
      stem("M17 11.5v6"),
      stem("M3.5 20.5h17"),
    ],
  },
  {
    lucide: "Wallet",
    label: "Budget, current account",
    group: "Navigation and areas",
    tone: "rose",
    parts: [
      body(rect(3, 7.5, 18, 13, 2)),
      stem("M5.5 7.5 16 4.6a1.2 1.2 0 0 1 1.5 1.2v1.7"),
      detail("M16 14h2.5", 2),
    ],
  },
  {
    lucide: "Briefcase",
    label: "Pay",
    group: "Navigation and areas",
    tone: "rose",
    parts: [
      body(rect(2.5, 8, 19, 12.5, 2)),
      stem("M9 8V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v2"),
      detail("M2.5 13.5h19"),
    ],
  },
  {
    lucide: "PiggyBank",
    label: "Savings",
    group: "Navigation and areas",
    tone: "sage",
    simplified: "One body line, one ear, two legs and a coin slot; no tail.",
    parts: [
      body(
        "M4.5 13a6.5 6.5 0 0 1 6.5-6.5h3a6.5 6.5 0 0 1 5.6 3.2l.9.1a1 1 0 0 1 1 1v3.4a1 1 0 0 1-1 1h-1.1a6.5 6.5 0 0 1-2.4 2.5v2.8h-2.5V19h-3.5v1.5H8.5v-2.3A6.5 6.5 0 0 1 4.5 13Z",
      ),
      body("M8.6 7.2 8.3 3.8l3.2 2.4Z"),
      detail("M10.5 10h3", 1.6),
      detail("M16 11.25h.01", 2.2),
    ],
  },
  {
    lucide: "ChartLine",
    classes: ["line-chart"],
    label: "Investments",
    group: "Navigation and areas",
    tone: "sage",
    parts: [stem("M3.5 3.5v15a2 2 0 0 0 2 2h15"), stem("M7.5 15l4-4.5 3 2.5 5-6")],
  },
  {
    lucide: "Sprout",
    label: "Retirement",
    group: "Navigation and areas",
    tone: "sky",
    parts: [
      stem("M12 20.5V12"),
      body("M12 12c0-3.9-2.6-6.5-7.5-6.5 0 3.9 2.6 6.5 7.5 6.5Z"),
      body("M12 10c0-3.4 2.2-6 7.5-6 0 3.4-2.4 6-7.5 6Z"),
      stem("M7 20.5h10"),
    ],
  },
  {
    lucide: "CreditCard",
    label: "Cards and loans",
    group: "Navigation and areas",
    tone: "apricot",
    parts: [body(rect(2.5, 5.5, 19, 13, 2)), detail("M2 10h20", 2), detail("M6 14.5h3")],
  },
  {
    lucide: "Building2",
    label: "Mortgage",
    group: "Navigation and areas",
    tone: "teal",
    simplified: "Four windows and a door; the side wing is one block.",
    parts: [
      body("M5 3.5h8a1 1 0 0 1 1 1v16H4v-16a1 1 0 0 1 1-1Z"),
      body("M14 9.5h5a1 1 0 0 1 1 1v10h-6Z"),
      detail("M7.25 7.5h.01", 2),
      detail("M10.75 7.5h.01", 2),
      detail("M7.25 11.5h.01", 2),
      detail("M10.75 11.5h.01", 2),
      detail("M8 20.5V16h2v4.5", 1.6),
    ],
  },
  {
    lucide: "Scale",
    label: "Net worth counts",
    group: "Navigation and areas",
    tone: "teal",
    parts: [
      stem("M12 3.5v17"),
      stem("M8 20.5h8"),
      stem("M5.5 6.5h13"),
      stem("M5.5 6.5 3 13.5"),
      stem("M5.5 6.5 8 13.5"),
      stem("M18.5 6.5 16 13.5"),
      stem("M18.5 6.5 21 13.5"),
      body("M2.5 14h6a3 3 0 0 1-6 0Z"),
      body("M15.5 14h6a3 3 0 0 1-6 0Z"),
    ],
  },
  {
    lucide: "FileText",
    label: "Self Assessment, documents",
    group: "Navigation and areas",
    tone: "violet",
    parts: [
      body("M6 2.5h8l5.5 5.5v11.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2Z"),
      detail("M13.5 3v5h5"),
      detail("M8 13h8"),
      detail("M8 17h5"),
    ],
  },
  {
    lucide: "Calculator",
    label: "Calculators",
    group: "Navigation and areas",
    tone: "neutral",
    simplified: "Four keys, not nine.",
    parts: [
      body(rect(4.5, 2.5, 15, 19, 2)),
      detail("M8 6.75h8"),
      detail("M8.5 12h.01", 2.2),
      detail("M15.5 12h.01", 2.2),
      detail("M8.5 16.5h.01", 2.2),
      detail("M15.5 16.5h.01", 2.2),
    ],
  },
  {
    lucide: "Bot",
    label: "Connect AI",
    group: "Navigation and areas",
    tone: "neutral",
    parts: [
      body(rect(4, 8, 16, 12.5, 2.5)),
      stem("M12 8V4.5"),
      stem("M2.5 13v2.5"),
      stem("M21.5 13v2.5"),
      detail("M9 13v1.5", 2),
      detail("M15 13v1.5", 2),
    ],
  },
  {
    lucide: "Settings",
    label: "Settings",
    group: "Navigation and areas",
    tone: "neutral",
    simplified: "Six flat-topped teeth, not eight rounded ones: they blur into a disc at 16px.",
    parts: [body(cog()), hole(circle(12, 12, 2.8))],
  },
  {
    lucide: "LayoutGrid",
    label: "Your sections",
    group: "Navigation and areas",
    tone: "neutral",
    parts: [
      body(rect(3.5, 3.5, 6.5, 6.5, 1.5)),
      body(rect(14, 3.5, 6.5, 6.5, 1.5)),
      body(rect(3.5, 14, 6.5, 6.5, 1.5)),
      body(rect(14, 14, 6.5, 6.5, 1.5)),
    ],
  },
  {
    lucide: "History",
    label: "History",
    group: "Navigation and areas",
    tone: "accent",
    parts: [
      stem("M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5"),
      stem("M3.5 3.5v5h5"),
      stem("M12 7.5V12l3 2"),
    ],
  },
  {
    lucide: "CalendarCheck",
    label: "Monthly check-in",
    group: "Navigation and areas",
    tone: "accent",
    parts: [
      body(calendarBody),
      ...calendarRings,
      calendarHeader,
      detail("M8.75 15l2.25 2.25 4.25-4.25", 2),
    ],
  },
  {
    lucide: "Users",
    label: "Household",
    group: "Navigation and areas",
    tone: "neutral",
    parts: [
      ...person(8.5),
      stem("M16 4.6a3.5 3.5 0 0 1 0 6.8"),
      stem("M18.5 14.7a5 5 0 0 1 3 4.6v1.2"),
    ],
  },
  {
    lucide: "GraduationCap",
    label: "Student loan",
    group: "Navigation and areas",
    tone: "apricot",
    parts: [
      body("M12 4 2.5 9 12 14l9.5-5Z"),
      body("M6 11.4V16c0 1.7 2.7 3.5 6 3.5s6-1.8 6-3.5v-4.6L12 14.5Z"),
      stem("M21.5 9v5"),
    ],
  },
  {
    lucide: "WalletCards",
    label: "Accounts list",
    group: "Navigation and areas",
    tone: "accent",
    simplified:
      "One card standing out of the wallet, not a fan of two; cut off from the wallet so it reads at 16px.",
    parts: [
      body(rect(5.5, 3.5, 13, 6.5, 1.5)),
      body(rect(3, 10, 18, 10.5, 2)),
      detail("M2.5 10h19", 1.6),
      detail("M15.5 15.25h2.5", 2),
    ],
  },
  {
    lucide: "Coins",
    label: "Pension",
    group: "Navigation and areas",
    tone: "sky",
    simplified: "Two coins, the front one with a rim; no stack.",
    parts: [
      stem("M16.6 9.4A6.5 6.5 0 1 1 9.4 16.6", 2.5),
      body(circle(9, 9, 6)),
      detail(circle(9, 9, 3), 1.5),
    ],
  },
  {
    lucide: "ShieldCheck",
    label: "Pension accounts",
    group: "Navigation and areas",
    tone: "sky",
    parts: [
      body("M12 2.5 4.5 5.5v6c0 4.5 3.2 8 7.5 10 4.3-2 7.5-5.5 7.5-10v-6Z"),
      detail("M8.75 12l2.25 2.25 4.25-4.5", 2),
    ],
  },
  {
    lucide: "HandCoins",
    label: "Loans",
    group: "Navigation and areas",
    tone: "apricot",
    simplified: "One coin over an open hand; no second coin, no fingers.",
    parts: [
      body(circle(15.5, 7, 3.75)),
      stem("M2.5 14h3.5l3 2h4.5a1.5 1.5 0 0 1 0 3H9"),
      stem("M2.5 20.5h11l6.3-4.6a1.6 1.6 0 0 0-2.1-2.4l-3.2 2.2"),
    ],
  },
  {
    lucide: "Receipt",
    label: "Tax records",
    group: "Navigation and areas",
    tone: "violet",
    parts: [
      body("M5 2.5h14v19l-2.3-1.5-2.4 1.5-2.3-1.5-2.3 1.5-2.4-1.5L5 21.5Z"),
      detail("M8.5 7.5h7"),
      detail("M8.5 11.5h7"),
      detail("M8.5 15.5h4"),
    ],
  },
  {
    lucide: "Menu",
    label: "Menu",
    group: "Navigation and areas",
    tone: "neutral",
    unlabelled: true,
    parts: [stem("M4 6.5h16"), stem("M4 12h16"), stem("M4 17.5h16")],
  },
  {
    lucide: "LogOut",
    label: "Sign out",
    group: "Navigation and areas",
    tone: "neutral",
    parts: [
      stem("M9.5 20.5H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2h3.5"),
      stem("M15.5 16.5 20 12l-4.5-4.5"),
      stem("M20 12H9.5"),
    ],
  },

  /* ---------------------------------------------------------------------------- Actions */
  {
    lucide: "Plus",
    label: "Add",
    group: "Actions",
    tone: "neutral",
    parts: [stem("M12 5v14", 3), stem("M5 12h14", 3)],
  },
  {
    lucide: "Pencil",
    label: "Edit",
    group: "Actions",
    tone: "neutral",
    unlabelled: true,
    parts: [
      body("M15.6 4.4a2.1 2.1 0 0 1 3 0l1 1a2.1 2.1 0 0 1 0 3L8.5 19.5l-5 1 1-5Z"),
      detail("M13.5 6.5l4 4", 1.6),
    ],
  },
  {
    lucide: "Trash2",
    label: "Delete",
    group: "Actions",
    tone: "neutral",
    unlabelled: true,
    parts: [
      stem("M4 6.5h16"),
      stem("M9 6.5v-2a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"),
      body("M6 6.5h12l-.9 12.6a1.5 1.5 0 0 1-1.5 1.4H8.4a1.5 1.5 0 0 1-1.5-1.4Z"),
      detail("M10 10.5v6", 1.6),
      detail("M14 10.5v6", 1.6),
    ],
  },
  {
    lucide: "Download",
    label: "Download",
    group: "Actions",
    tone: "neutral",
    parts: [stem("M12 3.5v10"), stem("M7.5 9.5l4.5 4.5 4.5-4.5"), tray],
  },
  {
    lucide: "Upload",
    label: "Upload, import",
    group: "Actions",
    tone: "neutral",
    parts: [stem("M12 14V4"), stem("M7.5 8 12 3.5 16.5 8"), tray],
  },
  {
    lucide: "Copy",
    label: "Copy",
    group: "Actions",
    tone: "neutral",
    unlabelled: true,
    parts: [
      stem("M5 15.5a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 5 3.5h9A1.5 1.5 0 0 1 15.5 5"),
      body(rect(8.5, 8.5, 12, 12, 1.5)),
    ],
  },
  {
    lucide: "ClipboardCopy",
    label: "Copy to clipboard",
    group: "Actions",
    tone: "neutral",
    unlabelled: true,
    parts: [...clipboard, detail("M8 14h7"), detail("M12.5 11.5 15 14l-2.5 2.5")],
  },
  {
    lucide: "SlidersHorizontal",
    label: "Choose what shows",
    group: "Actions",
    tone: "neutral",
    simplified: "Two sliders, not three.",
    parts: [
      stem("M3.5 7h9"),
      stem("M18.5 7h2"),
      stem("M3.5 17h2"),
      stem("M11.5 17h9"),
      body(circle(15.5, 7, 2.5)),
      body(circle(8.5, 17, 2.5)),
    ],
  },
  {
    lucide: "Filter",
    label: "Filter",
    group: "Actions",
    tone: "neutral",
    parts: [body("M3.5 4.5h17l-6.5 8v6l-4 2v-8Z")],
  },
  {
    lucide: "ArrowUpDown",
    label: "Sort",
    group: "Actions",
    tone: "neutral",
    unlabelled: true,
    parts: [
      stem("M7.5 4v16"),
      stem("M4 7.5 7.5 4 11 7.5"),
      stem("M16.5 20V4"),
      stem("M13 16.5l3.5 3.5 3.5-3.5"),
    ],
  },
  {
    lucide: "RotateCcw",
    label: "Undo, reset",
    group: "Actions",
    tone: "neutral",
    parts: [stem("M4 12a8 8 0 1 0 2.4-5.7L4 8.5"), stem("M4 4v4.5h4.5")],
  },
  {
    lucide: "Eraser",
    label: "Clear data",
    group: "Actions",
    tone: "neutral",
    parts: [
      body(
        "M14.2 3.8a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L10.5 19.5H7.2L3.8 16.1a2 2 0 0 1 0-2.8Z",
      ),
      detail("M8.5 9.5l6 6", 1.6),
      stem("M14 20.5h6.5"),
    ],
  },
  {
    lucide: "ListPlus",
    label: "Add entries",
    group: "Actions",
    tone: "neutral",
    parts: [
      stem("M3.5 6h12"),
      stem("M3.5 12h12"),
      stem("M3.5 18h6"),
      stem("M17.5 14v7"),
      stem("M14 17.5h7"),
    ],
  },
  {
    lucide: "UserPlus",
    label: "Invite",
    group: "Actions",
    tone: "neutral",
    parts: [...person(9), stem("M19 7.5v5"), stem("M16.5 10h5")],
  },
  {
    lucide: "UserX",
    label: "Delete account",
    group: "Actions",
    tone: "neutral",
    parts: [...person(9), stem("M17 7.5l4 4"), stem("M21 7.5l-4 4")],
  },
  {
    lucide: "Link2",
    label: "Link",
    group: "Actions",
    tone: "neutral",
    parts: [stem("M9 17H7a5 5 0 0 1 0-10h2"), stem("M15 7h2a5 5 0 0 1 0 10h-2"), stem("M8.5 12h7")],
  },
  {
    lucide: "Camera",
    label: "Photo",
    group: "Actions",
    tone: "neutral",
    parts: [
      body(
        "M4 7h3l2-2.5h6L17 7h3a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 4 7Z",
      ),
      detail(circle(12, 13.5, 3.25), 1.75),
    ],
  },
  {
    lucide: "Mail",
    label: "Email",
    group: "Actions",
    tone: "neutral",
    parts: [body(rect(2.5, 5, 19, 14, 2)), detail("M3 7.5l9 6 9-6")],
  },
  {
    lucide: "Pause",
    label: "Pause motion",
    group: "Actions",
    tone: "neutral",
    unlabelled: true,
    parts: [body(rect(5.5, 4.5, 4.5, 15, 1)), body(rect(14, 4.5, 4.5, 15, 1))],
  },
  {
    lucide: "Play",
    label: "Play motion",
    group: "Actions",
    tone: "neutral",
    unlabelled: true,
    parts: [body("M7 4.6a1 1 0 0 1 1.5-.9l11 7.5a1 1 0 0 1 0 1.6l-11 7.5A1 1 0 0 1 7 19.4Z")],
  },
  {
    lucide: "Ellipsis",
    classes: ["more-horizontal"],
    label: "More",
    group: "Actions",
    tone: "neutral",
    unlabelled: true,
    parts: [stem("M5 12h.01", 3.4), stem("M12 12h.01", 3.4), stem("M19 12h.01", 3.4)],
  },
  {
    lucide: "Eye",
    label: "Show",
    group: "Actions",
    tone: "neutral",
    unlabelled: true,
    parts: [
      body("M2.5 12C5 7 8.3 5 12 5s7 2 9.5 7c-2.5 5-5.8 7-9.5 7s-7-2-9.5-7Z"),
      detail(circle(12, 12, 3), 1.75),
    ],
  },
  {
    lucide: "KeyRound",
    label: "Sign-in",
    group: "Actions",
    tone: "neutral",
    parts: [
      body(circle(15, 9, 5.5)),
      stem("M11 13 3.5 20.5"),
      stem("M6 18l2.25 2.25"),
      detail("M16.5 7.5h.01", 2.4),
    ],
  },
  {
    lucide: "Lock",
    label: "Private",
    group: "Actions",
    tone: "neutral",
    parts: [
      body(rect(4.5, 10.5, 15, 10, 1.5)),
      stem("M8 10.5v-3a4 4 0 0 1 8 0v3"),
      detail("M12 14.5v2", 2),
    ],
  },

  {
    lucide: "EyeOff",
    label: "Hide",
    group: "Actions",
    tone: "neutral",
    unlabelled: true,
    parts: [
      body("M2.5 12C5 7 8.3 5 12 5s7 2 9.5 7c-2.5 5-5.8 7-9.5 7s-7-2-9.5-7Z"),
      detail(circle(12, 12, 3), 1.75),
      slash("M3.5 3.5l17 17"),
    ],
  },
  {
    lucide: "List",
    label: "Records list",
    group: "Actions",
    tone: "violet",
    parts: [
      stem("M9 6h11.5"),
      stem("M9 12h11.5"),
      stem("M9 18h11.5"),
      stem("M4 6h.01", 3.2),
      stem("M4 12h.01", 3.2),
      stem("M4 18h.01", 3.2),
    ],
  },
  {
    lucide: "Rocket",
    label: "Start",
    group: "Actions",
    tone: "neutral",
    simplified: "Body, two fins and a window; no exhaust.",
    parts: [
      body("M12 2.5c3.5 2.5 5 6 5 10l-1.5 4h-7L7 12.5c0-4 1.5-7.5 5-10Z"),
      stem("M7.2 13.5 4.5 16v3l3.7-1.6"),
      stem("M16.8 13.5l2.7 2.5v3l-3.7-1.6"),
      stem("M10.5 20.5h3"),
      detail(circle(12, 9, 1.75), 1.5),
    ],
  },
  {
    lucide: "Percent",
    label: "Percentages",
    group: "Actions",
    tone: "neutral",
    parts: [stem("M19 5 5 19"), body(circle(6.5, 6.5, 2.5)), body(circle(17.5, 17.5, 2.5))],
  },
  {
    lucide: "PoundSterling",
    label: "Money",
    group: "Actions",
    tone: "neutral",
    parts: [stem("M17.5 20H6.5c1.5-1.2 2.5-3 2.5-5V8.5a4 4 0 0 1 7.6-1.7"), stem("M6.5 13h8")],
  },

  /* ---------------------------------------------------------------- Status and notices */
  {
    lucide: "Info",
    label: "Information, how it is worked out",
    group: "Status and notices",
    tone: "neutral",
    status: true,
    unlabelled: true,
    // An outlined circle with a solid "i": Attention is the solid disc, so the two never blur.
    parts: [stem(circle(12, 12, 9), 2.2), stem("M12 11v5.5", 2.6), stem("M12 7.5h.01", 3.2)],
  },
  {
    lucide: "CircleAlert",
    classes: ["alert-circle", "circle-exclamation-point"],
    label: "Attention",
    group: "Status and notices",
    tone: "neutral",
    status: true,
    parts: [statusCircle, detail("M12 7.5v5", 2.2), detail("M12 16.25h.01", 2.6)],
  },
  {
    lucide: "TriangleAlert",
    classes: ["alert-triangle", "triangle-exclamation-point"],
    label: "Warning",
    group: "Status and notices",
    tone: "neutral",
    status: true,
    parts: [
      body("M10.3 4.2 2.9 17.5A2 2 0 0 0 4.6 20.5h14.8a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z"),
      detail("M12 9.5v4", 2.2),
      detail("M12 17h.01", 2.6),
    ],
  },
  {
    lucide: "CircleCheck",
    classes: ["check-circle", "check-circle-2", "circle-check-big"],
    label: "Done",
    group: "Status and notices",
    tone: "neutral",
    status: true,
    parts: [statusCircle, detail("M8.5 12.25 11 14.75l4.75-5", 2.2)],
  },
  {
    lucide: "Circle",
    label: "Step to do",
    group: "Status and notices",
    tone: "neutral",
    status: true,
    parts: [stem(circle(12, 12, 9), 2.2)],
  },
  {
    lucide: "CircleDashed",
    label: "Not set",
    group: "Status and notices",
    tone: "neutral",
    status: true,
    parts: dashedCircle().map((d) => stem(d, 2.6)),
  },
  {
    lucide: "Clock",
    label: "Pending",
    group: "Status and notices",
    tone: "neutral",
    status: true,
    parts: [statusCircle, detail("M12 7v5l3 2", 2)],
  },
  {
    lucide: "Lightbulb",
    label: "Tip",
    group: "Status and notices",
    tone: "neutral",
    status: true,
    parts: [
      body("M9 17c0-1.8-.8-2.8-2-4.1a6 6 0 1 1 10 0c-1.2 1.3-2 2.3-2 4.1Z"),
      stem("M9.5 20.5h5"),
    ],
  },
  {
    lucide: "LifeBuoy",
    label: "Help",
    group: "Status and notices",
    tone: "neutral",
    status: true,
    parts: [
      statusCircle,
      hole(circle(12, 12, 3.5)),
      detail("M5.6 5.6l3.9 3.9"),
      detail("M14.5 14.5l3.9 3.9"),
      detail("M18.4 5.6l-3.9 3.9"),
      detail("M9.5 14.5l-3.9 3.9"),
    ],
  },
  {
    lucide: "ListChecks",
    label: "Setup checklist",
    group: "Status and notices",
    tone: "neutral",
    status: true,
    parts: [
      stem("M3.5 7l2 2 3.5-3.5"),
      stem("M3.5 16l2 2 3.5-3.5"),
      stem("M12.5 7.5h8"),
      stem("M12.5 16.5h8"),
    ],
  },
  {
    lucide: "Zap",
    label: "Bills",
    group: "Status and notices",
    tone: "rose",
    parts: [body("M13 2.5 4 13.5h7l-1 8 9-11h-7Z")],
  },
  {
    lucide: "TrendingUp",
    label: "Rising",
    group: "Status and notices",
    tone: "neutral",
    status: true,
    parts: [stem("M2.5 17.5 9 11l4 4 8-8"), stem("M15 7h6v6")],
  },
  {
    lucide: "TrendingDown",
    label: "Falling",
    group: "Status and notices",
    tone: "neutral",
    status: true,
    parts: [stem("M2.5 6.5 9 13l4-4 8 8"), stem("M15 17h6v-6")],
  },

  /* ------------------------------------------------------------ Empty states and pages */
  {
    lucide: "Inbox",
    label: "Nothing here yet",
    group: "Empty states and pages",
    tone: "neutral",
    parts: [
      body(
        "M5.4 5.6 2.5 13.5v4.5a2 2 0 0 0 2 2h15a2 2 0 0 0 2-2v-4.5l-2.9-7.9a2 2 0 0 0-1.9-1.3H7.3a2 2 0 0 0-1.9 1.3Z",
      ),
      hole("M7.7 6.3h8.6l2.4 6.2h-3.2l-1.5 2.5h-4l-1.5-2.5H5.3Z"),
    ],
  },
  {
    lucide: "Folder",
    label: "Imports",
    group: "Empty states and pages",
    tone: "neutral",
    parts: [
      body(
        "M4.5 4.5h4.4a1 1 0 0 1 .8.4L11.5 7h8a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-12a2 2 0 0 1 2-2Z",
      ),
      detail("M3 10h18"),
    ],
  },
  {
    lucide: "ClipboardList",
    label: "Records",
    group: "Empty states and pages",
    tone: "violet",
    parts: [...clipboard, detail("M8.5 11.5h7"), detail("M8.5 15.5h4.5")],
  },
  {
    lucide: "Calendar",
    label: "Dates",
    group: "Empty states and pages",
    tone: "accent",
    parts: [body(calendarBody), ...calendarRings, calendarHeader],
  },
  {
    lucide: "CalendarDays",
    label: "Months",
    group: "Empty states and pages",
    tone: "accent",
    simplified: "Four days, not six.",
    parts: [
      body(calendarBody),
      ...calendarRings,
      calendarHeader,
      detail("M8.5 13.75h.01", 2.2),
      detail("M15.5 13.75h.01", 2.2),
      detail("M8.5 17.25h.01", 2.2),
      detail("M15.5 17.25h.01", 2.2),
    ],
  },
  {
    lucide: "ChartPie",
    classes: ["pie-chart"],
    label: "Where money goes",
    group: "Empty states and pages",
    tone: "rose",
    parts: [statusCircle, detail("M12 2.5V12h9.5")],
  },
  {
    lucide: "BarChart3",
    classes: ["chart-column", "bar-chart-3"],
    label: "Charts",
    group: "Empty states and pages",
    tone: "neutral",
    parts: [
      stem("M3.5 3.5v15a2 2 0 0 0 2 2h15"),
      stem("M8.5 16.5v-4", 2.75),
      stem("M13 16.5v-9", 2.75),
      stem("M17.5 16.5v-6", 2.75),
    ],
  },
  {
    lucide: "Layers",
    label: "Groups",
    group: "Empty states and pages",
    tone: "neutral",
    parts: [
      body("M12 3 2.5 8 12 13l9.5-5Z"),
      stem("M2.5 12.5 12 17.5l9.5-5"),
      stem("M2.5 16.5 12 21.5l9.5-5"),
    ],
  },
  {
    lucide: "MessageSquare",
    label: "Feedback",
    group: "Empty states and pages",
    tone: "neutral",
    parts: [
      body("M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9.5L5 20.5V17a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"),
    ],
  },
  {
    lucide: "Image",
    label: "Picture",
    group: "Empty states and pages",
    tone: "neutral",
    parts: [
      body(rect(3.5, 3.5, 17, 17, 1.5)),
      detail("M9 9h.01", 2.6),
      detail("M20.5 15.5 16 11 6.5 20.5"),
    ],
  },
  {
    lucide: "Monitor",
    label: "System theme",
    group: "Empty states and pages",
    tone: "neutral",
    unlabelled: true,
    parts: [body(rect(2.5, 3.5, 19, 13, 2)), stem("M12 16.5v4"), stem("M8 20.5h8")],
  },
  {
    lucide: "Sun",
    label: "Light theme",
    group: "Empty states and pages",
    tone: "neutral",
    unlabelled: true,
    parts: [
      body(circle(12, 12, 4)),
      ...[0, 45, 90, 135, 180, 225, 270, 315].map((a) =>
        stem(`M${polar(7.5, a)}L${polar(9.5, a)}`),
      ),
    ],
  },
  {
    lucide: "Moon",
    label: "Dark theme",
    group: "Empty states and pages",
    tone: "neutral",
    unlabelled: true,
    parts: [body("M20.5 13.5A8.5 8.5 0 1 1 10.5 3.5a6.5 6.5 0 0 0 10 10Z")],
  },
  {
    lucide: "Laptop",
    label: "Device",
    group: "Empty states and pages",
    tone: "neutral",
    parts: [
      body("M5.5 5h13A1.5 1.5 0 0 1 20 6.5V16H4V6.5A1.5 1.5 0 0 1 5.5 5Z"),
      stem("M2.5 19.5h19"),
    ],
  },
  {
    lucide: "UserRound",
    label: "Profile",
    group: "Empty states and pages",
    tone: "neutral",
    unlabelled: true,
    parts: [body(circle(12, 8, 4.25)), body("M4.5 20.5a7.5 7.5 0 0 1 15 0Z")],
  },
];

export const ART_GROUPS: readonly ArtGroup[] = [
  "Navigation and areas",
  "Actions",
  "Status and notices",
  "Empty states and pages",
];

/** The library's class names for a glyph: `lucide-<kebab name>` and any aliases. */
export const lucideClasses = (g: Glyph): string[] => {
  const kebab = g.lucide
    .replace(/([a-z])([A-Z0-9])/g, "$1-$2")
    .replace(/([0-9])([A-Z])/g, "$1-$2")
    .toLowerCase();
  return [kebab, ...(g.classes ?? [])].map((c) => `lucide-${c}`);
};

/**
 * Ink specks for take B at 40px: where the ink did not take on the ring. Only ever on the ring,
 * never on the glyph or its cut-out detail, and never on a status icon. Fixed (seeded), so every
 * render and every export is the same.
 */
export const RING_SPECKS: readonly string[] = (() => {
  let s = 20261202;
  const rand = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: 18 }, () => {
    const a = rand() * 360;
    const r = 11 + (rand() - 0.5) * 0.5;
    const [x, y] = polar(r, a).split(" ").map(Number);
    return circle(x, y, r2(0.16 + rand() * 0.2));
  });
})();

/** The four forms a glyph is drawn in. */
export type ArtVariant =
  /** 16 and 20px: the solid glyph alone, no ring. */
  | "small"
  /** 24px and up: the solid glyph inside a thin inked ring. */
  | "ring"
  /** 40px: the ring with a few specks where the ink did not take (status icons: none). */
  | "specks"
  /** The plain line glyph: filled primary buttons and forced colours. */
  | "line";

const SCALE = { small: 0.92, ring: 0.64, specks: 0.64, line: 0.92 } as const;
const at = (s: number) => `translate(12 12) scale(${s}) translate(-12 -12)`;

const strokeAttrs = (w: number) =>
  `fill="none" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;

/** The line form's paths (all parts stroked at 2 units), in `ink`. */
const lineGroup = (g: Glyph, ink: string, s: number) =>
  `<g transform="${at(s)}" stroke="${ink}" ${strokeAttrs(2)}>${g.parts.map((p) => `<path d="${p.d}"/>`).join("")}</g>`;

/**
 * One glyph as an SVG string. `id` keeps mask ids unique when several are inlined on one page;
 * `ink` is the colour (currentColor on the sheet, any opaque colour for a CSS mask); `plain`
 * appends the line form in a group the sheet shows only in forced colours.
 */
export const artSvg = (
  g: Glyph,
  variant: ArtVariant,
  {
    id = "a",
    ink = "currentColor",
    plain = false,
    size,
  }: { id?: string; ink?: string; plain?: boolean; size?: number } = {},
): string => {
  const dims = size ? ` width="${size}" height="${size}"` : "";
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"${dims} aria-hidden="true" focusable="false">`;
  const plainGroup = plain
    ? `<g class="art-plain">${lineGroup(g, "currentColor", SCALE.line)}</g>`
    : "";
  if (variant === "line") return `${open}${lineGroup(g, ink, SCALE.line)}</svg>`;

  const s = SCALE[variant];
  const cuts = g.parts
    .map((p) =>
      p.role === "detail"
        ? `<path d="${p.d}" stroke="black" ${strokeAttrs(p.w ?? 1.75)}/>`
        : p.role === "hole"
          ? `<path d="${p.d}" fill="black"/>`
          : "",
    )
    .join("");
  const slashCut = g.parts
    .filter((p) => p.role === "slash")
    .map((p) => `<path d="${p.d}" stroke="black" ${strokeAttrs(4.4)}/>`)
    .join("");
  const slashInk = g.parts
    .filter((p) => p.role === "slash")
    .map((p) => `<path d="${p.d}" stroke="${ink}" ${strokeAttrs(2.2)}/>`)
    .join("");
  const specks =
    variant === "specks" && !g.status
      ? RING_SPECKS.map((d) => `<path d="${d}" fill="black"/>`).join("")
      : "";
  const ink$ = g.parts
    .map((p) =>
      p.role === "body"
        ? `<path d="${p.d}" fill="${ink}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>`
        : p.role === "stem"
          ? `<path d="${p.d}" stroke="${ink}" ${strokeAttrs(p.w ?? 2.5)}/>`
          : "",
    )
    .join("");
  const ring =
    variant === "small"
      ? ""
      : `<circle cx="12" cy="12" r="11" fill="none" stroke="${ink}" stroke-width="1.1"/>`;
  return (
    `${open}<g class="art-take"><mask id="m-${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">` +
    `<rect width="24" height="24" fill="white"/><g transform="${at(s)}">${cuts}${slashCut}</g>${specks}</mask>` +
    `<g mask="url(#m-${id})">${ring}<g transform="${at(s)}">${ink$}</g></g><g transform="${at(s)}">${slashInk}</g></g>${plainGroup}</svg>`
  );
};

/** The variant for a drawn size: no ring at 16 and 20px, the ring from 24px, specks at 40px. */
export const variantFor = (size: number): ArtVariant =>
  size <= 20 ? "small" : size >= 40 ? "specks" : "ring";
