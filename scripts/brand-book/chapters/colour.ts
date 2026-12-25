import { renderOrbTonesDiagram } from "../diagrams/orbTones";
import { renderChapterOpener, renderProvenanceComment, renderScreenPair } from "../renderHelpers";
import type { BrandTokens } from "../tokens";
import {
  renderUiButtonsSpecimen,
  renderUiDomainTilesSpecimen,
  renderUiExampleTagSpecimen,
  renderUiStatusBadgesSpecimen,
} from "../uiSpecimens";

export function renderColourChapter(tokens: BrandTokens): string {
  const lightC = tokens.native.light.colors;
  const darkC = tokens.native.dark.colors;

  const openerVisual = `<div class="opener-canvas-pair">
    <div class="canvas-panel theme-light" style="padding:24px">
      <span class="chapter-kicker">Mint (light canvas)</span>
      <strong class="num" style="font-size:var(--text-heading-lg-size);color:var(--color-text-primary)">${lightC["surface.canvas"]}</strong>
      <div class="hero-panel" style="padding:16px">
        <span class="swatch-note" style="color:var(--color-text-on-hero)">Headline panel</span>
        <strong class="num" style="font-size:1.5rem;color:var(--color-text-hero-figure)">${lightC["surface.hero"]}</strong>
      </div>
    </div>
    <div class="canvas-panel theme-dark" data-theme="dark" style="padding:24px">
      <span class="chapter-kicker">Midnight (dark canvas)</span>
      <strong class="num" style="font-size:var(--text-heading-lg-size);color:var(--color-text-primary)">${darkC["surface.canvas"]}</strong>
      <div class="hero-panel" style="padding:16px">
        <span class="swatch-note" style="color:var(--color-text-on-hero)">Headline panel</span>
        <strong class="num" style="font-size:1.5rem;color:var(--color-text-hero-figure)">${darkC["text.heroFigure"]}</strong>
      </div>
    </div>
  </div>`;

  const orbFields = [
    {
      name: "Sky",
      role: "Primary lit glass orb highlight and pension area marker.",
      cssVar: "var(--color-orb-sky-teal-core)",
      light: lightC["orb.skyTeal.core"],
      dark: darkC["orb.skyTeal.core"],
      orbClass: "glass-orb-sky",
    },
    {
      name: "Deep teal",
      role: "Alternating orb tone, net worth highlights and light-mode links.",
      cssVar: "var(--color-orb-sky-teal-shade)",
      light: lightC["orb.skyTeal.shade"],
      dark: darkC["orb.skyTeal.shade"],
      orbClass: "glass-orb-teal",
    },
    {
      name: "Violet",
      role: "Kept strictly to orbs, the logo, small area markers and tax charts.",
      cssVar: "var(--color-orb-violet-rose-core)",
      light: lightC["orb.violetRose.core"],
      dark: darkC["orb.violetRose.core"],
      orbClass: "glass-orb-violet",
    },
    {
      name: "Rose",
      role: "Warm orb rim light and budget area highlights, never a card tint.",
      cssVar: "var(--color-orb-violet-rose-shade)",
      light: lightC["orb.violetRose.shade"],
      dark: darkC["orb.violetRose.shade"],
      orbClass: "glass-orb-rose",
    },
  ]
    .map(
      (item) => `<article class="orb-field-panel">
        <div class="orb-field-swatch" style="background:${item.cssVar}">
          <span class="glass-orb ${item.orbClass}" style="--orb-size:4.25rem" aria-hidden="true"></span>
        </div>
        <div class="orb-field-meta">
          <strong>${item.name}</strong>
          <p class="swatch-note">${item.role}</p>
          <div class="swatch-values num">
            <span class="swatch-val">Light: <strong>${item.light}</strong></span>
            <span class="swatch-val">Dark: <strong>${item.dark}</strong></span>
          </div>
        </div>
      </article>`,
    )
    .join("");

  return `<section class="chapter" id="colour">
    ${renderChapterOpener({
      num: "03",
      title: "Colour",
      lead: "Colour separates surfaces cleanly and identifies each area of household money without ever grading an outcome as good or bad.",
      visualHtml: openerVisual,
      surface: "canvas",
      hook: "chapter-03",
    })}

    <div class="spread">
      <div class="spread-inner">
        <div class="editorial-copy">
          <h3 class="sub-title">Two canvases: Mint and Midnight</h3>
          <p class="prose">
            About 60% of light mode is pale mint canvas, 30% off-white cards and 10% purposeful accents. Dark mode steps cool charcoal surfaces lighter toward the viewer, with mint headline figures and warm apricot for debt. All individual token hex values live in the Reference appendix.
          </p>
        </div>
        <div class="canvas-showcase-grid">
          <article class="canvas-panel theme-light">
            <div class="canvas-panel-head">
              <h4 class="card-title">Mint (light mode)</h4>
              <span class="swatch-val num">${lightC["surface.canvas"]} canvas</span>
            </div>
            <div class="canvas-panel-surface">
              <div class="hero-panel">
                <span class="swatch-note" style="color:var(--color-text-on-hero)">Solid mint headline panel (${lightC["surface.hero"]})</span>
                <p class="hero-figure">£21,000</p>
              </div>
              <div class="canvas-panel-cards">
                <div class="card">
                  <span class="swatch-note">Off-white card (${lightC["surface.card"]})</span>
                  <strong class="num" style="color:var(--color-chart-wealth)">Savings (${lightC["chart.wealth"]})</strong>
                </div>
                <div class="card">
                  <span class="swatch-note">Calm borrowing accent</span>
                  <strong class="num" style="color:var(--color-chart-debt)">Debt in apricot (${lightC["chart.debt"]})</strong>
                </div>
              </div>
              <div class="canvas-panel-foot">
                <span class="pill" style="background:var(--color-primary-solid);color:var(--color-primary-foreground);border-color:var(--color-primary-solid)">Charcoal button (${lightC["primary.solid"]})</span>
                <span class="swatch-val num" style="color:var(--color-primary);font-weight:600">Teal link (${lightC.primary})</span>
              </div>
            </div>
          </article>

          <article class="canvas-panel theme-dark" data-theme="dark">
            <div class="canvas-panel-head">
              <h4 class="card-title">Midnight (dark mode)</h4>
              <span class="swatch-val num">${darkC["surface.canvas"]} canvas</span>
            </div>
            <div class="canvas-panel-surface">
              <div class="hero-panel">
                <span class="swatch-note" style="color:var(--color-text-on-hero)">Deep teal headline panel (${darkC["surface.hero"]})</span>
                <p class="hero-figure">£21,000</p>
              </div>
              <div class="canvas-panel-cards">
                <div class="card">
                  <span class="swatch-note">Elevated card (${darkC["surface.card"]})</span>
                  <strong class="num" style="color:var(--color-chart-wealth)">Savings (${darkC["chart.wealth"]})</strong>
                </div>
                <div class="card">
                  <span class="swatch-note">Calm borrowing accent</span>
                  <strong class="num" style="color:var(--color-chart-debt)">Debt in apricot (${darkC["chart.debt"]})</strong>
                </div>
              </div>
              <div class="canvas-panel-foot">
                <span class="pill" style="background:var(--color-primary-solid);color:var(--color-primary-foreground);border-color:var(--color-primary-solid)">Mint button (${darkC["primary.solid"]})</span>
                <span class="swatch-val num" style="color:var(--color-primary);font-weight:600">Mint link (${darkC.primary})</span>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>

    <div class="spread spread-subtle">
      <div class="spread-inner">
        <div class="editorial-copy">
          <h3 class="sub-title">The four orb tones</h3>
          <p class="prose">
            Sky, deep teal, violet and rose give the marketing site depth while staying off page bands and card backgrounds. The three-bubble logo uses its own sky, teal and violet, one to a bubble. Three more, sage for savings, apricot for debt and petrol for accounts, appear only where an orb stands for that area.
          </p>
        </div>
        <div class="orb-field-grid">
          ${orbFields}
        </div>
        ${renderOrbTonesDiagram(tokens)}
      </div>
    </div>

    <div class="spread">
      <div class="spread-inner">
        <div class="editorial-copy">
          <h3 class="sub-title">Real controls in Mint and Midnight</h3>
          <p class="prose">
            Rendered from the buttons and badges in the product itself: primary buttons invert cleanly between themes, bright mint stays a fill rather than light-mode text, and every status badge pairs colour with a shape or icon.
          </p>
        </div>
        <div class="grid-2">
          <div class="theme-frame theme-light">
            <h4 class="card-title">Mint (light theme)</h4>
            <div class="hero-panel">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                <span class="swatch-note" style="color:var(--color-text-on-hero)">Cash and savings (Example household)</span>
                ${renderUiExampleTagSpecimen("paper")}
              </div>
              <p class="hero-figure">£21,000</p>
            </div>
            ${renderUiButtonsSpecimen()}
            ${renderUiStatusBadgesSpecimen()}
          </div>

          <div class="theme-frame theme-dark" data-theme="dark">
            <h4 class="card-title">Midnight (dark theme)</h4>
            <div class="hero-panel">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                <span class="swatch-note" style="color:var(--color-text-on-hero)">Cash and savings (Example household)</span>
                ${renderUiExampleTagSpecimen("paper")}
              </div>
              <p class="hero-figure">£21,000</p>
            </div>
            ${renderUiButtonsSpecimen()}
            ${renderUiStatusBadgesSpecimen()}
          </div>
        </div>
      </div>
    </div>

    <div class="spread spread-subtle">
      <div class="spread-inner">
        <div class="editorial-copy">
          <h3 class="sub-title">Product area colours</h3>
          <p class="prose">
            Each area of household money keeps one assigned colour across icon tiles, section headers and card edges, and the marketing site's orbs, journey stops and sample charts take the same one. Accounts is petrol, a blue-teal, in both themes. Shown on the stamps the web app draws: the ring and glyph take the area's ink on a paper seal, and debt is apricot, never rose.
          </p>
          <p class="prose">
            Mint is the brand's colour and every account starts with it. With Flump Plus, a person can pick Sky, Cobalt, Violet, Orchid, Rose or any colour of their own for their app in Settings. The pick changes the headline card, links, outlines and page background. The logo, charts and product area colours stay as they are.
          </p>
        </div>
        ${renderUiDomainTilesSpecimen()}
      </div>
    </div>

    <div class="spread">
      <div class="spread-inner">
        ${renderScreenPair({
          baseName: "web-dashboard",
          title: "Colour in the web app",
          copy: "One solid headline figure sits beside rounded net worth trend bars above quiet off-white or charcoal section cards. Each section card carries a four-pixel top bar, a pressed circular icon seal and a quiet fine-pointer light. Cards and loans, Mortgage, Savings and Pension also carry a small line on a tinted panel: solid for recorded months, dotted for the estimate, with the amount and month at each end.",
          desktopAlt: "Flump web dashboard showing net worth, trend bars and section cards",
          phoneAlt: "Flump web dashboard at phone width",
          caption:
            "Example household on the web dashboard. Debt stays in neutral ink and apricot accents rather than red, and trend bars fit positive runs cleanly between 30% and 100%.",
          layout: "pair",
        })}
      </div>
    </div>

    <div class="spread spread-subtle">
      <div class="spread-inner">
        <div class="editorial-copy">
          <h3 class="sub-title">Contrast minimums</h3>
          <p class="prose">
            Legibility is enforced automatically across both themes, including text over grained cards at the brightest peak of Home's pointer light. Never rely on colour alone to carry meaning.
          </p>
        </div>
        <div class="contrast-strip">
          <div class="contrast-stat">
            <span class="contrast-ratio">4.5:1</span>
            <strong>Body text on its surface</strong>
            <span class="swatch-note num">3:1 at 24px or 18.66px bold</span>
          </div>
          <div class="contrast-stat">
            <span class="contrast-ratio">3:1</span>
            <strong>Controls, focus rings and marks</strong>
            <span class="swatch-note">Input borders, icons and chart lines</span>
          </div>
          <div class="contrast-stat">
            <span class="contrast-ratio">1.3:1</span>
            <strong>Card edge against canvas</strong>
            <span class="swatch-note">Hairline separation without visual clutter</span>
          </div>
          <div class="contrast-stat">
            <span class="contrast-ratio">2.0 deltaE</span>
            <strong>Stepped background surfaces</strong>
            <span class="swatch-note">Distinct depth from canvas to card</span>
          </div>
        </div>
      </div>
    </div>

    ${renderProvenanceComment("STYLE-GUIDE 2.1 to 2.7, 14; UX-GUIDELINES 10, 11, 12.2; packages/tokens/src/index.ts; PRs 901, 963, 981")}
  </section>`;
}
