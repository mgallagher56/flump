import {
  ArrowUpDown,
  BarChart3,
  Bot,
  Braces,
  Banknote,
  Briefcase,
  Building2,
  Calculator,
  Calendar,
  CalendarCheck,
  CalendarDays,
  Camera,
  ChartLine,
  ChartPie,
  Circle,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  ClipboardCopy,
  ClipboardList,
  Clock,
  Coins,
  Copy,
  CreditCard,
  Download,
  Ellipsis,
  Eraser,
  Eye,
  EyeOff,
  FileText,
  Filter,
  Folder,
  GraduationCap,
  HandCoins,
  History,
  House,
  GripVertical,
  Image,
  Inbox,
  Info,
  KeyRound,
  Landmark,
  Laptop,
  Layers,
  LayoutGrid,
  LifeBuoy,
  Lightbulb,
  Link2,
  List,
  ListChecks,
  ListPlus,
  Lock,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  MoveHorizontal,
  Palette,
  Pause,
  Pencil,
  Percent,
  PiggyBank,
  Play,
  Plus,
  PoundSterling,
  Receipt,
  Rocket,
  RotateCcw,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sprout,
  Sun,
  Table2,
  Trash2,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Upload,
  UserPlus,
  UserRound,
  Users,
  UserX,
  Wallet,
  WalletCards,
  webGlyphs,
  Zap,
} from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import { css, cx } from "../../../styled-system/css";
import { ICON_TILE_SIZES, IconTile } from "./IconTile";
import type { IconTileDomain, IconTileTone } from "./IconTile";

const meta: Meta<typeof IconTile> = {
  title: "2. Primitives/IconTile",
  component: IconTile,
  parameters: { layout: "padded" },
  args: { icon: PiggyBank, domain: "savings" },
};

export default meta;
type Story = StoryObj<typeof IconTile>;

const DOMAINS: Array<{ domain: IconTileDomain; icon: IconComponent; label: string }> = [
  { domain: "net-worth", icon: TrendingUp, label: "Net worth" },
  { domain: "mortgage", icon: House, label: "Mortgage" },
  { domain: "pension", icon: Landmark, label: "Pension" },
  { domain: "savings", icon: PiggyBank, label: "Savings" },
  { domain: "debt", icon: CreditCard, label: "Debts" },
  { domain: "pay", icon: Briefcase, label: "Take-home pay" },
  { domain: "tax", icon: FileText, label: "Tax" },
];

const list = css({
  listStyle: "none",
  margin: "0",
  padding: "0",
  display: "grid",
  gap: "3",
  gridTemplateColumns: { base: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
  maxWidth: "36rem",
});
const row = css({ display: "flex", alignItems: "center", gap: "3" });
const name = css({ textStyle: "body.md", color: "text.primary" });

const DomainList = () => (
  <ul className={list}>
    {DOMAINS.map(({ domain, icon, label }) => (
      <li className={row} key={domain}>
        <IconTile domain={domain} icon={icon} />
        <span className={name}>{label}</span>
      </li>
    ))}
  </ul>
);

const domainsPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getAllByRole("listitem")).toHaveLength(DOMAINS.length);
  const tones = Array.from(canvasElement.querySelectorAll("[data-tile-tone]")).map((el) =>
    el.getAttribute("data-tile-tone"),
  );
  await expect(tones).toEqual(["teal", "teal", "sky", "sage", "apricot", "rose", "violet"]);
  // Beside a visible name the tile is decorative.
  for (const el of Array.from(canvasElement.querySelectorAll("[data-tile-tone]"))) {
    await expect(el).toHaveAttribute("aria-hidden", "true");
  }
};

/** One colour per area: teal for net worth and mortgage, sky for pension, sage for savings, apricot for debt, violet for tax, rose for budget and pay, damson for accounts. */
export const Domains: Story = { render: () => <DomainList />, play: domainsPlay };

export const DomainsDark: Story = {
  render: () => <DomainList />,
  globals: { theme: "dark" },
  play: domainsPlay,
};

/** With no visible text beside it, give the tile a label so it has a name. */
export const Labelled: Story = {
  args: { label: "Savings" },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("img", { name: "Savings" })).toBeInTheDocument();
  },
};

const TONES = ["teal", "sage", "apricot", "sky", "rose", "violet", "accent", "neutral"] as const;

