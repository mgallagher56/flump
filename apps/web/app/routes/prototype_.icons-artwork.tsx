/*
 * PROTOTYPE ONLY (app design prototypes branch, never merged): the bespoke stamp icon set, take B
 * "inked rubber stamp" (owner, 2 Dec 2026: "I like B"), all 73 glyphs at 16, 20, 24 and 40px, in
 * mint and Midnight, on the plain canvas and on a grained card, beside today's library-glyph stamp.
 * The owner approves the full set here before anything is built (production slice W6).
 */
import type { LucideIcon } from "lucide-react";
import * as L from "lucide-react";
import type { FC } from "react";
import type { MetaFunction } from "react-router";
import { ArtOnGrid, IconArt } from "~/prototype/IconArt";
import { ART_GROUPS, type ArtGroup, GLYPHS, type Glyph } from "~/prototype/iconArtwork";

export const meta: MetaFunction = () => [{ title: "Icon artwork | Flump" }];

const SIZES = [16, 20, 24, 40] as const;
const byName = (n: string) => GLYPHS.find((g) => g.lucide === n) as Glyph;

const lucide = (name: string): LucideIcon =>
  ((L as unknown as Record<string, LucideIcon>)[name] ?? L.Circle) as LucideIcon;

/** Today's stamp: the library glyph pressed into the seal (the round five CSS). */
const Today: FC<{ glyph: Glyph; size: number }> = ({ glyph, size }) => {
  const Icon = lucide(glyph.lucide);
  return (
    <span
      className="proto-sheet__tile"
      data-proto-today=""
      data-size={size}
      data-tile-tone={glyph.tone === "neutral" ? "neutral" : glyph.tone}
      style={{ width: size, height: size }}
    >
      <Icon aria-hidden="true" size={Math.round(size * (size <= 20 ? 0.78 : 0.58))} />
    </span>
  );
};

const SURFACES = [
  { dark: false, surface: "canvas", title: "Mint, plain canvas" },
  { dark: false, surface: "card", title: "Mint, grained card" },
  { dark: true, surface: "canvas", title: "Midnight, plain canvas" },
  { dark: true, surface: "card", title: "Midnight, grained card" },
] as const;

