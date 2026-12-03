import { colorVar } from "../tokens";
import type { BrandTokens } from "../tokens";

export function renderCardMaterialLayersDiagram(_tokens: BrandTokens): string {
  const defs = (prefix: string) => `
        <linearGradient id="${prefix}-sheen" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${colorVar("logo.glint")}" stop-opacity="0.22"/>
          <stop offset="42%" stop-color="${colorVar("logo.glint")}" stop-opacity="0"/>
        </linearGradient>
        <pattern id="${prefix}-paper-rules" width="10" height="8" patternUnits="userSpaceOnUse">
          <line x1="0" y1="7" x2="10" y2="7" stroke="${colorVar("text.primary")}" stroke-opacity="0.08" stroke-width="1"/>
        </pattern>`;

  return `<figure class="diagram-figure" data-diagram="card-material-layers">
    <svg class="diagram-svg-wide" viewBox="0 0 680 300" role="img" aria-labelledby="diag-mat-title diag-mat-desc">
      <title id="diag-mat-title">Card material layers</title>
      <desc id="diag-mat-desc">Exploded layer stack for the soft glass card on the left and the paper document card on the right.</desc>
      <defs>${defs("mat-w")}</defs>
      <rect x="1" y="1" width="678" height="298" rx="14" fill="${colorVar("surface.subtle")}" stroke="${colorVar("border")}"/>

      <rect x="20" y="18" width="308" height="264" rx="12" fill="${colorVar("surface.card")}" stroke="${colorVar("border.subtle")}"/>
      <text x="36" y="42" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="14" font-weight="700">Soft glass card</text>
      <text x="36" y="58" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">Neutral surface, top inner light and diagonal sheen</text>

      <rect x="52" y="206" width="160" height="50" rx="12" fill="${colorVar("text.primary")}" fill-opacity="0.1"/>
      <text x="224" y="235" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="11">Soft drop shadow</text>

      <rect x="52" y="162" width="160" height="50" rx="12" fill="${colorVar("material.glass.fill")}" stroke="${colorVar("material.glass.border")}" stroke-width="1.5"/>
      <text x="224" y="191" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="11">Neutral fill and edge</text>

      <rect x="52" y="118" width="160" height="50" rx="12" fill="url(#mat-w-sheen)" stroke="${colorVar("border")}" stroke-dasharray="3 3"/>
      <text x="224" y="147" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="11">Diagonal sheen</text>

      <rect x="52" y="74" width="160" height="50" rx="12" fill="${colorVar("surface.card")}" fill-opacity="0.55" stroke="${colorVar("border")}"/>
      <line x1="60" y1="76" x2="204" y2="76" stroke="${colorVar("primary")}" stroke-width="2" stroke-opacity="0.65"/>
      <text x="224" y="103" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="11">Top inner light</text>

      <rect x="352" y="18" width="308" height="264" rx="12" fill="${colorVar("surface.card")}" stroke="${colorVar("border.subtle")}"/>
      <text x="368" y="42" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="14" font-weight="700">Paper document card</text>
      <text x="368" y="58" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">Ruled paper fill, crisp edge and Example tag</text>

      <rect x="384" y="206" width="160" height="50" rx="6" fill="${colorVar("text.primary")}" fill-opacity="0.14"/>
      <text x="556" y="235" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="11">Paper shadow</text>

      <rect x="384" y="162" width="160" height="50" rx="6" fill="${colorVar("material.paper.fill")}" stroke="${colorVar("material.paper.edge")}" stroke-width="1.5"/>
      <text x="556" y="191" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="11">Paper fill and edge</text>

      <rect x="384" y="118" width="160" height="50" rx="6" fill="url(#mat-w-paper-rules)" stroke="${colorVar("border")}" stroke-dasharray="3 3"/>
      <text x="556" y="147" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="11">Faint ruled lines</text>

      <rect x="384" y="74" width="160" height="50" rx="6" fill="${colorVar("material.paper.fill")}" stroke="${colorVar("material.paper.edge")}"/>
      <rect x="478" y="83" width="56" height="20" rx="10" fill="${colorVar("surface.sunken")}" stroke="${colorVar("border")}"/>
      <text x="506" y="97" text-anchor="middle" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="10.5" font-weight="500">Example</text>
      <text x="396" y="102" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="11" font-weight="600">Statement</text>
      <text x="556" y="103" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="11">Readable tag</text>
    </svg>
    <svg class="diagram-svg-narrow" viewBox="0 0 320 510" role="img" aria-labelledby="diag-mat-n-title diag-mat-n-desc">
      <title id="diag-mat-n-title">Card material layers</title>
      <desc id="diag-mat-n-desc">Exploded layer stack for the soft glass card above the paper document card.</desc>
      <defs>${defs("mat-n")}</defs>
      <rect x="1" y="1" width="318" height="508" rx="12" fill="${colorVar("surface.subtle")}" stroke="${colorVar("border")}"/>

      <rect x="14" y="14" width="292" height="234" rx="12" fill="${colorVar("surface.card")}" stroke="${colorVar("border.subtle")}"/>
      <text x="28" y="38" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="14" font-weight="700">Soft glass card</text>

      <rect x="28" y="190" width="136" height="42" rx="10" fill="${colorVar("text.primary")}" fill-opacity="0.1"/>
      <text x="176" y="215" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="12">Soft drop shadow</text>

      <rect x="28" y="146" width="136" height="42" rx="10" fill="${colorVar("material.glass.fill")}" stroke="${colorVar("material.glass.border")}" stroke-width="1.5"/>
      <text x="176" y="171" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="12">Neutral fill</text>

      <rect x="28" y="102" width="136" height="42" rx="10" fill="url(#mat-n-sheen)" stroke="${colorVar("border")}" stroke-dasharray="3 3"/>
      <text x="176" y="127" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="12">Diagonal sheen</text>

      <rect x="28" y="58" width="136" height="42" rx="10" fill="${colorVar("surface.card")}" fill-opacity="0.55" stroke="${colorVar("border")}"/>
      <line x1="36" y1="60" x2="156" y2="60" stroke="${colorVar("primary")}" stroke-width="2" stroke-opacity="0.65"/>
      <text x="176" y="83" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="12">Top inner light</text>

      <rect x="14" y="262" width="292" height="234" rx="12" fill="${colorVar("surface.card")}" stroke="${colorVar("border.subtle")}"/>
      <text x="28" y="286" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="14" font-weight="700">Paper document card</text>

      <rect x="28" y="438" width="136" height="42" rx="6" fill="${colorVar("text.primary")}" fill-opacity="0.14"/>
      <text x="176" y="463" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="12">Paper shadow</text>

      <rect x="28" y="394" width="136" height="42" rx="6" fill="${colorVar("material.paper.fill")}" stroke="${colorVar("material.paper.edge")}" stroke-width="1.5"/>
      <text x="176" y="419" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="12">Paper fill</text>

      <rect x="28" y="350" width="136" height="42" rx="6" fill="url(#mat-n-paper-rules)" stroke="${colorVar("border")}" stroke-dasharray="3 3"/>
      <text x="176" y="375" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="12">Ruled lines</text>

      <rect x="28" y="306" width="136" height="42" rx="6" fill="${colorVar("material.paper.fill")}" stroke="${colorVar("material.paper.edge")}"/>
      <rect x="94" y="316" width="64" height="22" rx="11" fill="${colorVar("surface.sunken")}" stroke="${colorVar("border")}"/>
      <text x="126" y="331" text-anchor="middle" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="12" font-weight="500">Example</text>
      <text x="176" y="331" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="12">Readable tag</text>
    </svg>
    <figcaption class="diagram-caption">
      Both card materials stay completely neutral so text keeps strong contrast in light and dark themes.
    </figcaption>
  </figure>`;
}
