import { colorVar } from "../tokens";
import type { BrandTokens } from "../tokens";

export function renderRadiusScaleDiagram(tokens: BrandTokens): string {
  const r = tokens.native.radii;

  const wideNested = [
    {
      x: 24,
      y: 24,
      w: 392,
      h: 272,
      rx: r.tray,
      label: `Tray ${r.tray}px`,
      fill: colorVar("surface.card"),
    },
    {
      x: 46,
      y: 54,
      w: 348,
      h: 220,
      rx: r.card,
      label: `Card ${r.card}px`,
      fill: colorVar("primary.subtle"),
    },
    {
      x: 68,
      y: 84,
      w: 304,
      h: 168,
      rx: r.lg,
      label: `Tile ${r.lg}px`,
      fill: colorVar("surface.card"),
    },
    {
      x: 90,
      y: 114,
      w: 260,
      h: 116,
      rx: r.control,
      label: `Control ${r.control}px`,
      fill: colorVar("surface.subtle"),
    },
    {
      x: 112,
      y: 144,
      w: 216,
      h: 64,
      rx: r.sm,
      label: `Small ${r.sm}px`,
      fill: colorVar("surface.card"),
    },
    {
      x: 134,
      y: 170,
      w: 172,
      h: 28,
      rx: r.xs,
      label: `Tag ${r.xs}px`,
      fill: colorVar("primary.subtle"),
    },
  ];

  const wideShapes = wideNested
    .map(
      (item, idx) => `
      <rect x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" rx="${item.rx}" fill="${item.fill}" stroke="${colorVar("primary")}" stroke-width="1.25"/>
      <text x="${item.x + 12}" y="${item.y + 19}" fill="${colorVar("text.primary")}" font-family="var(--font-body)" font-size="${idx === 5 ? 11.5 : 12}" font-weight="600" style="font-variant-numeric:tabular-nums">${item.label}</text>`,
    )
    .join("");

  const narrowNested = [
    {
      x: 18,
      y: 42,
      w: 284,
      h: 240,
      rx: r.tray,
      label: `Tray ${r.tray}px`,
      fill: colorVar("surface.card"),
    },
    {
      x: 34,
      y: 68,
      w: 252,
      h: 196,
      rx: r.card,
      label: `Card ${r.card}px`,
      fill: colorVar("primary.subtle"),
    },
    {
      x: 50,
      y: 94,
      w: 220,
      h: 152,
      rx: r.lg,
      label: `Tile ${r.lg}px`,
      fill: colorVar("surface.card"),
    },
    {
      x: 66,
      y: 120,
      w: 188,
      h: 108,
      rx: r.control,
      label: `Control ${r.control}px`,
      fill: colorVar("surface.subtle"),
    },
    {
      x: 82,
      y: 146,
      w: 156,
      h: 64,
      rx: r.sm,
      label: `Small ${r.sm}px`,
      fill: colorVar("surface.card"),
    },
    {
      x: 98,
      y: 172,
      w: 124,
      h: 28,
      rx: r.xs,
      label: `Tag ${r.xs}px`,
      fill: colorVar("primary.subtle"),
    },
  ];

  const narrowShapes = narrowNested
    .map(
      (item) => `
      <rect x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" rx="${item.rx}" fill="${item.fill}" stroke="${colorVar("primary")}" stroke-width="1.25"/>
      <text x="${item.x + 10}" y="${item.y + 19}" fill="${colorVar("text.primary")}" font-family="var(--font-body)" font-size="12" font-weight="600" style="font-variant-numeric:tabular-nums">${item.label}</text>`,
    )
    .join("");

  return `<figure class="diagram-figure" data-diagram="radius-scale">
    <svg class="diagram-svg-wide" viewBox="0 0 680 456" role="img" aria-labelledby="diag-rad-title diag-rad-desc">
      <title id="diag-rad-title">Nested corner radii</title>
      <desc id="diag-rad-desc">Concentric rounded shapes from 24 pixel trays down to 4 pixel tags, with square 0 pixel and full pill shapes beside them, and the 20 pixel panel and the marketing site's 28 pixel showcase card below.</desc>
      <rect x="1" y="1" width="678" height="454" rx="14" fill="${colorVar("surface.subtle")}" stroke="${colorVar("border")}"/>
      ${wideShapes}
      <rect x="448" y="24" width="208" height="124" rx="14" fill="${colorVar("surface.card")}" stroke="${colorVar("border")}"/>
      <rect x="470" y="54" width="164" height="44" rx="0" fill="${colorVar("primary.subtle")}" stroke="${colorVar("primary")}" stroke-width="1.25"/>
      <text x="552" y="81" text-anchor="middle" fill="${colorVar("text.primary")}" font-family="var(--font-body)" font-size="12" font-weight="600">Square ${r.none}px</text>
      <text x="552" y="128" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11.5">Flush dividers and edges</text>

      <rect x="448" y="172" width="208" height="124" rx="14" fill="${colorVar("surface.card")}" stroke="${colorVar("border")}"/>
      <rect x="470" y="202" width="164" height="44" rx="22" fill="${colorVar("primary.subtle")}" stroke="${colorVar("primary")}" stroke-width="1.25"/>
      <text x="552" y="229" text-anchor="middle" fill="${colorVar("text.primary")}" font-family="var(--font-body)" font-size="12" font-weight="600">Pill (full)</text>
      <text x="552" y="276" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11.5">Status badges and switches</text>

      <text x="24" y="338" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="12.5" font-weight="700">Marketing site cards</text>
      <rect x="24" y="352" width="300" height="80" rx="${r.panel}" fill="${colorVar("surface.card")}" stroke="${colorVar("primary")}" stroke-width="1.25"/>
      <text x="48" y="384" fill="${colorVar("text.primary")}" font-family="var(--font-body)" font-size="12" font-weight="600" style="font-variant-numeric:tabular-nums">Panel ${r.panel}px</text>
      <text x="48" y="408" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11.5">Fact, depth and AI cards</text>
      <rect x="356" y="352" width="300" height="80" rx="${r.showcase}" fill="${colorVar("surface.card")}" stroke="${colorVar("primary")}" stroke-width="1.25"/>
      <text x="384" y="384" fill="${colorVar("text.primary")}" font-family="var(--font-body)" font-size="12" font-weight="600" style="font-variant-numeric:tabular-nums">Showcase ${r.showcase}px</text>
      <text x="384" y="408" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11.5">The closing card</text>
    </svg>
    <svg class="diagram-svg-narrow" viewBox="0 0 320 486" role="img" aria-labelledby="diag-rad-n-title diag-rad-n-desc">
      <title id="diag-rad-n-title">Nested corner radii</title>
      <desc id="diag-rad-n-desc">Concentric rounded shapes from 24 pixel trays down to 4 pixel tags, with square and pill shapes below, then the panel card and the marketing site's showcase card.</desc>
      <rect x="1" y="1" width="318" height="484" rx="12" fill="${colorVar("surface.subtle")}" stroke="${colorVar("border")}"/>
      <text x="18" y="26" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="12.5" font-weight="700">Nested corner scale</text>
      ${narrowShapes}
      <rect x="18" y="302" width="134" height="64" rx="0" fill="${colorVar("surface.card")}" stroke="${colorVar("primary")}" stroke-width="1.25"/>
      <text x="85" y="338" text-anchor="middle" fill="${colorVar("text.primary")}" font-family="var(--font-body)" font-size="12" font-weight="600">Square ${r.none}px</text>
      <rect x="168" y="302" width="134" height="64" rx="32" fill="${colorVar("surface.card")}" stroke="${colorVar("primary")}" stroke-width="1.25"/>
      <text x="235" y="338" text-anchor="middle" fill="${colorVar("text.primary")}" font-family="var(--font-body)" font-size="12" font-weight="600">Pill (full)</text>

      <text x="18" y="398" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="12.5" font-weight="700">Marketing site cards</text>
      <rect x="18" y="410" width="134" height="60" rx="${r.panel}" fill="${colorVar("surface.card")}" stroke="${colorVar("primary")}" stroke-width="1.25"/>
      <text x="85" y="445" text-anchor="middle" fill="${colorVar("text.primary")}" font-family="var(--font-body)" font-size="12" font-weight="600">Panel ${r.panel}px</text>
      <rect x="168" y="410" width="134" height="60" rx="${r.showcase}" fill="${colorVar("surface.card")}" stroke="${colorVar("primary")}" stroke-width="1.25"/>
      <text x="235" y="445" text-anchor="middle" fill="${colorVar("text.primary")}" font-family="var(--font-body)" font-size="12" font-weight="600">Showcase ${r.showcase}px</text>
    </svg>
    <figcaption class="diagram-caption">
      A nested shape always uses a smaller corner radius than the container around it, stepping cleanly from 24 pixels down to 4. Softer card radii sit beside them: the 20 pixel panel for app cards and marketing panels, and the marketing site's 28 pixel showcase card.
    </figcaption>
  </figure>`;
}