const ToneList = ({ coloured = false }: { coloured?: boolean }) => (
  <ul className={list}>
    {TONES.map((tone) => (
      <li className={row} key={tone}>
        <IconTile colouredIcon={coloured} icon={Landmark} tone={tone} />
        <span className={name}>{tone}</span>
      </li>
    ))}
  </ul>
);

const tonesPlay: Story["play"] = async ({ canvasElement }) => {
  const tones = Array.from(canvasElement.querySelectorAll("[data-tile-tone]")).map((el) =>
    el.getAttribute("data-tile-tone"),
  );
  await expect(tones).toEqual([...TONES]);
};

/** Every tone, including sky, rose and violet for the home section cards. */
export const Tones: Story = { render: () => <ToneList />, play: tonesPlay };

export const TonesDark: Story = {
  render: () => <ToneList />,
  globals: { theme: "dark" },
  play: tonesPlay,
};

/** `colouredIcon` no longer changes the look: the stamp always draws the glyph in its ink. */
export const TonesColoured: Story = { render: () => <ToneList coloured />, play: tonesPlay };

export const TonesColouredDark: Story = {
  render: () => <ToneList coloured />,
  globals: { theme: "dark" },
  play: tonesPlay,
};

// The stamp sheet (A2, W6): the approved take B set (owner, 4 Dec 2026; Banknote for the app, M3), 90 glyphs from
// @flump/icons in their solid form, grouped by use, at 16, 20, 24 and 40px, in a light and a dark
// panel. Neutral is `primary` here: the sheet has no page area.
type SheetEntry = readonly [icon: IconComponent, label: string, tone: IconTileTone];

const SHEET: ReadonlyArray<{ title: string; note: string; items: ReadonlyArray<SheetEntry> }> = [
  {
    title: "Navigation and areas",
    note: "Top bar, bottom bar, drawer and section headers.",
    items: [
      [House, "Home", "teal"],
      [Landmark, "Accounts", "accent"],
      [Wallet, "Budget, current account", "rose"],
      [Briefcase, "Pay", "rose"],
      [Banknote, "Pay, app tab", "rose"],
      [PiggyBank, "Savings", "sage"],
      [ChartLine, "Investments", "sage"],
      [Sprout, "Pension, retirement", "sky"],
      [CreditCard, "Cards and loans", "apricot"],
      [Building2, "Mortgage", "teal"],
      [Scale, "Net worth counts", "teal"],
      [FileText, "Self Assessment, documents", "violet"],
      [Calculator, "Calculators", "neutral"],
      [Bot, "Connect AI", "neutral"],
      [Settings, "Settings", "neutral"],
      [LayoutGrid, "Your sections", "neutral"],
      [History, "History", "accent"],
      [CalendarCheck, "Monthly check-in", "accent"],
      [Users, "Household", "neutral"],
      [GraduationCap, "Student loan", "apricot"],
      [WalletCards, "Accounts list", "accent"],
      [Menu, "Menu", "neutral"],
      [LogOut, "Sign out", "neutral"],
      [Coins, "Pension page", "sky"],
      [ShieldCheck, "Pension accounts", "sky"],
      [HandCoins, "Loans", "apricot"],
    ],
  },
  {
    title: "Actions",
    note: "Inside buttons and menus, shown as the small stamp in the app.",
    items: [
      [Plus, "Add", "neutral"],
      [Search, "Search", "neutral"],
      [Pencil, "Edit", "neutral"],
      [Trash2, "Delete", "neutral"],
      [Download, "Download", "neutral"],
      [Upload, "Upload, import", "neutral"],
      [Copy, "Copy", "neutral"],
      [ClipboardCopy, "Copy to clipboard", "neutral"],
      [SlidersHorizontal, "Choose what shows", "neutral"],
      [Filter, "Filter", "neutral"],
      [ArrowUpDown, "Sort", "neutral"],
      [RotateCcw, "Undo, reset", "neutral"],
      [Eraser, "Clear data", "neutral"],
      [ListPlus, "Add entries", "neutral"],
      [UserPlus, "Invite", "neutral"],
      [UserX, "Delete account", "neutral"],
      [Link2, "Link", "neutral"],
      [Camera, "Photo", "neutral"],
      [Mail, "Email", "neutral"],
      [Pause, "Pause motion", "neutral"],
      [Play, "Play motion", "neutral"],
      [Ellipsis, "More", "neutral"],
      [GripVertical, "Move", "neutral"],
      [MoveHorizontal, "Wider or narrower", "neutral"],
      [Palette, "Colour", "neutral"],
      [Eye, "Show", "neutral"],
      [EyeOff, "Not counted", "neutral"],
      [KeyRound, "Sign-in", "neutral"],
      [Lock, "Private", "neutral"],
    ],
  },
  {
    title: "Status and notices",
    note: "Notices, alerts, info buttons and progress. Colour never judges: no status colour on a seal.",
    items: [
      [Info, "Information, how it is worked out", "neutral"],
      [CircleAlert, "Attention", "neutral"],
      [TriangleAlert, "Warning", "neutral"],
      [CircleCheck, "Done", "neutral"],
      [CircleDashed, "Not set", "neutral"],
      [Clock, "Pending", "neutral"],
      [Lightbulb, "Tip", "neutral"],
      [LifeBuoy, "Help", "neutral"],
      [ListChecks, "Setup checklist", "neutral"],
      [Circle, "To do", "neutral"],
      [Rocket, "Get started", "neutral"],
      [Zap, "Bills", "rose"],
      [TrendingUp, "Rising", "neutral"],
      [TrendingDown, "Falling", "neutral"],
    ],
  },
  {
    title: "Empty states and pages",
    note: "Where a page has nothing yet, beside the document pictures.",
    items: [
      [Inbox, "Nothing here yet", "neutral"],
      [Folder, "Imports", "neutral"],
      [ClipboardList, "Records", "violet"],
      [Calendar, "Dates", "accent"],
      [CalendarDays, "Months", "accent"],
      [ChartPie, "Where money goes", "rose"],
      [BarChart3, "Charts", "neutral"],
      [Layers, "Groups", "neutral"],
      [MessageSquare, "Feedback", "neutral"],
      [Image, "Picture", "neutral"],
      [Monitor, "System theme", "neutral"],
      [Sun, "Light theme", "neutral"],
      [Moon, "Dark theme", "neutral"],
      [Laptop, "Device", "neutral"],
      [UserRound, "Profile", "neutral"],
      [List, "List view", "neutral"],
      [Receipt, "Receipts", "violet"],
      [Table2, "Spreadsheet file", "teal"],
      [Braces, "File of all your data", "violet"],
      [Percent, "Rates", "neutral"],
      [PoundSterling, "Amounts", "neutral"],
    ],
  },
];

