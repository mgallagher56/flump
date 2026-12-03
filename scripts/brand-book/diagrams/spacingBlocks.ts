import { colorVar } from "../tokens";
import type { BrandTokens } from "../tokens";

export function renderSpacingBlocksDiagram(tokens: BrandTokens): string {
  const s = tokens.native.spacing;
  const ticks = [
    { px: 0, major: true, label: "0" },
    { px: s["1"], major: false, label: "4" },
    { px: s["2"], major: true, label: "8" },
    { px: s["3"], major: false, label: "12" },
    { px: s["4"], major: true, label: "16" },
    { px: s["5"], major: false, label: "20" },
    { px: s["6"], major: true, label: "24" },
    { px: s["8"], major: true, label: "32" },
    { px: s["page.section"], major: true, section: true, label: "36" },
    { px: s["10"], major: false, label: "40" },
    { px: s["12"], major: true, label: "48" },
    { px: s["16"], major: true, label: "64" },
    { px: s["20"], major: true, label: "80" },
    { px: s["24"], major: true, label: "96" },
    { px: s["32"], major: true, label: "128" },
  ];

  const rulerLeft = 32;
  const rulerRight = 648;
  const rulerWidth = rulerRight - rulerLeft;
  const scaleX = rulerWidth / 128;

  const wideTicks = ticks
    .map((t) => {
      const x = Math.round(rulerLeft + t.px * scaleX);
      const tickTop = t.section ? 66 : t.major ? 74 : 84;
      const tickCol = t.section ? colorVar("accent") : colorVar("text.primary");
      const showLabel =
        t.px === 0 ||
        t.px === 16 ||
        t.px === 36 ||
        t.px === 48 ||
        t.px === 64 ||
        t.px === 80 ||
        t.px === 96 ||
        t.px === 128;
      const labelEl = showLabel
        ? `<text x="${x}" y="${t.section ? 56 : 120}" text-anchor="middle" fill="${t.section ? colorVar("accent") : colorVar("text.secondary")}" font-family="var(--font-body)" font-size="11" font-weight="${t.section ? "700" : "600"}" style="font-variant-numeric:tabular-nums">${t.section ? "36px section gap" : `${t.px}px`}</text>`
        : "";
      return `
      <line x1="${x}" y1="${tickTop}" x2="${x}" y2="96" stroke="${tickCol}" stroke-width="${t.section ? "2" : t.major ? "1.5" : "1"}"/>
      ${labelEl}`;
    })
    .join("");

  const sampleMeasures = [
    { px: s["2"], name: "Tight gap", y: 152 },
    { px: s["4"], name: "Card gap", y: 180 },
    { px: s["5"], name: "Card padding", y: 208 },
    { px: s["page.section"], name: "Section gap", y: 236, section: true },
  ]
    .map((m) => {
      const w = Math.max(8, Math.round(m.px * scaleX));
      const fill = m.section ? colorVar("accent") : colorVar("primary");
      return `
      <text x="32" y="${m.y + 12}" fill="${colorVar("text.primary")}" font-family="var(--font-body)" font-size="11.5" font-weight="500">${m.name}</text>
      <rect x="132" y="${m.y + 2}" width="${w}" height="12" rx="3" fill="${fill}" fill-opacity="0.88"/>
      <text x="${140 + w}" y="${m.y + 12}" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="11.5" font-weight="600" style="font-variant-numeric:tabular-nums">${m.px}px</text>`;
    })
    .join("");

  const nRows = ticks.slice(1);
  const nRowH = 26;
  const nTop = 44;
  const nH = nTop + nRows.length * nRowH + 18;
  const nScale = 160 / 128;
  const nRulerX = 76;

  const narrowTicks = nRows
    .map((t, idx) => {
      const y = nTop + idx * nRowH;
      const barW = Math.max(6, Math.round(t.px * nScale));
      const fill = t.section ? colorVar("accent") : colorVar("primary");
      return `
      <line x1="${nRulerX - 8}" y1="${y + 10}" x2="${nRulerX}" y2="${y + 10}" stroke="${t.section ? colorVar("accent") : colorVar("border.strong")}" stroke-width="${t.section ? "2" : "1.25"}"/>
      <text x="${nRulerX - 14}" y="${y + 14}" text-anchor="end" fill="${t.section ? colorVar("accent") : colorVar("text.primary")}" font-family="var(--font-body)" font-size="12" font-weight="600" style="font-variant-numeric:tabular-nums">${t.px}px</text>
      <rect x="${nRulerX + 10}" y="${y + 4}" width="${barW}" height="12" rx="3" fill="${fill}" fill-opacity="0.88"/>
      ${t.section ? `<text x="${nRulerX + 18 + barW}" y="${y + 14}" fill="${colorVar("accent")}" font-family="var(--font-body)" font-size="12" font-weight="600">Section</text>` : ""}`;
    })
    .join("");

  return `<figure class="diagram-figure" data-diagram="spacing-blocks">
    <svg class="diagram-svg-wide" viewBox="0 0 680 268" role="img" aria-labelledby="diag-space-title diag-space-desc">
      <title id="diag-space-title">Spacing ruler</title>
      <desc id="diag-space-desc">Graduated 4 pixel spacing ruler from 0 to 128 pixels including the 36 pixel gap between page sections.</desc>
      <rect x="1" y="1" width="678" height="266" rx="14" fill="${colorVar("surface.subtle")}" stroke="${colorVar("border")}"/>
      <text x="32" y="28" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="13" font-weight="700">4 pixel spacing ruler (0 to 128px)</text>
      <rect x="${rulerLeft}" y="96" width="${rulerWidth}" height="6" rx="3" fill="${colorVar("surface.card")}" stroke="${colorVar("border.strong")}"/>
      ${wideTicks}
      <line x1="32" y1="138" x2="648" y2="138" stroke="${colorVar("border.subtle")}"/>
      ${sampleMeasures}
    </svg>
    <svg class="diagram-svg-narrow" viewBox="0 0 320 ${nH}" role="img" aria-labelledby="diag-space-n-title diag-space-n-desc">
      <title id="diag-space-n-title">Spacing ruler</title>
      <desc id="diag-space-n-desc">Vertical 4 pixel spacing ruler from 4 pixels to 128 pixels plus the 36 pixel section gap.</desc>
      <rect x="1" y="1" width="318" height="${nH - 2}" rx="12" fill="${colorVar("surface.subtle")}" stroke="${colorVar("border")}"/>
      <text x="20" y="26" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="12.5" font-weight="700">4px spacing ruler (4 to 128px)</text>
      <line x1="${nRulerX}" y1="${nTop}" x2="${nRulerX}" y2="${nH - 18}" stroke="${colorVar("border.strong")}" stroke-width="1.5"/>
      ${narrowTicks}
    </svg>
    <figcaption class="diagram-caption">
      Every gap and padding measurement comes from a 4 pixel scale, with a 36 pixel gap between major page sections so groups stay distinct.
    </figcaption>
  </figure>`;
}
