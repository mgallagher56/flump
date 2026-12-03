import { colorVar } from "../tokens";
import type { BrandTokens } from "../tokens";

export function renderChartAnatomyDiagram(_tokens: BrandTokens): string {
  return `<figure class="diagram-figure" data-diagram="chart-anatomy">
    <svg class="diagram-svg-wide" viewBox="0 0 680 270" role="img" aria-labelledby="diag-chart-title diag-chart-desc">
      <title id="diag-chart-title">Chart anatomy and series rules</title>
      <desc id="diag-chart-desc">Sample chart showing gridlines, zero line, primary series, debt series in apricot, dashed estimate with range band, direct end labels and three-letter months.</desc>
      <rect x="1" y="1" width="678" height="268" rx="14" fill="${colorVar("surface.card")}" stroke="${colorVar("border")}"/>

      <text x="24" y="30" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="13" font-weight="600">Net worth and debt illustration</text>
      <rect x="592" y="14" width="64" height="22" rx="11" fill="${colorVar("surface.sunken")}" stroke="${colorVar("border")}"/>
      <text x="624" y="29" text-anchor="middle" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="11" font-weight="500">Example</text>

      <line data-axis x1="76" y1="62" x2="532" y2="62" stroke="${colorVar("chart.grid")}" stroke-width="1"/>
      <line data-axis x1="76" y1="102" x2="532" y2="102" stroke="${colorVar("chart.grid")}" stroke-width="1"/>
      <line data-axis x1="76" y1="142" x2="532" y2="142" stroke="${colorVar("chart.grid")}" stroke-width="1"/>
      <line data-axis x1="76" y1="182" x2="532" y2="182" stroke="${colorVar("chart.baseline")}" stroke-width="1.25"/>
      <line data-axis x1="76" y1="212" x2="532" y2="212" stroke="${colorVar("chart.grid")}" stroke-width="1"/>

      <text x="66" y="66" text-anchor="end" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11" style="font-variant-numeric:tabular-nums">£150k</text>
      <text x="66" y="106" text-anchor="end" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11" style="font-variant-numeric:tabular-nums">£100k</text>
      <text x="66" y="146" text-anchor="end" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11" style="font-variant-numeric:tabular-nums">£50k</text>
      <text x="66" y="186" text-anchor="end" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11" style="font-variant-numeric:tabular-nums">£0</text>

      <polygon points="350,118 441,94 532,68 532,110 441,124 350,132" fill="${colorVar("chart.band")}"/>

      <polyline points="76,154 167,144 258,134 350,124" fill="none" stroke="${colorVar("chart.primary")}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="350" cy="124" r="4" fill="${colorVar("chart.primary")}"/>

      <polyline points="350,124 441,108 532,90" fill="none" stroke="${colorVar("chart.projection")}" stroke-width="2.5" stroke-dasharray="6 4" stroke-linecap="round"/>
      <circle cx="532" cy="90" r="4" fill="${colorVar("chart.projection")}"/>

      <polyline points="76,170 167,172 258,175 350,177 441,179 532,180" fill="none" stroke="${colorVar("chart.debt")}" stroke-width="2.5" stroke-linecap="round"/>
      <rect x="528" y="176" width="8" height="8" rx="1.5" fill="${colorVar("chart.debt")}"/>

      <text x="544" y="74" fill="${colorVar("primary")}" font-family="var(--font-body)" font-size="11">Estimated range</text>
      <text x="544" y="94" fill="${colorVar("chart.projection")}" font-family="var(--font-body)" font-size="11" font-weight="600">Estimate (dashed)</text>
      <text x="344" y="114" text-anchor="end" fill="${colorVar("chart.primary")}" font-family="var(--font-body)" font-size="11" font-weight="600">Net worth</text>
      <text x="544" y="184" fill="${colorVar("chart.debt")}" font-family="var(--font-body)" font-size="11" font-weight="600">Debt (apricot)</text>
      <text x="544" y="201" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">Zero line (£0)</text>

      <text x="76" y="232" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">Sep</text>
      <text x="167" y="232" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">Oct</text>
      <text x="258" y="232" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">Nov</text>
      <text x="350" y="232" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">Dec</text>
      <text x="441" y="232" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">Jan</text>
      <text x="532" y="232" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">Feb</text>

      <text x="24" y="254" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">Assumes 5% growth a year. Figures are illustrative.</text>
    </svg>
    <svg class="diagram-svg-narrow" viewBox="0 0 320 338" role="img" aria-labelledby="diag-chart-n-title diag-chart-n-desc">
      <title id="diag-chart-n-title">Chart anatomy and series rules</title>
      <desc id="diag-chart-n-desc">Sample chart showing gridlines, zero line, net worth line, debt line in apricot, dashed estimate with range band, and three-letter months.</desc>
      <rect x="1" y="1" width="318" height="336" rx="12" fill="${colorVar("surface.card")}" stroke="${colorVar("border")}"/>

      <text x="16" y="28" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="13" font-weight="600">Net worth and debt</text>
      <rect x="236" y="12" width="68" height="22" rx="11" fill="${colorVar("surface.sunken")}" stroke="${colorVar("border")}"/>
      <text x="270" y="27" text-anchor="middle" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="12" font-weight="500">Example</text>

      <line data-axis x1="60" y1="62" x2="296" y2="62" stroke="${colorVar("chart.grid")}" stroke-width="1"/>
      <line data-axis x1="60" y1="102" x2="296" y2="102" stroke="${colorVar("chart.grid")}" stroke-width="1"/>
      <line data-axis x1="60" y1="142" x2="296" y2="142" stroke="${colorVar("chart.grid")}" stroke-width="1"/>
      <line data-axis x1="60" y1="182" x2="296" y2="182" stroke="${colorVar("chart.baseline")}" stroke-width="1.25"/>

      <text x="52" y="66" text-anchor="end" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12" style="font-variant-numeric:tabular-nums">£150k</text>
      <text x="52" y="106" text-anchor="end" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12" style="font-variant-numeric:tabular-nums">£100k</text>
      <text x="52" y="146" text-anchor="end" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12" style="font-variant-numeric:tabular-nums">£50k</text>
      <text x="52" y="186" text-anchor="end" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12" style="font-variant-numeric:tabular-nums">£0</text>

      <polygon points="196,118 246,94 296,68 296,110 246,124 196,132" fill="${colorVar("chart.band")}"/>
      <polyline points="68,154 110,144 153,134 196,124" fill="none" stroke="${colorVar("chart.primary")}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="196" cy="124" r="4" fill="${colorVar("chart.primary")}"/>

      <polyline points="196,124 246,108 296,90" fill="none" stroke="${colorVar("chart.projection")}" stroke-width="2.5" stroke-dasharray="6 4" stroke-linecap="round"/>
      <circle cx="296" cy="90" r="4" fill="${colorVar("chart.projection")}"/>

      <polyline points="68,170 110,172 153,174 196,176 246,178 296,180" fill="none" stroke="${colorVar("chart.debt")}" stroke-width="2.5" stroke-linecap="round"/>
      <rect x="292" y="176" width="8" height="8" rx="1.5" fill="${colorVar("chart.debt")}"/>

      <text x="68" y="206" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12">Sep</text>
      <text x="114" y="206" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12">Oct</text>
      <text x="160" y="206" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12">Nov</text>
      <text x="206" y="206" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12">Dec</text>
      <text x="252" y="206" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12">Jan</text>
      <text x="296" y="206" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12">Feb</text>

      <line x1="16" y1="222" x2="304" y2="222" stroke="${colorVar("border.subtle")}"/>

      <line x1="18" y1="244" x2="38" y2="244" stroke="${colorVar("chart.primary")}" stroke-width="2.5" stroke-linecap="round"/>
      <text x="46" y="248" fill="${colorVar("text.primary")}" font-family="var(--font-body)" font-size="12" font-weight="600">Net worth</text>

      <line x1="162" y1="244" x2="182" y2="244" stroke="${colorVar("chart.debt")}" stroke-width="2.5" stroke-linecap="round"/>
      <text x="190" y="248" fill="${colorVar("text.primary")}" font-family="var(--font-body)" font-size="12" font-weight="600">Debt (apricot)</text>

      <line x1="18" y1="270" x2="38" y2="270" stroke="${colorVar("chart.projection")}" stroke-width="2.5" stroke-dasharray="5 3" stroke-linecap="round"/>
      <text x="46" y="274" fill="${colorVar("text.primary")}" font-family="var(--font-body)" font-size="12" font-weight="600">Estimate</text>

      <rect x="162" y="263" width="20" height="12" rx="3" fill="${colorVar("chart.band")}"/>
      <text x="190" y="274" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="12">Range band</text>

      <text x="16" y="312" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12">Assumes 5% growth a year. Example.</text>
    </svg>
    <figcaption class="diagram-caption">
      Consistent entity colours, dashed estimates with range shading, direct line labels and three-letter months keep charts clear at a glance.
    </figcaption>
  </figure>`;
}
