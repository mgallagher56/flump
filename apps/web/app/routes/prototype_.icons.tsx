/*
 * PROTOTYPE ONLY (app design prototypes branch, never merged): the full stamp icon set, every
 * glyph the app uses today, in light and dark, at 16, 20, 24 and 40px. The glyphs are Lucide's,
 * pressed into a drawn seal; a bespoke debossed redraw would be the production step.
 */
import type { LucideIcon } from "lucide-react";
import * as L from "lucide-react";
import type { MetaFunction } from "react-router";

export const meta: MetaFunction = () => [{ title: "Stamp icons | Flump" }];

type Entry = [name: string, label: string, tone: string];

/** Every Lucide glyph imported by apps/web and packages/ui today, grouped by use. */
const GROUPS: ReadonlyArray<{ title: string; note: string; items: readonly Entry[] }> = [
  {
    title: "Navigation and areas",
    note: "Top bar, bottom bar, drawer and section headers.",
    items: [
      ["House", "Home", "teal"],
      ["Landmark", "Accounts", "accent"],
      ["Wallet", "Budget, current account", "rose"],
      ["Briefcase", "Pay", "rose"],
      ["PiggyBank", "Savings", "sage"],
      ["ChartLine", "Investments", "sage"],
      ["Sprout", "Pension, retirement", "sky"],
      ["CreditCard", "Cards and loans", "apricot"],
      ["Building2", "Mortgage", "teal"],
      ["Scale", "Net worth counts", "teal"],
      ["FileText", "Self Assessment, documents", "violet"],
      ["Calculator", "Calculators", "neutral"],
      ["Bot", "Connect AI", "neutral"],
      ["Settings", "Settings", "neutral"],
      ["LayoutGrid", "Your sections", "neutral"],
      ["History", "History", "accent"],
      ["CalendarCheck", "Monthly check-in", "accent"],
      ["Users", "Household", "neutral"],
      ["GraduationCap", "Student loan", "apricot"],
      ["WalletCards", "Accounts list", "accent"],
      ["Menu", "Menu", "neutral"],
      ["LogOut", "Sign out", "neutral"],
    ],
  },
  {
    title: "Actions",
    note: "Inside buttons and menus, shown as the small stamp in the app.",
    items: [
      ["Plus", "Add", "neutral"],
      ["Pencil", "Edit", "neutral"],
      ["Trash2", "Delete", "neutral"],
      ["Download", "Download", "neutral"],
      ["Upload", "Upload, import", "neutral"],
      ["Copy", "Copy", "neutral"],
      ["ClipboardCopy", "Copy to clipboard", "neutral"],
      ["SlidersHorizontal", "Choose what shows", "neutral"],
      ["Filter", "Filter", "neutral"],
      ["ArrowUpDown", "Sort", "neutral"],
      ["RotateCcw", "Undo, reset", "neutral"],
      ["Eraser", "Clear data", "neutral"],
      ["ListPlus", "Add entries", "neutral"],
      ["UserPlus", "Invite", "neutral"],
      ["UserX", "Delete account", "neutral"],
      ["Link2", "Link", "neutral"],
      ["Camera", "Photo", "neutral"],
      ["Mail", "Email", "neutral"],
      ["Pause", "Pause motion", "neutral"],
      ["Play", "Play motion", "neutral"],
      ["Ellipsis", "More", "neutral"],
      ["Eye", "Show", "neutral"],
      ["KeyRound", "Sign-in", "neutral"],
      ["Lock", "Private", "neutral"],
    ],
  },
  {
    title: "Status and notices",
    note: "Notices, alerts, info buttons and progress. Colour never judges: no status colour on a seal.",
    items: [
      ["Info", "Information, how it is worked out", "neutral"],
      ["CircleAlert", "Attention", "neutral"],
      ["TriangleAlert", "Warning", "neutral"],
      ["CircleCheck", "Done", "neutral"],
      ["CircleDashed", "Not set", "neutral"],
      ["Clock", "Pending", "neutral"],
      ["Lightbulb", "Tip", "neutral"],
      ["LifeBuoy", "Help", "neutral"],
      ["ListChecks", "Setup checklist", "neutral"],
      ["Zap", "Bills", "rose"],
      ["TrendingUp", "Rising", "neutral"],
      ["TrendingDown", "Falling", "neutral"],
    ],
  },
  {
    title: "Empty states and pages",
    note: "Where a page has nothing yet, beside the document pictures.",
    items: [
      ["Inbox", "Nothing here yet", "neutral"],
      ["Folder", "Imports", "neutral"],
      ["ClipboardList", "Records", "violet"],
      ["Calendar", "Dates", "accent"],
      ["CalendarDays", "Months", "accent"],
      ["ChartPie", "Where money goes", "rose"],
      ["BarChart3", "Charts", "neutral"],
      ["Layers", "Groups", "neutral"],
      ["MessageSquare", "Feedback", "neutral"],
      ["Image", "Picture", "neutral"],
      ["Monitor", "System theme", "neutral"],
      ["Sun", "Light theme", "neutral"],
      ["Moon", "Dark theme", "neutral"],
      ["Laptop", "Device", "neutral"],
      ["UserRound", "Profile", "neutral"],
    ],
  },
];

