import { colorVar } from "../tokens";
import type { BrandTokens } from "../tokens";

export function renderOrbTonesDiagram(_tokens: BrandTokens): string {
  const tones = [
    {
      label: "Sky",
      role: "Primary orb highlight",
      shortRole: "Primary highlight",
      cssVar: colorVar("orb.skyTeal.core"),
      cx: 96,
      nx: 88,
      ny: 100,
    },
    {
      label: "Teal",
      role: "Alternating bubble tone",
      shortRole: "Alternating tone",
      cssVar: colorVar("orb.skyTeal.shade"),
      cx: 246,
      nx: 232,
      ny: 100,
    },
    {
      label: "Violet",
      role: "Secondary orb highlight",
      shortRole: "Secondary highlight",
      cssVar: colorVar("orb.violetRose.core"),
      cx: 414,
      nx: 88,
      ny: 310,
    },
    {
      label: "Rose",
      role: "Warm orb rim tone",
      shortRole: "Warm rim tone",
      cssVar: colorVar("orb.violetRose.shade"),
      cx: 564,
      nx: 232,
      ny: 310,
    },
  ];

  const defs = (prefix: string) =>
    tones
      .map(
        (t, i) => `
      <radialGradient id="${prefix}-body-${i}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${t.cssVar}" stop-opacity="0.14"/>
        <stop offset="55%" stop-color="${t.cssVar}" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="${t.cssVar}" stop-opacity="0.78"/>
      </radialGradient>
      <radialGradient id="${prefix}-caustic-${i}" cx="66%" cy="78%" r="44%">
        <stop offset="0%" stop-color="${t.cssVar}" stop-opacity="0.52"/>
        <stop offset="100%" stop-color="${t.cssVar}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${prefix}-spec-${i}" cx="31%" cy="24%" r="22%">
        <stop offset="0%" stop-color="${colorVar("logo.glint")}" stop-opacity="0.92"/>
        <stop offset="45%" stop-color="${colorVar("logo.glint")}" stop-opacity="0.3"/>
        <stop offset="100%" stop-color="${colorVar("logo.glint")}" stop-opacity="0"/>
      </radialGradient>`,
      )
      .join("");

  const orbsMarkup = tones
    .map((t, i) => {
      const cy = 112;
      const r = 44;
      return `
      <g>
        <ellipse cx="${t.cx}" cy="${cy + r + 14}" rx="${r * 0.85}" ry="8" fill="${t.cssVar}" fill-opacity="0.24"/>
        <circle cx="${t.cx}" cy="${cy}" r="${r}" fill="${colorVar("surface.card")}"/>
        <circle cx="${t.cx}" cy="${cy}" r="${r}" fill="url(#diag-orb-w-body-${i})"/>
        <circle cx="${t.cx}" cy="${cy}" r="${r}" fill="url(#diag-orb-w-caustic-${i})"/>
        <circle cx="${t.cx}" cy="${cy}" r="${r}" fill="url(#diag-orb-w-spec-${i})"/>
        <circle cx="${t.cx}" cy="${cy}" r="${r}" fill="none" stroke="${t.cssVar}" stroke-opacity="0.55" stroke-width="1.25"/>
        <text x="${t.cx}" y="192" text-anchor="middle" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="13" font-weight="600">${t.label}</text>
        <text x="${t.cx}" y="210" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">${t.role}</text>
      </g>`;
    })
    .join("");

  const narrowOrbs = tones
    .map((t, i) => {
      const r = 34;
      return `
      <g>
        <ellipse cx="${t.nx}" cy="${t.ny + r + 10}" rx="${r * 0.85}" ry="6" fill="${t.cssVar}" fill-opacity="0.24"/>
        <circle cx="${t.nx}" cy="${t.ny}" r="${r}" fill="${colorVar("surface.card")}"/>
        <circle cx="${t.nx}" cy="${t.ny}" r="${r}" fill="url(#diag-orb-n-body-${i})"/>
        <circle cx="${t.nx}" cy="${t.ny}" r="${r}" fill="url(#diag-orb-n-caustic-${i})"/>
        <circle cx="${t.nx}" cy="${t.ny}" r="${r}" fill="url(#diag-orb-n-spec-${i})"/>
        <circle cx="${t.nx}" cy="${t.ny}" r="${r}" fill="none" stroke="${t.cssVar}" stroke-opacity="0.55" stroke-width="1.25"/>
        <text x="${t.nx}" y="${t.ny + 60}" text-anchor="middle" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="13" font-weight="600">${t.label}</text>
        <text x="${t.nx}" y="${t.ny + 78}" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12">${t.shortRole}</text>
      </g>`;
    })
    .join("");

  return `<figure class="diagram-figure" data-diagram="orb-tones">
    <svg class="diagram-svg-wide" viewBox="0 0 660 244" role="img" aria-labelledby="diag-orb-tones-title diag-orb-tones-desc">
      <title id="diag-orb-tones-title">The four orb tones</title>
      <desc id="diag-orb-tones-desc">Four glass orb spheres side by side: sky and teal on the left, violet and rose on the right.</desc>
      <defs>${defs("diag-orb-w")}</defs>
      <rect x="1" y="1" width="658" height="242" rx="14" fill="${colorVar("surface.subtle")}" stroke="${colorVar("border")}" stroke-width="1"/>
      <rect x="18" y="18" width="302" height="210" rx="12" fill="${colorVar("surface.card")}" stroke="${colorVar("border.subtle")}"/>
      <rect x="340" y="18" width="302" height="210" rx="12" fill="${colorVar("surface.card")}" stroke="${colorVar("border.subtle")}"/>
      <text x="169" y="42" text-anchor="middle" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="11.5" font-weight="600">Sky and teal pair</text>
      <text x="491" y="42" text-anchor="middle" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="11.5" font-weight="600">Violet and rose pair</text>
      ${orbsMarkup}
    </svg>
    <svg class="diagram-svg-narrow" viewBox="0 0 320 420" role="img" aria-labelledby="diag-orb-tones-n-title diag-orb-tones-n-desc">
      <title id="diag-orb-tones-n-title">The four orb tones</title>
      <desc id="diag-orb-tones-n-desc">Four glass orb spheres arranged in two pairs: sky and teal on top, violet and rose below.</desc>
      <defs>${defs("diag-orb-n")}</defs>
      <rect x="1" y="1" width="318" height="418" rx="12" fill="${colorVar("surface.subtle")}" stroke="${colorVar("border")}" stroke-width="1"/>
      <rect x="14" y="14" width="292" height="188" rx="12" fill="${colorVar("surface.card")}" stroke="${colorVar("border.subtle")}"/>
      <rect x="14" y="218" width="292" height="188" rx="12" fill="${colorVar("surface.card")}" stroke="${colorVar("border.subtle")}"/>
      <text x="160" y="38" text-anchor="middle" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="12.5" font-weight="600">Sky and teal pair</text>
      <text x="160" y="242" text-anchor="middle" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="12.5" font-weight="600">Violet and rose pair</text>
      ${narrowOrbs}
    </svg>
    <figcaption class="diagram-caption">
      The four orb tones used on the marketing site and the three-bubble mark. Violet and rose stay strictly on orb-like elements, small area markers and the logo.
    </figcaption>
  </figure>`;
}
