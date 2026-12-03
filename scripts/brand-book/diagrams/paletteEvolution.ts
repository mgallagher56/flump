import type { ColorKey } from "../../../packages/tokens/src/native.generated";
import { colorVar } from "../tokens";
import type { BrandTokens } from "../tokens";

interface PaletteComparisonRow {
  key: ColorKey;
  label: string;
  oldLight: string;
  oldDark: string;
}

// Historical first-look token values read from commit f80ed2fc6 (20 November 2026)
// in packages/tokens/src/native.generated.ts.
const FIRST_LOOK_ROWS: ReadonlyArray<PaletteComparisonRow> = [
  { key: "surface.canvas", label: "Page background", oldLight: "#f5f1ea", oldDark: "#1d1a17" },
  { key: "surface.card", label: "Card surface", oldLight: "#fffdf9", oldDark: "#272320" },
  { key: "surface.hero", label: "Headline panel", oldLight: "#12483f", oldDark: "#1b5448" },
  { key: "surface.contrast", label: "Footer surface", oldLight: "#22302c", oldDark: "#3a352f" },
  { key: "text.primary", label: "Main text", oldLight: "#2b2620", oldDark: "#f4efe7" },
  { key: "primary", label: "Links and icons", oldLight: "#0f6b5e", oldDark: "#6fd0ba" },
  { key: "primary.solid", label: "Primary button", oldLight: "#0f6b5e", oldDark: "#0f6b5e" },
  { key: "accent", label: "Secondary accent", oldLight: "#7a3f66", oldDark: "#dba6c9" },
  { key: "border", label: "Card border", oldLight: "#dcd4c8", oldDark: "#3b362f" },
];

export function renderPaletteEvolutionDiagram(tokens: BrandTokens): string {
  const rowH = 34;
  const topPad = 56;
  const svgH = topPad + FIRST_LOOK_ROWS.length * rowH + 20;

  const rowsMarkup = FIRST_LOOK_ROWS.map((row, idx) => {
    const y = topPad + idx * rowH;
    const newLight = tokens.native.light.colors[row.key];
    const newDark = tokens.native.dark.colors[row.key];

    return `
      <g>
        <line x1="16" y1="${y - 4}" x2="664" y2="${y - 4}" stroke="${colorVar("border.subtle")}" stroke-width="1"/>
        <text x="20" y="${y + 15}" fill="${colorVar("text.primary")}" font-family="var(--font-body)" font-size="11" font-weight="500">${row.label}</text>

        <rect x="148" y="${y + 2}" width="18" height="18" rx="4" fill="${row.oldLight}" stroke="${colorVar("border.strong")}" stroke-width="1"/>
        <text x="172" y="${y + 15}" fill="${colorVar("text.secondary")}" font-family="var(--font-mono)" font-size="10" style="font-variant-numeric:tabular-nums">L ${row.oldLight}</text>

        <rect x="254" y="${y + 2}" width="18" height="18" rx="4" fill="${row.oldDark}" stroke="${colorVar("border.strong")}" stroke-width="1"/>
        <text x="278" y="${y + 15}" fill="${colorVar("text.secondary")}" font-family="var(--font-mono)" font-size="10" style="font-variant-numeric:tabular-nums">D ${row.oldDark}</text>

        <line x1="368" y1="${y + 11}" x2="392" y2="${y + 11}" stroke="${colorVar("border.strong")}" stroke-width="1.25"/>
        <polyline points="387,${y + 7} 393,${y + 11} 387,${y + 15}" fill="none" stroke="${colorVar("border.strong")}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>

        <rect x="412" y="${y + 2}" width="18" height="18" rx="4" fill="${newLight}" stroke="${colorVar("border.strong")}" stroke-width="1"/>
        <text x="436" y="${y + 15}" fill="${colorVar("text.primary")}" font-family="var(--font-mono)" font-size="10" font-weight="600" style="font-variant-numeric:tabular-nums">L ${newLight}</text>

        <rect x="520" y="${y + 2}" width="18" height="18" rx="4" fill="${newDark}" stroke="${colorVar("border.strong")}" stroke-width="1"/>
        <text x="544" y="${y + 15}" fill="${colorVar("text.primary")}" font-family="var(--font-mono)" font-size="10" font-weight="600" style="font-variant-numeric:tabular-nums">D ${newDark}</text>
      </g>`;
  }).join("");

  const mobileListHtml = FIRST_LOOK_ROWS.map((row) => {
    const newLight = tokens.native.light.colors[row.key];
    const newDark = tokens.native.dark.colors[row.key];
    return `<article class="palette-evol-card">
      <strong class="palette-evol-role">${row.label}</strong>
      <div class="palette-evol-pair">
        <div class="palette-evol-col">
          <span class="palette-evol-era">Then (20 Nov 2026)</span>
          <div class="palette-evol-swatches">
            <span class="palette-evol-item"><span class="palette-evol-chip" style="background:${row.oldLight}" aria-hidden="true"></span><span class="num">L ${row.oldLight}</span></span>
            <span class="palette-evol-item"><span class="palette-evol-chip" style="background:${row.oldDark}" aria-hidden="true"></span><span class="num">D ${row.oldDark}</span></span>
          </div>
        </div>
        <div class="palette-evol-col">
          <span class="palette-evol-era palette-evol-era-now">Now (Midnight and Mint)</span>
          <div class="palette-evol-swatches">
            <span class="palette-evol-item"><span class="palette-evol-chip" style="background:${newLight}" aria-hidden="true"></span><span class="num">L ${newLight}</span></span>
            <span class="palette-evol-item"><span class="palette-evol-chip" style="background:${newDark}" aria-hidden="true"></span><span class="num">D ${newDark}</span></span>
          </div>
        </div>
      </div>
    </article>`;
  }).join("");

  return `<figure class="diagram-figure" data-diagram="palette-evolution">
    <svg class="diagram-svg-wide" viewBox="0 0 680 ${svgH}" role="img" aria-labelledby="diag-pal-evol-title diag-pal-evol-desc">
      <title id="diag-pal-evol-title">Then and now: warm cream and deep green compared with Midnight and Mint</title>
      <desc id="diag-pal-evol-desc">Comparison of nine core colours in light and dark mode between the first look on 20 November 2026 and Midnight and Mint today.</desc>
      <rect x="1" y="1" width="678" height="${svgH - 2}" rx="14" fill="${colorVar("surface.card")}" stroke="${colorVar("border")}"/>
      <text x="20" y="26" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="12" font-weight="700">Role</text>
      <text x="148" y="26" fill="${colorVar("text.secondary")}" font-family="var(--font-heading)" font-size="12" font-weight="700">Then: warm cream and deep green</text>
      <text x="412" y="26" fill="${colorVar("primary")}" font-family="var(--font-heading)" font-size="12" font-weight="700">Now: Midnight and Mint</text>
      <text x="148" y="42" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="10.5">20 Nov 2026 (L light, D dark)</text>
      <text x="412" y="42" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="10.5">Current palette (L light, D dark)</text>
      ${rowsMarkup}
    </svg>
    <div class="palette-evol-mobile">
      ${mobileListHtml}
    </div>
    <figcaption class="diagram-caption">
      Cream and warm-charcoal grounds moved to pale mint and cool charcoal. In light mode, the headline panel shifted from deep green to solid mint, primary buttons shifted to charcoal, and the accent shifted from plum to blue-teal.
    </figcaption>
  </figure>`;
}