const SHEET_SIZES = [16, 20, 24, 40] as const;
const SHEET_COUNT = SHEET.reduce((n, g) => n + g.items.length, 0);
/** The set's glyphs under their own names (the aliases left out). */
const SET: ReadonlyArray<IconComponent> = Object.entries(webGlyphs)
  .filter(([key, glyph]) => glyph.displayName === key)
  .map(([, glyph]) => glyph);

const sheet = css({
  display: "grid",
  gap: "8",
  padding: "6",
  backgroundColor: "surface.canvas",
  color: "text.primary",
});
const sheetPanels = css({
  display: "grid",
  gap: "4",
  gridTemplateColumns: { base: "1fr", lg: "repeat(2, minmax(0, 1fr))" },
});
const sheetPanel = css({
  padding: "5",
  borderRadius: "xl",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "border",
  backgroundColor: "surface.card",
  color: "text.primary",
});
const sheetTable = css({
  width: "100%",
  borderCollapse: "collapse",
  textStyle: "body.sm",
  "& th, & td": { paddingBlock: "2", paddingInline: "1.5", textAlign: "start" },
  "& td": { width: "64px", textAlign: "center" },
  "& thead th": { fontWeight: "semibold", color: "text.secondary" },
  "& tbody th": { fontWeight: "normal" },
});

