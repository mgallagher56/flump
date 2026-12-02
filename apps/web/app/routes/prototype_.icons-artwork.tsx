/*
 * PROTOTYPE ONLY (app design prototypes branch, never merged): round six, the bespoke stamp icon
 * artwork sample (owner, 2 Dec 2026: "Redraw them now"). Twelve glyphs drawn for the stamp in three
 * takes, at 16, 20, 24 and 40px, in both themes, on a grained card and on the plain canvas, beside
 * today's library-glyph stamp. The owner picks a take before the other 61 are drawn.
 */
import type { LucideIcon } from "lucide-react";
import * as L from "lucide-react";
import type { FC } from "react";
import type { MetaFunction } from "react-router";
import { ArtOnGrid, IconArt } from "~/prototype/IconArt";
import { ART_TAKES, type ArtTake, ICON_ARTWORK, type IconArtwork } from "~/prototype/iconArtwork";

export const meta: MetaFunction = () => [{ title: "Icon artwork | Flump" }];

const SIZES = [16, 20, 24, 40] as const;
const byId = (id: string) => ICON_ARTWORK.find((a) => a.id === id) as IconArtwork;

const lucide = (name: string): LucideIcon =>
  ((L as unknown as Record<string, LucideIcon>)[name] ?? L.Circle) as LucideIcon;

/** Today's stamp: the library glyph pressed into the seal (the round five CSS). */
const Today: FC<{ art: IconArtwork; size: number }> = ({ art, size }) => {
  const Icon = lucide(art.lucide);
  return (
    <span
      className="proto-sheet__tile"
      data-size={size}
      data-tile-tone={art.tone}
      style={{ width: size, height: size }}
    >
      <Icon aria-hidden="true" size={Math.round(size * (size <= 20 ? 0.78 : 0.58))} />
    </span>
  );
};

const SURFACES = [
  { dark: false, surface: "canvas", title: "Light (mint), plain canvas" },
  { dark: false, surface: "card", title: "Light (mint), grained card" },
  { dark: true, surface: "canvas", title: "Dark (Midnight), plain canvas" },
  { dark: true, surface: "card", title: "Dark (Midnight), grained card" },
] as const;

const Panel: FC<{ take: ArtTake; dark: boolean; surface: string; title: string }> = ({
  take,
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
          {SIZES.map((s, i) => (
            <th className={i === 0 ? "art-table__today" : undefined} key={`t${s}`} scope="col">
              {i === 0 ? `Today ${s}` : s}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {ICON_ARTWORK.map((art) => (
          <tr key={art.id}>
            <th scope="row">
              {art.label}
              <span className="art-table__use">{art.use}</span>
            </th>
            {SIZES.map((s) => (
              <td key={s}>
                <IconArt art={art} size={s} take={take} />
              </td>
            ))}
            {SIZES.map((s, i) => (
              <td className={i === 0 ? "art-table__today" : undefined} key={`t${s}`}>
                <Today art={art} size={s} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** The take in place: a filled button, an outline button, a notice, a nav row, an empty state. */
const InUse: FC<{ take: ArtTake; dark: boolean }> = ({ take, dark }) => (
  <div
    className={`proto-sheet__panel art-panel art-use${dark ? " dark" : ""}`}
    data-art-surface="card"
    data-proto-icons-scope="stamp"
    data-theme={dark ? "dark" : undefined}
  >
    <p className="proto-sheet__panel-title">In use, {dark ? "Midnight" : "mint"}</p>
    <div className="art-use__row">
      <span className="art-btn art-btn--primary">
        <L.Plus aria-hidden="true" size={16} strokeWidth={2.25} />
        Add account
      </span>
      <span className="art-btn">
        <IconArt art={byId("delete")} size={16} take={take} />
        Delete
      </span>
      <span className="art-link">
        See all
        <L.ChevronRight aria-hidden="true" size={16} />
      </span>
    </div>
    <div className="art-notice">
      <IconArt art={byId("info")} size={20} take={take} />
      <span>Your pension figure uses the value from your last check-in.</span>
    </div>
    <div className="art-nav">
      {(["home", "accounts", "savings", "debt", "pension"] as const).map((id) => (
        <span className="art-nav__item" key={id}>
          <IconArt art={byId(id)} size={24} take={take} />
          {byId(id).label}
        </span>
      ))}
    </div>
    <div className="art-empty">
      <IconArt art={byId("empty")} size={40} take={take} />
      <span>
        <strong>No savings added yet</strong>
        <br />
        Add an account to see it here.
      </span>
    </div>
  </div>
);

export default function PrototypeIconArtwork() {
  return (
    <div className="proto-sheet art-sheet">
      <h1>Icon artwork</h1>
      <p className="proto-index__lead">
        A sample of {ICON_ARTWORK.length} of the 73 icons, redrawn as stamp artwork instead of the
        library glyphs pressed into a seal. Three takes on what "stamped" means when the glyph is
        drawn for it, each at 16, 20, 24 and 40px, in mint and Midnight, on the plain canvas and on
        a grained card, with today's stamp beside it. Pick a take and the other 61 are drawn to
        match.
      </p>

      <section aria-labelledby="art-grid" className="proto-sheet__option">
        <h2 id="art-grid">The grid</h2>
        <p className="proto-index__note">
          Every glyph is path data on a 24-unit grid, one source for web and native: live area 2 to
          22, keylines a radius-9 circle and an 18-unit square, one stroke of 2 units with round
          caps and joins, 2-unit outer corners. The line form (takes A and C) and the solid form
          (take B) share their outlines; the solid form cuts its detail out of the ink at the same
          weight. Drawn for the stamp: three columns on the bank, six flat-topped cog teeth, a
          simpler piggy bank, a sprout with a ground line.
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
                {ICON_ARTWORK.map((art) => (
                  <figure className="art-grids__item" key={art.id}>
                    <ArtOnGrid art={art} form="line" px={72} />
                    <ArtOnGrid art={art} form="solid" px={72} />
                    <figcaption>{art.label}</figcaption>
                  </figure>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {ART_TAKES.map((t) => (
        <section
          aria-labelledby={`take-${t.id}`}
          className="proto-sheet__option"
          data-art-take-section={t.id}
          key={t.id}
        >
          <h2 id={`take-${t.id}`}>{t.name}</h2>
          <p className="proto-index__note">{t.note}</p>
          <div className="proto-sheet__panels art-panels">
            {SURFACES.map((s) => (
              <Panel key={`${s.dark}-${s.surface}`} take={t.id} {...s} />
            ))}
          </div>
          <div className="proto-sheet__panels art-panels">
            <InUse dark={false} take={t.id} />
            <InUse dark take={t.id} />
          </div>
        </section>
      ))}

      <section aria-labelledby="art-rules" className="proto-sheet__option">
        <h2 id="art-rules">Rules held in every take</h2>
        <ul className="proto-index__note art-rules">
          <li>
            No ring at 16 and 20px; the glyph is larger there. The ring (or seal edge) starts at
            24px.
          </li>
          <li>
            Colour names the area only. Debt is apricot, never rose; status icons are neutral.
          </li>
          <li>
            Direction glyphs (chevrons, arrows, close, tick, external link, minus) and glyphs on a
            filled primary button stay plain lines in all three takes. None of the takes makes a
            case otherwise: a seal or a solid glyph on a filled button fights the fill, and a
            pressed chevron at 16px reads worse than a plain one.
          </li>
          <li>
            Forced colours: the artwork is hidden and the plain line glyph is drawn in the system
            text colour.
          </li>
          <li>Reduced motion: nothing here moves.</li>
        </ul>
      </section>
    </div>
  );
}
