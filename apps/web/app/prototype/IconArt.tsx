/*
 * PROTOTYPE ONLY (app design prototypes branch, never merged): draws one bespoke stamp icon in one
 * of the three takes, at one size, from the path data in iconArtwork.ts. Everything is vector:
 * circles, paths, one gradient and masks, so the same drawing exports to web and native.
 *
 * Every icon also carries the plain line glyph, shown only in forced colours (the art is hidden
 * there), so Windows High Contrast always gets a plain glyph in the system text colour.
 */
import { type FC, type ReactNode, useId } from "react";
import { type ArtTake, circle, type IconArtwork, INK_SPECKS, scallopedSeal } from "./iconArtwork";

/** Mask luminance, not colour: white keeps the ink, black cuts it away. */
const MASK_KEEP = "white";
const MASK_CUT = "black";

const at = (s: number) => `translate(12 12) scale(${s}) translate(-12 -12)`;

const lines = (art: IconArtwork, stroke: string, width: number): ReactNode =>
  art.line.map((d) => (
    <path
      d={d}
      fill="none"
      key={d}
      style={{ stroke }}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={width}
    />
  ));

/** Debossed line: paper seal, ring at 24px and up, every stroke with a lit lower edge. */
const Deboss: FC<{ art: IconArtwork; size: number; uid: string }> = ({ art, size, uid }) => {
  const big = size >= 24;
  const s = big ? 0.6 : 0.8;
  return (
    <>
      <defs>
        <radialGradient cx="40%" cy="30%" id={`paper-${uid}`} r="75%">
          <stop offset="0" style={{ stopColor: "var(--a-paper-hi)" }} />
          <stop offset="0.72" style={{ stopColor: "var(--a-paper)" }} />
        </radialGradient>
      </defs>
      <circle cx="12" cy="12" fill={`url(#paper-${uid})`} r="12" />
      {big ? (
        <>
          <circle
            cx="12"
            cy="12"
            fill="none"
            r="10.45"
            style={{ stroke: "var(--a-hi)" }}
            strokeWidth="0.4"
          />
          <circle
            cx="12"
            cy="12"
            fill="none"
            r="9.9"
            style={{ stroke: "var(--a-ring)" }}
            strokeWidth="0.55"
          />
        </>
      ) : null}
      <g transform={at(s)}>
        {big ? <g transform="translate(0 0.9)">{lines(art, "var(--a-hi)", 2.3)}</g> : null}
        {big ? <g transform="translate(0 -0.6)">{lines(art, "var(--a-lo)", 2.3)}</g> : null}
        {lines(art, "var(--a-ink)", 2.3)}
      </g>
    </>
  );
};

/** Inked rubber stamp: solid glyph in flat ink, detail cut out, ring at 24px and up. */
const Ink: FC<{ art: IconArtwork; size: number; uid: string }> = ({ art, size, uid }) => {
  const big = size >= 24;
  const s = big ? 0.64 : 0.92;
  const { fill, ink = [], inkWidth = 2, cut = [], cutWidth = 2, hole = [] } = art.solid;
  return (
    <>
      <mask height="24" id={`cut-${uid}`} maskUnits="userSpaceOnUse" width="24" x="0" y="0">
        <rect fill={MASK_KEEP} height="24" width="24" />
        <g transform={at(s)}>
          {cut.map((d) => (
            <path
              d={d}
              fill="none"
              key={d}
              stroke={MASK_CUT}
              strokeLinecap="round"
              strokeWidth={cutWidth}
            />
          ))}
          {hole.map((d) => (
            <path d={d} fill={MASK_CUT} key={d} />
          ))}
        </g>
        {size >= 40 ? INK_SPECKS.map((d) => <path d={d} fill={MASK_CUT} key={d} />) : null}
      </mask>
      <g mask={`url(#cut-${uid})`} style={{ color: "var(--a-ink)" }}>
        {big ? (
          <circle cx="12" cy="12" fill="none" r="11" stroke="currentColor" strokeWidth="1.1" />
        ) : null}
        <g transform={at(s)}>
          {fill.map((d) => (
            <path d={d} fill="currentColor" key={d} />
          ))}
          {ink.map((d) => (
            <path
              d={d}
              fill="none"
              key={d}
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth={inkWidth}
            />
          ))}
        </g>
      </g>
    </>
  );
};