const PLAIN_COUNT = 8;

const SIZES = [16, 20, 24, 40] as const;

const icon = (name: string): LucideIcon =>
  ((L as unknown as Record<string, LucideIcon>)[name] ?? L.Circle) as LucideIcon;

const Stamp = ({ name, tone, size }: { name: string; tone: string; size: number }) => {
  const Icon = icon(name);
  return (
    <span
      className="proto-sheet__tile"
      data-size={size}
      data-tile-tone={tone}
      style={{ width: size, height: size }}
    >
      <Icon aria-hidden="true" size={Math.round(size * (size <= 20 ? 0.78 : 0.58))} />
    </span>
  );
};

const Panel = ({ items, dark }: { items: readonly Entry[]; dark: boolean }) => (
  <div
    className={`proto-sheet__panel${dark ? " dark" : ""}`}
    data-proto-icons-scope="stamp"
    data-theme={dark ? "dark" : undefined}
  >
    <p className="proto-sheet__panel-title">{dark ? "Dark (Midnight)" : "Light (mint)"}</p>
    <table className="proto-sheet__table">
      <thead>
        <tr>
          <th scope="col">Icon</th>
          {SIZES.map((s) => (
            <th key={s} scope="col">
              {s}px
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {items.map(([name, label, tone]) => (
          <tr key={name}>
            <th scope="row">{label}</th>
            {SIZES.map((s) => (
              <td key={s}>
                <Stamp name={name} size={s} tone={tone} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export default function PrototypeStampIcons() {
  const total = GROUPS.reduce((n, g) => n + g.items.length, 0);
  return (
    <div className="proto-sheet">
      <h1>Stamp icons</h1>
      <p className="proto-index__lead">
        The full set the app uses today, {total} icons, in the stamp style: a paper seal with a
        pressed ring, the glyph pressed in, in the area's colour (debt apricot, never rose). At 16
        and 20px the ring is left off so the glyph keeps its room. Direction glyphs inside controls
        ({PLAIN_COUNT}: chevrons, arrows, close, tick, external link, minus) stay plain lines.
      </p>
      {GROUPS.map((g) => (
        <section aria-labelledby={`g-${g.title}`} className="proto-sheet__option" key={g.title}>
          <h2 id={`g-${g.title}`}>{g.title}</h2>
          <p className="proto-index__note">{g.note}</p>
          <div className="proto-sheet__panels">
            <Panel dark={false} items={g.items} />
            <Panel dark items={g.items} />
          </div>
        </section>
      ))}
    </div>
  );
}
