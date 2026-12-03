import { colorVar } from "../tokens";
import type { BrandTokens } from "../tokens";

export function renderTypeLadderDiagram(tokens: BrandTokens): string {
  const styles = tokens.native.textStyles;
  const rows: Array<{ key: keyof typeof styles; label: string; family: "heading" | "body" }> = [
    { key: "display", label: "Display headline", family: "heading" },
    { key: "numeric.hero", label: "Headline figure", family: "body" },
    { key: "numeric.result", label: "Result figure", family: "body" },
    { key: "numeric.kpi", label: "Summary card figure", family: "body" },
    { key: "heading.xl", label: "Page title", family: "heading" },
    { key: "heading.lg", label: "Section title", family: "heading" },
    { key: "numeric.lg", label: "Large card figure", family: "body" },
    { key: "heading.md", label: "Card title", family: "heading" },
    { key: "body.lg", label: "Lead paragraph", family: "body" },
    { key: "heading.sm", label: "Group title", family: "heading" },
    { key: "body.md", label: "Body text", family: "body" },
    { key: "numeric.md", label: "Table figure", family: "body" },
    { key: "body.sm", label: "Supporting text", family: "body" },
    { key: "label.md", label: "Form label", family: "body" },
    { key: "label.sm", label: "Small label", family: "body" },
  ];

  const rowHeight = 26;
  const topPad = 42;
  const height = topPad + rows.length * rowHeight + 26;
  const maxBar = 340;
  const maxPx = 48;

  const items = rows
    .map((row, index) => {
      const entry = styles[row.key];
      const sizeObj = entry.fontSize;
      const px = typeof sizeObj === "number" ? sizeObj : sizeObj.max;
      const sizeText =
        typeof sizeObj === "number" ? `${sizeObj}px` : `${sizeObj.min} to ${sizeObj.max}px`;
      const barW = Math.round((px / maxPx) * maxBar);
      const y = topPad + index * rowHeight;
      const barCol = row.family === "heading" ? colorVar("primary") : colorVar("accent");

      return `
      <g>
        <text x="20" y="${y + 13}" fill="${colorVar("text.primary")}" font-family="var(--font-body)" font-size="11">${row.label}</text>
        <rect x="172" y="${y + 2}" width="${barW}" height="14" rx="4" fill="${barCol}" fill-opacity="0.85"/>
        <text x="${180 + barW}" y="${y + 13}" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="11" style="font-variant-numeric:tabular-nums">${sizeText}, weight ${entry.fontWeight}</text>
      </g>`;
    })
    .join("");

  const floorX = 172 + Math.round((tokens.native.fontSizes.xs / maxPx) * maxBar);

  const nRowH = 38;
  const nTopPad = 46;
  const nHeight = nTopPad + rows.length * nRowH + 26;
  const nMaxBar = 280;
  const nItems = rows
    .map((row, index) => {
      const entry = styles[row.key];
      const sizeObj = entry.fontSize;
      const px = typeof sizeObj === "number" ? sizeObj : sizeObj.max;
      const sizeText =
        typeof sizeObj === "number" ? `${sizeObj}px` : `${sizeObj.min} to ${sizeObj.max}px`;
      const barW = Math.max(12, Math.round((px / maxPx) * nMaxBar));
      const y = nTopPad + index * nRowH;
      const barCol = row.family === "heading" ? colorVar("primary") : colorVar("accent");

      return `
      <g>
        <text x="20" y="${y + 13}" fill="${colorVar("text.primary")}" font-family="var(--font-body)" font-size="12" font-weight="600">${row.label}</text>
        <text x="300" y="${y + 13}" text-anchor="end" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="12" style="font-variant-numeric:tabular-nums">${sizeText}</text>
        <rect x="20" y="${y + 19}" width="${barW}" height="10" rx="4" fill="${barCol}" fill-opacity="0.85"/>
      </g>`;
    })
    .join("");
  const nFloorX = 20 + Math.round((tokens.native.fontSizes.xs / maxPx) * nMaxBar);

  return `<figure class="diagram-figure" data-diagram="type-ladder">
    <svg class="diagram-svg-wide" viewBox="0 0 680 ${height}" role="img" aria-labelledby="diag-type-title diag-type-desc">
      <title id="diag-type-title">Flump type scale ladder</title>
      <desc id="diag-type-desc">Proportional ladder of the fifteen main text sizes from the 48 pixel display headline down to the 12 pixel minimum.</desc>
      <rect x="1" y="1" width="678" height="${height - 2}" rx="14" fill="${colorVar("surface.subtle")}" stroke="${colorVar("border")}"/>
      <text x="20" y="24" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="12" font-weight="700">Role</text>
      <text x="172" y="24" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="12" font-weight="700">Ceiling size (48px max, 12px minimum)</text>
      <line x1="${floorX}" y1="32" x2="${floorX}" y2="${height - 18}" stroke="${colorVar("border.strong")}" stroke-dasharray="3 3"/>
      <text x="${floorX}" y="${height - 6}" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">12px minimum</text>
      ${items}
    </svg>
    <svg class="diagram-svg-narrow" viewBox="0 0 320 ${nHeight}" role="img" aria-labelledby="diag-type-n-title diag-type-n-desc">
      <title id="diag-type-n-title">Flump type scale ladder</title>
      <desc id="diag-type-n-desc">Proportional ladder of the fifteen main text sizes from 48 pixels down to the 12 pixel minimum.</desc>
      <rect x="1" y="1" width="318" height="${nHeight - 2}" rx="12" fill="${colorVar("surface.subtle")}" stroke="${colorVar("border")}"/>
      <text x="20" y="26" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="12.5" font-weight="700">Type scale (48px down to 12px)</text>
      <line x1="${nFloorX}" y1="34" x2="${nFloorX}" y2="${nHeight - 22}" stroke="${colorVar("border.strong")}" stroke-dasharray="3 3"/>
      <text x="${nFloorX}" y="${nHeight - 7}" text-anchor="start" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12">12px minimum</text>
      ${nItems}
    </svg>
    <figcaption class="diagram-caption">
      Proportional hierarchy across all fifteen main text roles. Plus Jakarta Sans headings are shown in teal (mint in dark mode); Inter body, label and figure styles are shown in blue-teal (soft pink in dark mode).
    </figcaption>
  </figure>`;
}