/** Cut-out seal: a disc of ink with the line glyph cut through it. */
const Seal: FC<{ art: IconArtwork; size: number; uid: string }> = ({ art, size, uid }) => {
  const big = size >= 24;
  const edge = size >= 40 ? scallopedSeal() : circle(12, 12, 12);
  const s = big ? 0.55 : 0.66;
  const w = big ? 2.5 : 2.6;
  return (
    <>
      <mask height="24" id={`seal-${uid}`} maskUnits="userSpaceOnUse" width="24" x="0" y="0">
        <path d={edge} fill={MASK_KEEP} />
        {big ? (
          <circle
            cx="12"
            cy="12"
            fill="none"
            r={size >= 40 ? 9.3 : 10.1}
            stroke={MASK_CUT}
            strokeWidth="0.55"
          />
        ) : null}
        <g transform={at(s)}>{lines(art, MASK_CUT, w)}</g>
      </mask>
      <rect height="24" mask={`url(#seal-${uid})`} style={{ fill: "var(--a-ink)" }} width="24" />
    </>
  );
};

export const IconArt: FC<{ art: IconArtwork; take: ArtTake; size: number }> = ({
  art,
  take,
  size,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <span
      className="art"
      data-art={art.id}
      data-art-tone={art.tone}
      data-size={size}
      data-take={take}
      style={{ width: size, height: size }}
    >
      <svg aria-hidden="true" focusable="false" height={size} viewBox="0 0 24 24" width={size}>
        <g className="art-take">
          {take === "deboss" ? <Deboss art={art} size={size} uid={uid} /> : null}
          {take === "ink" ? <Ink art={art} size={size} uid={uid} /> : null}
          {take === "seal" ? <Seal art={art} size={size} uid={uid} /> : null}
        </g>
        <g className="art-plain" transform={at(0.92)}>
          {lines(art, "currentColor", 2)}
        </g>
      </svg>
    </span>
  );
};

/** The glyph alone on its grid, with the keylines, for the construction panel. */
export const ArtOnGrid: FC<{ art: IconArtwork; form: "line" | "solid"; px: number }> = ({
  art,
  form,
  px,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const { fill, ink = [], inkWidth = 2, cut = [], cutWidth = 2, hole = [] } = art.solid;
  const ticks = Array.from({ length: 25 }, (_, i) => i);
  return (
    <svg
      aria-hidden="true"
      className="art-grid"
      focusable="false"
      height={px}
      viewBox="0 0 24 24"
      width={px}
    >
      <g className="art-grid__lines">
        {ticks.map((i) => (
          <path d={`M${i} 0V24M0 ${i}H24`} key={i} />
        ))}
      </g>
      <g className="art-grid__keys">
        <rect height="20" width="20" x="2" y="2" />
        <rect height="18" rx="2" width="18" x="3" y="3" />
        <circle cx="12" cy="12" r="9" />
      </g>
      {form === "line" ? (
        <g className="art-grid__glyph">{lines(art, "currentColor", 2)}</g>
      ) : (
        <>
          <mask height="24" id={`g-${uid}`} maskUnits="userSpaceOnUse" width="24" x="0" y="0">
            <rect fill={MASK_KEEP} height="24" width="24" />
            {cut.map((d) => (
              <path
                d={d}
                fill="none"
                key={d}
                stroke={MASK_CUT}
                strokeLinecap="round"
                strokeWidth={cutWidth}
              />
            ))}
            {hole.map((d) => (
              <path d={d} fill={MASK_CUT} key={d} />
            ))}
          </mask>
          <g className="art-grid__glyph" mask={`url(#g-${uid})`}>
            {fill.map((d) => (
              <path d={d} fill="currentColor" key={d} />
            ))}
            {ink.map((d) => (
              <path
                d={d}
                fill="none"
                key={d}
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth={inkWidth}
              />
            ))}
          </g>
        </>
      )}
    </svg>
  );
};