const SheetPanel = ({ items, dark }: { items: ReadonlyArray<SheetEntry>; dark: boolean }) => (
  <div className={cx(sheetPanel, dark ? "dark" : undefined)} data-theme={dark ? "dark" : "light"}>
    <p className={css({ textStyle: "label.md", fontWeight: "semibold", mb: "2" })}>
      {dark ? "Dark (Midnight)" : "Light (mint)"}
    </p>
    <table className={sheetTable}>
      <thead>
        <tr>
          <th scope="col">Icon</th>
          {SHEET_SIZES.map((size) => (
            <th key={size} scope="col">
              {size}px
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {items.map(([icon, label, tone]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            {SHEET_SIZES.map((size) => (
              <td key={size}>
                <IconTile icon={icon} size={size} tone={tone} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const StampSheetPage = () => (
  <div className={sheet}>
    <header className={css({ display: "grid", gap: "4", maxWidth: "44rem" })}>
      <h1 className={css({ textStyle: "heading.xl" })}>Stamp icons</h1>
      <p className={css({ textStyle: "body.lg", color: "text.secondary" })}>
        Every stamp glyph, {SHEET_COUNT} in all, as a stamp: a paper seal with a pressed ring. The
        glyph is pressed in, solid, in its area&apos;s colour, and debt is apricot, never rose.
        Direction glyphs inside controls (chevrons, arrows, close, tick, external link and minus)
        stay plain lines.
      </p>
    </header>
    {SHEET.map((group) => (
      <section
        aria-label={group.title}
        className={css({ display: "grid", gap: "3" })}
        key={group.title}
      >
        <h2 className={css({ textStyle: "heading.md" })}>{group.title}</h2>
        <p className={css({ textStyle: "body.md", color: "text.secondary" })}>{group.note}</p>
        <div className={sheetPanels}>
          <SheetPanel dark={false} items={group.items} />
          <SheetPanel dark items={group.items} />
        </div>
      </section>
    ))}
  </div>
);

const sheetPlay: Story["play"] = async ({ canvasElement }) => {
  // Every glyph of the set, once each.
  await expect(SHEET_COUNT).toBe(90);
  await expect(new Set(SHEET.flatMap((g) => g.items.map(([icon]) => icon)))).toEqual(new Set(SET));
  const tiles = canvasElement.querySelectorAll("[data-tile-tone]");
  // Every glyph at four sizes in two panels.
  await expect(tiles).toHaveLength(90 * 4 * 2);
  // Each seal shows the glyph's solid form; its line form is hidden.
  for (const tile of Array.from(tiles)) {
    const line = tile.querySelector('svg > g[data-glyph-form="line"]');
    await expect(line && getComputedStyle(line).display).toBe("none");
  }
  await expect(ICON_TILE_SIZES).toContain(16);
  // Debt is apricot, never rose.
  const debt = within(canvasElement).getAllByRole("rowheader", { name: "Cards and loans" })[0];
  await expect(debt?.parentElement?.querySelector("[data-tile-tone]")).toHaveAttribute(
    "data-tile-tone",
    "apricot",
  );
  // Decorative beside their names: no tile is exposed.
  await expect(within(canvasElement).queryAllByRole("img")).toHaveLength(0);
};

/** The stamp sheet: the 90 stamp glyphs, solid, at 16, 20, 24 and 40px, light and dark. */
export const StampSheet: Story = {
  parameters: { layout: "fullscreen" },
  globals: { theme: "light" },
  render: () => <StampSheetPage />,
  play: sheetPlay,
};

export const StampSheetDark: Story = {
  parameters: { layout: "fullscreen" },
  globals: { theme: "dark" },
  render: () => <StampSheetPage />,
  play: sheetPlay,
};

/**
 * Forced colours (R9): no paper, ring band or shadow; a plain 1px system ring and the glyph in
 * CanvasText. Turn on forced colours in the browser (or Chromatic's `forcedColors`) to see it.
 */
export const ForcedColours: Story = {
  parameters: { chromatic: { forcedColors: "active" } },
  render: () => <DomainList />,
  play: domainsPlay,
};

/**
 * The stamp sheet in forced colours (R9): plain system rings, each glyph in its line form in
 * CanvasText. Turn on forced colours in the browser (or Chromatic's `forcedColors`) to see it.
 */
export const StampSheetForcedColours: Story = {
  parameters: { layout: "fullscreen", chromatic: { forcedColors: "active" } },
  globals: { theme: "light" },
  render: () => <StampSheetPage />,
  play: async ({ canvasElement }) => {
    const tiles = canvasElement.querySelectorAll("[data-tile-tone]");
    await expect(tiles).toHaveLength(90 * 4 * 2);
    // Every seal carries its line form, which forced colours switches to (app-look.css).
    for (const tile of Array.from(tiles)) {
      await expect(tile.querySelector('svg > g[data-glyph-form="line"]')).not.toBeNull();
    }
  },
};
