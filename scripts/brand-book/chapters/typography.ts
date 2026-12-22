import { renderTypeLadderDiagram } from "../diagrams/typeLadder";
import { renderChapterOpener, renderProvenanceComment, renderScreenPair } from "../renderHelpers";
import { colorVar } from "../tokens";
import type { BrandTokens } from "../tokens";
import { renderUiExampleTagSpecimen } from "../uiSpecimens";

export function renderTypographyChapter(tokens: BrandTokens): string {
  const { authored } = tokens;

  const openerVisual = `<div class="opener-hero-stack" style="justify-items:start;text-align:left">
    <div class="specimen-glyph" style="font-family:var(--font-heading);color:var(--color-text-primary)">Aa</div>
    <p class="hero-figure">£96,000</p>
    <p class="opener-statement-body">Plus Jakarta Sans for headings paired with Inter in fixed-width numerals for every figure.</p>
  </div>`;

  const samples: Array<{
    role: string;
    family: "heading" | "body";
    fontSizeCss: string;
    weight: string;
    lineHeight: string;
    tabular?: boolean;
    muted?: boolean;
    use: string;
    sampleText: string;
    wide?: boolean;
  }> = [
    {
      role: "Display headline",
      family: "heading",
      fontSizeCss: authored.webTextStyles.display.value.fontSize,
      weight: authored.webTextStyles.display.value.fontWeight,
      lineHeight: authored.webTextStyles.display.value.lineHeight,
      use: "Website opening headline",
      sampleText: "All your money. One clear picture.",
      wide: true,
    },
    {
      role: "Page title",
      family: "heading",
      fontSizeCss: authored.webTextStyles.pageTitle.value.fontSize,
      weight: authored.webTextStyles.pageTitle.value.fontWeight,
      lineHeight: authored.webTextStyles.pageTitle.value.lineHeight,
      use: "App page title, at the display size, still the largest text on the page",
      sampleText: "Your mortgage",
    },
    {
      role: "Headline figure",
      family: "body",
      fontSizeCss: authored.webTextStyles.numeric.hero.value.fontSize,
      weight: authored.webTextStyles.numeric.hero.value.fontWeight,
      lineHeight: authored.webTextStyles.numeric.hero.value.lineHeight,
      tabular: true,
      use: "Main total on a page (Example household)",
      sampleText: "£96,000",
    },
    {
      role: "Key answer figure",
      family: "body",
      fontSizeCss: authored.webTextStyles.numeric.result.value.fontSize,
      weight: authored.webTextStyles.numeric.result.value.fontWeight,
      lineHeight: authored.webTextStyles.numeric.result.value.lineHeight,
      tabular: true,
      use: "Calculated answer inside a section (Example household)",
      sampleText: "£21,000",
    },
    {
      role: "Summary card figure",
      family: "body",
      fontSizeCss: authored.webTextStyles.numeric.kpi.value.fontSize,
      weight: authored.webTextStyles.numeric.kpi.value.fontWeight,
      lineHeight: authored.webTextStyles.numeric.kpi.value.lineHeight,
      tabular: true,
      use: "Supporting card figure (Example household)",
      sampleText: "£1,800",
    },
    {
      role: "Section title",
      family: "heading",
      fontSizeCss: authored.webTextStyles.heading.lg.value.fontSize,
      weight: authored.webTextStyles.heading.lg.value.fontWeight,
      lineHeight: authored.webTextStyles.heading.lg.value.lineHeight,
      use: "Major section heading",
      sampleText: "Cash and savings",
    },
    {
      role: "Lead paragraph",
      family: "body",
      fontSizeCss: authored.webTextStyles.body.lg.value.fontSize,
      weight: authored.webTextStyles.body.lg.value.fontWeight,
      lineHeight: authored.webTextStyles.body.lg.value.lineHeight,
      use: "Opening summary line",
      sampleText: "Accounts, budget, pay, savings, pension and debts in one place.",
      wide: true,
    },
    {
      role: "Body text",
      family: "body",
      fontSizeCss: authored.webTextStyles.body.md.value.fontSize,
      weight: authored.webTextStyles.body.md.value.fontWeight,
      lineHeight: authored.webTextStyles.body.md.value.lineHeight,
      use: "Default reading copy",
      sampleText: "Add your first account to see your monthly picture.",
    },
    {
      role: "Empty figure",
      family: "body",
      fontSizeCss: authored.webTextStyles.numeric.unset.value.fontSize,
      weight: authored.webTextStyles.numeric.unset.value.fontWeight,
      lineHeight: authored.webTextStyles.numeric.unset.value.lineHeight,
      tabular: true,
      muted: true,
      use: "Quiet placeholder when no figure is entered yet",
      sampleText: "Not set",
    },
    {
      role: "Small label",
      family: "body",
      fontSizeCss: authored.webTextStyles.label.sm.value.fontSize,
      weight: authored.webTextStyles.label.sm.value.fontWeight,
      lineHeight: authored.webTextStyles.label.sm.value.lineHeight,
      use: "Smallest text anywhere (12px): card labels and table headers",
      sampleText: "Breathing room (how many months savings would cover essential spending)",
    },
  ];

  const specimenCardsHtml = samples
    .map((item) => {
      const fontVar = item.family === "heading" ? "var(--font-heading)" : "var(--font-body)";
      const wordSpace =
        item.family === "heading"
          ? `word-spacing:${authored.webTextStyles.display.value.wordSpacing};`
          : "";
      const fvn = item.tabular ? "font-variant-numeric:tabular-nums;" : "";
      const col = item.muted ? colorVar("text.muted") : colorVar("text.primary");
      const tag = item.tabular && !item.muted ? ` ${renderUiExampleTagSpecimen("paper")}` : "";
      const wideCls = item.wide ? " type-specimen-card-wide" : "";
      return `<article class="type-specimen-card${wideCls}">
        <div class="type-specimen-role">
          <strong>${item.role}</strong>
          <span class="swatch-note">${item.use}</span>
        </div>
        <div style="font-family:${fontVar};font-size:${item.fontSizeCss};font-weight:${item.weight};line-height:${item.lineHeight};color:${col};${wordSpace}${fvn}">${item.sampleText}${tag}</div>
      </article>`;
    })
    .join("");

  return `<section class="chapter" id="typography">
    ${renderChapterOpener({
      num: "04",
      title: "Typography",
      lead: "Two self-hosted variable typefaces keep headings warm and approachable while figures align cleanly down every column.",
      visualHtml: openerVisual,
      surface: "midnight",
      hook: "chapter-04",
    })}

    <div class="spread">
      <div class="spread-inner">
        <div class="grid-2">
          <article class="specimen-sheet">
            <span class="chapter-kicker">Display and headings</span>
            <div class="specimen-glyph" style="font-family:var(--font-heading)">Plus Jakarta Sans</div>
            <p class="prose" style="font-family:var(--font-heading);font-size:1.25rem;line-height:1.45;word-spacing:${authored.webTextStyles.display.value.wordSpacing}">
              ABCDEFGHIJKLMNOPQRSTUVWXYZ<br>abcdefghijklmnopqrstuvwxyz<br>0123456789 £ % . ,
            </p>
            <p class="swatch-note">
              Weights 600 and 700, sentence case everywhere, with slight extra word spacing on web headings so bold words stay open and scannable.
            </p>
          </article>

          <article class="specimen-sheet">
            <span class="chapter-kicker">Body copy and tabular figures</span>
            <div class="specimen-glyph" style="font-family:var(--font-body)">Inter</div>
            <div class="tabular-demo-list">
              <div class="tabular-demo-row"><span>Cash and savings</span><span class="tabular-demo-fig">£21,000</span></div>
              <div class="tabular-demo-row"><span>Workplace pension</span><span class="tabular-demo-fig">£96,000</span></div>
              <div class="tabular-demo-row"><span>Credit card (22.9% APR)</span><span class="tabular-demo-fig">£1,800</span></div>
              <div class="tabular-demo-row"><span>Left over each month</span><span class="tabular-demo-fig">£639</span></div>
            </div>
            <p class="swatch-note">
              Example household figures in fixed-width tabular numerals and UK formatting, keeping pound signs, commas and decimals aligned without jitter.
            </p>
          </article>
        </div>
      </div>
    </div>

    <div class="spread spread-subtle">
      <div class="spread-inner">
        <div class="editorial-copy">
          <h3 class="sub-title">Type specimen spread</h3>
          <p class="prose">Each style set at its real size in product copy, never smaller than 12 pixels. Exact weights and line heights are in the Reference appendix.</p>
        </div>
        <div class="type-specimen-spread">
          ${specimenCardsHtml}
        </div>
        ${renderTypeLadderDiagram(tokens)}
      </div>
    </div>

    <div class="spread">
      <div class="spread-inner">
        ${renderScreenPair({
          baseName: "web-pension",
          title: "Hierarchy in practice",
          copy: "One page title, one headline total in fixed-width figures, one supporting figure below and plain details underneath.",
          desktopAlt:
            "Your pension page at 1280px width showing total pot figure and monthly contributions",
          phoneAlt: "Your pension page at 375px phone width",
          caption:
            "Example household on the pension page. Body lines stay under 75 characters and scale cleanly up to 200% zoom.",
          layout: "wide",
        })}
      </div>
    </div>

    ${renderProvenanceComment("STYLE-GUIDE 3.1 to 3.3; packages/tokens/src/typography.ts; packages/ui/src/fonts/fonts.css")}
  </section>`;
}
