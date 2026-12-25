import { renderChartAnatomyDiagram } from "../diagrams/chartAnatomy";
import { renderChapterOpener, renderProvenanceComment } from "../renderHelpers";
import { colorVar } from "../tokens";
import type { BrandTokens } from "../tokens";

export function renderChartsChapter(tokens: BrandTokens): string {
  const h = tokens.sampleHousehold;
  const drawMs = Number.parseFloat(tokens.authored.primitiveDurations.draw.value);
  const openerVisual = `<div class="opener-open-visual" data-motion-hook="chart-specimen">
    ${renderChartAnatomyDiagram(tokens)}
  </div>`;

  const drawnChartSvg = `
    <svg class="diagram-svg-wide" viewBox="0 0 640 240" role="img" aria-labelledby="diag-draw-chart-title diag-draw-chart-desc">
      <title id="diag-draw-chart-title">Self-drawing savings chart</title>
      <desc id="diag-draw-chart-desc">Sample household cash and savings line drawing from June to November, ending at ${h.savings} and ${h.savingsRate}.</desc>
      <rect x="1" y="1" width="638" height="238" rx="14" fill="${colorVar("surface.card")}" stroke="${colorVar("border")}"/>
      <text x="24" y="30" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="13" font-weight="600">Cash and savings over six months</text>
      <rect x="552" y="14" width="64" height="22" rx="11" fill="${colorVar("surface.sunken")}" stroke="${colorVar("border")}"/>
      <text x="584" y="29" text-anchor="middle" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="11" font-weight="500">Example</text>

      <line x1="72" y1="62" x2="540" y2="62" stroke="${colorVar("chart.grid")}" stroke-width="1"/>
      <line x1="72" y1="106" x2="540" y2="106" stroke="${colorVar("chart.grid")}" stroke-width="1"/>
      <line x1="72" y1="150" x2="540" y2="150" stroke="${colorVar("chart.grid")}" stroke-width="1"/>
      <line x1="72" y1="194" x2="540" y2="194" stroke="${colorVar("chart.baseline")}" stroke-width="1.25"/>

      <text x="60" y="66" text-anchor="end" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11" style="font-variant-numeric:tabular-nums">£24k</text>
      <text x="60" y="110" text-anchor="end" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11" style="font-variant-numeric:tabular-nums">£18k</text>
      <text x="60" y="154" text-anchor="end" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11" style="font-variant-numeric:tabular-nums">£12k</text>
      <text x="60" y="198" text-anchor="end" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11" style="font-variant-numeric:tabular-nums">£6k</text>

      <path class="motion-chart-area" d="M72,162 L165,146 L259,132 L353,118 L446,102 L540,84 L540,194 L72,194 Z" fill="${colorVar("chart.wealth")}" fill-opacity="0.14"/>
      <path class="motion-chart-line" pathLength="100" d="M72,162 L165,146 L259,132 L353,118 L446,102 L540,84" fill="none" stroke="${colorVar("chart.wealth")}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle class="motion-chart-dot" cx="540" cy="84" r="5" fill="${colorVar("chart.wealth")}"/>

      <text x="554" y="81" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="13" font-weight="700" style="font-variant-numeric:tabular-nums">${h.savings}</text>
      <text x="554" y="100" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11" style="font-variant-numeric:tabular-nums">${h.savingsRate}</text>

      <text x="72" y="220" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">Jun</text>
      <text x="165" y="220" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">Jul</text>
      <text x="259" y="220" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">Aug</text>
      <text x="353" y="220" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">Sep</text>
      <text x="446" y="220" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">Oct</text>
      <text x="540" y="220" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="11">Nov</text>
    </svg>
    <svg class="diagram-svg-narrow" viewBox="0 0 320 264" role="img" aria-labelledby="diag-draw-chart-n-title diag-draw-chart-n-desc">
      <title id="diag-draw-chart-n-title">Self-drawing savings chart</title>
      <desc id="diag-draw-chart-n-desc">Sample household cash and savings line drawing from June to November, ending at ${h.savings} and ${h.savingsRate}.</desc>
      <rect x="1" y="1" width="318" height="262" rx="12" fill="${colorVar("surface.card")}" stroke="${colorVar("border")}"/>
      <text x="16" y="28" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="13" font-weight="600">Cash and savings</text>
      <rect x="236" y="12" width="68" height="22" rx="11" fill="${colorVar("surface.sunken")}" stroke="${colorVar("border")}"/>
      <text x="270" y="27" text-anchor="middle" fill="${colorVar("text.secondary")}" font-family="var(--font-body)" font-size="12" font-weight="500">Example</text>

      <text x="16" y="54" fill="${colorVar("text.primary")}" font-family="var(--font-heading)" font-size="14" font-weight="700" style="font-variant-numeric:tabular-nums">${h.savings}</text>
      <text x="86" y="54" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12" style="font-variant-numeric:tabular-nums">${h.savingsRate}</text>

      <line x1="56" y1="78" x2="296" y2="78" stroke="${colorVar("chart.grid")}" stroke-width="1"/>
      <line x1="56" y1="118" x2="296" y2="118" stroke="${colorVar("chart.grid")}" stroke-width="1"/>
      <line x1="56" y1="158" x2="296" y2="158" stroke="${colorVar("chart.grid")}" stroke-width="1"/>
      <line x1="56" y1="198" x2="296" y2="198" stroke="${colorVar("chart.baseline")}" stroke-width="1.25"/>

      <text x="48" y="82" text-anchor="end" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12" style="font-variant-numeric:tabular-nums">£24k</text>
      <text x="48" y="122" text-anchor="end" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12" style="font-variant-numeric:tabular-nums">£18k</text>
      <text x="48" y="162" text-anchor="end" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12" style="font-variant-numeric:tabular-nums">£12k</text>
      <text x="48" y="202" text-anchor="end" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12" style="font-variant-numeric:tabular-nums">£6k</text>

      <path class="motion-chart-area" d="M64,170 L110,155 L156,142 L202,128 L248,112 L292,96 L292,198 L64,198 Z" fill="${colorVar("chart.wealth")}" fill-opacity="0.14"/>
      <path class="motion-chart-line" pathLength="100" d="M64,170 L110,155 L156,142 L202,128 L248,112 L292,96" fill="none" stroke="${colorVar("chart.wealth")}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle class="motion-chart-dot" cx="292" cy="96" r="5" fill="${colorVar("chart.wealth")}"/>

      <text x="64" y="226" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12">Jun</text>
      <text x="110" y="226" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12">Jul</text>
      <text x="156" y="226" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12">Aug</text>
      <text x="202" y="226" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12">Sep</text>
      <text x="248" y="226" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12">Oct</text>
      <text x="292" y="226" text-anchor="middle" fill="${colorVar("text.muted")}" font-family="var(--font-body)" font-size="12">Nov</text>
    </svg>`;

  const seriesChips = [
    {
      name: "Net worth and mortgage",
      tone: "var(--color-chart-primary)",
      note: "Primary teal line",
    },
    { name: "Savings", tone: "var(--color-chart-wealth)", note: "Sage green for savings balances" },
    { name: "What you owe", tone: "var(--color-chart-debt)", note: "Warm apricot, never red" },
    {
      name: "Future estimates",
      tone: "var(--color-chart-projection)",
      note: "Dashed line plus range band",
    },
  ]
    .map(
      (item) => `<article class="card" style="gap:var(--space-2)">
        <div style="height:8px;border-radius:var(--radius-full);background:${item.tone}"></div>
        <strong>${item.name}</strong>
        <span class="swatch-note">${item.note}</span>
      </article>`,
    )
    .join("");

  return `<section class="chapter" id="charts">
    ${renderChapterOpener({
      num: "09",
      title: "Charts",
      lead: "Every chart answers one clear question at a glance, labels lines directly and pairs colour with dashes, markers or text.",
      visualHtml: openerVisual,
      surface: "canvas",
      hook: "chapter-09",
    })}

    <div class="spread">
      <div class="spread-inner">
        <div class="editorial-split editorial-split-text-first">
          <div class="editorial-copy">
            <h3 class="sub-title">Self-drawing chart line</h3>
            <p class="prose">
              Line charts draw once when first seen, then stay still while you inspect points or drag a scenario slider.
            </p>
            <div class="motion-demo-controls">
              <button type="button" class="motion-replay-btn" data-motion-replay="drawn-chart">Play again</button>
            </div>
          </div>

          <figure class="diagram-figure" data-diagram="self-drawing-chart" data-motion-demo="drawn-chart" data-motion-playable="drawn-chart">
            ${drawnChartSvg}
            <figcaption class="diagram-caption">
              A sample savings line drawing itself once when first seen on the website; app charts draw once per visit in ${drawMs} milliseconds.
            </figcaption>
          </figure>
        </div>
      </div>
    </div>

    <div class="spread spread-subtle">
      <div class="spread-inner">
        <div class="editorial-copy">
          <h3 class="sub-title">Consistent series colour</h3>
          <p class="prose">
            Colour identifies an account or category across the product rather than grading gains or losses.
          </p>
        </div>
        <div class="grid-4">
          ${seriesChips}
        </div>
      </div>
    </div>

    <div class="spread">
      <div class="spread-inner">
        <div class="grid-2">
          <article class="card">
            <h3 class="card-title">Structure and accessibility</h3>
            <ul class="plain-list">
              <li>Every chart pairs a plain takeaway title with a visible one-sentence summary (at most two figures) and a "Show data" table. Budget's ring alone has neither, as its list says every slice's name, amount and share.</li>
              <li>Use lines for change over time, sorted horizontal bars for parts of a whole, and progress bars against a limit; cap donut charts at five slices including "Other". Budget's ring uses its category list as its key, with each row's icon in its slice's colour and the same order whatever the amounts, and Income's pay bar does the same. Pay over time is a stepped line, as pay holds until it changes.</li>
              <li>Label up to three series directly at the end of the line so readers never have to bounce between chart and legend.</li>
              <li>Home's "Charts" lets a person pick from twelve kinds, pies, blocks and a timeline among them. Each kind of account keeps one colour in all of them, and "Show data" sits under every drawing.</li>
              <li>Tap or keyboard focus selects a data point with a fixed readout, and arrow keys step cleanly from point to point.</li>
              <li>Marketing feature pages explain themselves with small example pictures, tagged "Example": each person or part keeps one colour, and its name and amount are written beside the mark.</li>
            </ul>
          </article>

          <article class="card">
            <h3 class="card-title">Axes, estimates and formatting</h3>
            <ul class="plain-list">
              <li>Future estimates use a dashed line with assumptions stated directly beneath; estimates over one year show a shaded range with low and high pound figures in text.</li>
              <li>Bar axes always start at zero, a zero line is drawn when values cross zero, and there are no logarithmic scales or second vertical axis. Home's net worth trend is the one calm exception: when every month shown is above zero, bars fit the active range from 30% to 100% (or stay flat at 60% for one month or under a 0.5% or £100 spread, appending today's balance if this month has no check-in yet); whenever any month is zero or below, bars fall back to a drawn zero line on an uncropped scale, with quiet baseline dots marking up to three missed months.</li>
              <li>Bars that show a page's own history (invoices or business payments by month, income by tax year) are one colour, with the amount written over each bar. With more than six bars, or where the amounts do not all fit, only the first and last are named. An empty month stays in its place, and a year with no figure says so in place of £0.</li>
              <li>Keep at most six ticks on the horizontal axis, format years in full ("2030") and use three-letter months ("Sep", never "Sept").</li>
              <li>All axis, legend and tooltip figures use fixed-width UK currency formatting, and unknown values show as "Not set" rather than zero.</li>
            </ul>
          </article>
        </div>
      </div>
    </div>

    ${renderProvenanceComment("STYLE-GUIDE 10; UX-GUIDELINES 8; docs/design/data-viz.md")}
  </section>`;
}