const Panel: FC<{ group: ArtGroup; dark: boolean; surface: string; title: string }> = ({
  group,
  dark,
  surface,
  title,
}) => (
  <div
    className={`proto-sheet__panel art-panel${dark ? " dark" : ""}`}
    data-art-surface={surface}
    data-proto-icons-scope="stamp"
    data-theme={dark ? "dark" : undefined}
  >
    <p className="proto-sheet__panel-title">{title}</p>
    <table className="proto-sheet__table art-table">
      <thead>
        <tr>
          <th scope="col">Icon</th>
          {SIZES.map((s) => (
            <th key={s} scope="col">
              {s}
            </th>
          ))}
          <th className="art-table__today" scope="col">
            Today 16
          </th>
          <th scope="col">24</th>
        </tr>
      </thead>
      <tbody>
        {GLYPHS.filter((g) => g.group === group).map((g) => (
          <tr data-art-row={g.lucide} key={g.lucide}>
            <th scope="row">{g.label}</th>
            {SIZES.map((s) => (
              <td key={s}>
                <IconArt glyph={g} size={s} />
              </td>
            ))}
            <td className="art-table__today">
              <Today glyph={g} size={16} />
            </td>
            <td>
              <Today glyph={g} size={24} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** Every icon at 16px with no label, as it must read on its own. */
const Unlabelled: FC<{ dark: boolean; surface: string }> = ({ dark, surface }) => (
  <div
    className={`proto-sheet__panel art-panel${dark ? " dark" : ""}`}
    data-art-surface={surface}
    data-theme={dark ? "dark" : undefined}
  >
    <p className="proto-sheet__panel-title">
      {dark ? "Midnight" : "Mint"}, {surface === "card" ? "grained card" : "plain canvas"}, 16px
    </p>
    <div className="art-strip">
      {GLYPHS.map((g) => (
        <IconArt glyph={g} key={g.lucide} size={16} />
      ))}
    </div>
  </div>
);

/** Neighbours that must not be mistaken for each other. */
const PAIRS: readonly (readonly string[])[] = [
  ["PiggyBank", "Coins", "Sprout", "ChartLine"],
  ["CreditCard", "HandCoins", "GraduationCap", "ShieldCheck"],
  ["Landmark", "Wallet", "WalletCards", "CreditCard"],
  ["Info", "CircleAlert", "TriangleAlert", "CircleCheck", "Circle"],
  ["Eye", "EyeOff", "List", "Receipt"],
  ["CircleDashed", "Clock", "History", "RotateCcw"],
  ["Calendar", "CalendarCheck", "CalendarDays"],
  ["Copy", "ClipboardCopy", "ClipboardList", "FileText"],
  ["Monitor", "Laptop", "Sun", "Moon"],
  ["House", "Building2", "Briefcase"],
  ["UserRound", "Users", "UserPlus", "UserX"],
  ["Download", "Upload", "TrendingUp", "TrendingDown"],
];

const Pairs: FC<{ dark: boolean }> = ({ dark }) => (
  <div
    className={`proto-sheet__panel art-panel${dark ? " dark" : ""}`}
    data-art-surface="card"
    data-theme={dark ? "dark" : undefined}
  >
    <p className="proto-sheet__panel-title">{dark ? "Midnight" : "Mint"}, at 16 and 20px</p>
    {PAIRS.map((set) => (
      <div className="art-pairs" key={set.join()}>
        {[16, 20].map((s) => (
          <span className="art-pairs__size" key={s}>
            {set.map((n) => (
              <IconArt glyph={byName(n)} key={n} size={s} />
            ))}
          </span>
        ))}
        <span className="art-pairs__names">
          {set.map((n) => byName(n).label.split(",")[0]).join(" · ")}
        </span>
      </div>
    ))}
  </div>
);

/** The set in place: a filled button, an outline button, a notice, a nav row, an empty state. */
const InUse: FC<{ dark: boolean }> = ({ dark }) => (
  <div
    className={`proto-sheet__panel art-panel art-use${dark ? " dark" : ""}`}
    data-art-surface="card"
    data-theme={dark ? "dark" : undefined}
  >
    <p className="proto-sheet__panel-title">In use, {dark ? "Midnight" : "mint"}</p>
    <div className="art-use__row">
      <span className="art-btn art-btn--primary">
        <IconArt glyph={byName("Plus")} size={16} variant="line" />
        Add account
      </span>
      <span className="art-btn">
        <IconArt glyph={byName("Trash2")} size={16} />
        Delete
      </span>
      <span className="art-link">
        See all
        <L.ChevronRight aria-hidden="true" size={16} />
      </span>
    </div>
    <div className="art-notice">
      <IconArt glyph={byName("Info")} size={20} />
      <span>Your pension figure uses the value from your last check-in.</span>
    </div>
    <div className="art-nav">
      {(["House", "Landmark", "Wallet", "PiggyBank", "CreditCard", "Coins"] as const).map((n) => (
        <span className="art-nav__item" key={n}>
          <IconArt glyph={byName(n)} size={24} />
          {byName(n).label.split(",")[0]}
        </span>
      ))}
    </div>
    <div className="art-empty">
      <IconArt glyph={byName("Inbox")} size={40} />
      <span>
        <strong>No savings added yet</strong>
        <br />
        Add an account to see it here.
      </span>
    </div>
  </div>
);

export default function PrototypeIconArtwork() {
  const simplified = GLYPHS.filter((g) => g.simplified);
  const unlabelled = GLYPHS.filter((g) => g.unlabelled);
  return (
    <div className="proto-sheet art-sheet">
      <h1>Icon artwork</h1>
      <p className="proto-index__lead">
        The full set, {GLYPHS.length} icons, redrawn as inked rubber stamps (take B): flat ink
        straight on the surface, detail cut out of the ink. No ring at 16 and 20px, a thin inked
        ring from 24px, a few specks on the ring at 40px. Each at 16, 20, 24 and 40px, in mint and
        Midnight, on the plain canvas and on a grained card, with today's stamp beside it.
      </p>

      <section aria-labelledby="art-grid" className="proto-sheet__option">
        <h2 id="art-grid">The grid</h2>
        <p className="proto-index__note">
          One drawing per icon on a 24-unit grid: live area 2 to 22, a radius-9 circle and an
          18-unit square as keylines, one 2-unit stroke with round caps and joins, 2-unit outer
          corners. The line form (left of each pair) strokes every part; the solid form (right)
          fills the bodies and cuts the detail out of the ink. The same path data draws the sheet,
          the screens and, later, the native app.
        </p>
        <div className="proto-sheet__panels">
          {[false, true].map((dark) => (
            <div
              className={`proto-sheet__panel${dark ? " dark" : ""}`}
              data-theme={dark ? "dark" : undefined}
              key={String(dark)}
            >
              <p className="proto-sheet__panel-title">{dark ? "Midnight" : "Mint"}</p>
              <div className="art-grids">
                {GLYPHS.map((g) => (
                  <figure className="art-grids__item" key={g.lucide}>
                    <ArtOnGrid form="line" glyph={g} px={56} />
                    <ArtOnGrid form="small" glyph={g} px={56} />
                    <figcaption>{g.label.split(",")[0]}</figcaption>
                  </figure>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {ART_GROUPS.map((group) => (
        <section
          aria-labelledby={`g-${group}`}
          className="proto-sheet__option"
          data-art-group={group}
          key={group}
        >
          <h2 id={`g-${group}`}>{group}</h2>
          <div className="proto-sheet__panels art-panels">
            {SURFACES.map((s) => (
              <Panel group={group} key={`${s.dark}-${s.surface}`} {...s} />
            ))}
          </div>
        </section>
      ))}

      <section aria-labelledby="art-alone" className="proto-sheet__option" data-art-check="">
        <h2 id="art-alone">At 16px, without labels</h2>
        <p className="proto-index__note">
          Every icon at its smallest, in the order of the tables above, then the neighbours that
          must not be mistaken for each other.
        </p>
        <div className="proto-sheet__panels art-panels">
          {SURFACES.map((s) => (
            <Unlabelled dark={s.dark} key={`${s.dark}-${s.surface}`} surface={s.surface} />
          ))}
        </div>
        <div className="proto-sheet__panels art-panels">
          <Pairs dark={false} />
          <Pairs dark />
        </div>
      </section>

      <section aria-labelledby="art-use" className="proto-sheet__option">
        <h2 id="art-use">In use</h2>
        <div className="proto-sheet__panels art-panels">
          <InUse dark={false} />
          <InUse dark />
        </div>
      </section>

      <section aria-labelledby="art-rules" className="proto-sheet__option">
        <h2 id="art-rules">Rules and notes</h2>
        <ul className="proto-index__note art-rules">
          <li>No ring at 16 and 20px; the thin inked ring from 24px; specks at 40px only.</li>
          <li>
            Specks sit on the ring only, never on the glyph or its cut-out detail, and never on a
            status icon, where a speck would read as damage.
          </li>
          <li>
            Colour names the area only. Debt is apricot, never rose; status icons are neutral.
          </li>
          <li>
            Plain lines stay plain: chevrons, arrows, close, tick, external link and minus keep the
            library line, and on a filled primary button the glyph is this set's line form.
          </li>
          <li>Forced colours: the line form in the system text colour.</li>
          <li>Reduced motion: nothing here moves.</li>
        </ul>
        <h3 className="art-h3">Simplified from the library glyph ({simplified.length})</h3>
        <ul className="proto-index__note art-rules">
          {simplified.map((g) => (
            <li key={g.lucide}>
              <strong>{g.label.split(",")[0]}:</strong> {g.simplified}
            </li>
          ))}
        </ul>
        <h3 className="art-h3">Carry meaning without a label ({unlabelled.length})</h3>
        <p className="proto-index__note">
          {unlabelled.map((g) => g.label.split(",")[0]).join(", ")}. All are neutral (mint ink), the
          highest-contrast ink in both themes.
        </p>
      </section>
    </div>
  );
}
