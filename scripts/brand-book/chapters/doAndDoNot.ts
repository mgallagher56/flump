import { renderChapterOpener, renderK2LogoSvg, renderProvenanceComment } from "../renderHelpers";
import type { BrandTokens } from "../tokens";
import { renderUiExampleTagSpecimen } from "../uiSpecimens";

const DO_ICON =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>';

const DONT_ICON =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>';

export function renderDoAndDoNotChapter(tokens: BrandTokens): string {
  const openerVisual = `<div class="opener-open-visual">
    <div class="do-dont-grid">
      <div class="do-dont-pane do-dont-pane-do">
        <span class="do-badge">${DO_ICON}<span>Do</span></span>
        <p class="prose">Facts, plain UK English, neutral cards and warm apricot for debt.</p>
      </div>
      <div class="do-dont-pane do-dont-pane-dont">
        <span class="dont-badge">${DONT_ICON}<span>Do not</span></span>
        <p class="prose">Judgements, red debt badges, animated balances or mixed scenario totals.</p>
      </div>
    </div>
  </div>`;

  const pairs: ReadonlyArray<{
    topic: string;
    doTitle: string;
    doVisual: string;
    dontTitle: string;
    dontVisual: string;
  }> = [
    {
      topic: "Debt and borrowing",
      doTitle: "Calm ink with warm apricot marker and neutral rate",
      doVisual: `<div class="mini-specimen">
        <div class="mini-specimen-bar" style="background:var(--color-chart-debt)"></div>
        <div class="mini-specimen-row">
          <span>Credit card (Example)</span>
          <span class="pill num">22.9% APR</span>
        </div>
        <strong class="mini-specimen-num num">£1,800</strong>
      </div>`,
      dontTitle: "Never mark debt in red or grade an interest rate",
      dontVisual: `<div class="mini-specimen">
        <div class="mini-specimen-bar" style="background:var(--color-status-danger-solid)"></div>
        <div class="mini-specimen-row">
          <span>Credit card (Example)</span>
          <span class="pill num" style="background:var(--color-status-danger-bg);color:var(--color-status-danger-text);border-color:var(--color-status-danger-border)">High APR</span>
        </div>
        <strong class="mini-specimen-num num" style="color:var(--color-status-danger-text)">-£1,800</strong>
      </div>`,
    },
    {
      topic: "The logo",
      doTitle: "Keep upright with clear space around all four sides",
      doVisual: `<div class="mini-specimen mini-specimen-center" style="border-style:dashed;border-color:var(--color-border-strong)">
        ${renderK2LogoSvg(tokens, { idPrefix: "do-logo", sizePx: 64 })}
      </div>`,
      dontTitle: "Never rotate, recolour or place over bright mint panels",
      dontVisual: `<div class="mini-specimen mini-specimen-center" style="background:var(--color-surface-hero);border-color:var(--color-border-hero)">
        <div style="transform:rotate(-22deg)">
          ${renderK2LogoSvg(tokens, { idPrefix: "dont-logo", sizePx: 64 })}
        </div>
      </div>`,
    },
    {
      topic: "Sentence case and labels",
      doTitle: "Plain sentence case on every heading and label",
      doVisual: `<div class="mini-specimen">
        <span class="swatch-note" style="color:var(--color-text-secondary)">Breathing room</span>
        <strong class="mini-specimen-num num">About 10.2 months</strong>
        <span class="swatch-note">How long savings would cover essential spending.</span>
      </div>`,
      dontTitle: "No all-caps labels or letter-spaced eyebrows",
      dontVisual: `<div class="mini-specimen">
        <span class="swatch-note" style="text-transform:uppercase;letter-spacing:0.14em;color:var(--color-text-secondary)">BREATHING ROOM</span>
        <strong class="mini-specimen-num num">6.4 MONTHS</strong>
        <span class="swatch-note" style="text-transform:uppercase;letter-spacing:0.08em">EMERGENCY RUNWAY</span>
      </div>`,
    },
    {
      topic: "Mint in light mode",
      doTitle: "Use deep teal for links and solid mint only as a fill behind dark ink",
      doVisual: `<div class="mini-specimen theme-light" style="background:var(--color-surface-card);color:var(--color-text-primary)">
        <div style="background:var(--color-surface-hero);color:var(--color-text-on-hero);padding:10px 12px;border-radius:var(--radius-control)">
          <strong class="num">£21,000</strong>
        </div>
        <span style="color:var(--color-primary);font-weight:600;text-decoration:underline;font-size:var(--text-body-sm-size)">How this is worked out</span>
      </div>`,
      dontTitle: "Never set links or body copy in pale mint on a light surface",
      dontVisual: `<div class="mini-specimen theme-light" style="background:var(--color-surface-card);color:var(--color-text-primary)">
        <div style="padding:10px 12px;border:1px solid var(--color-border);border-radius:var(--radius-control)">
          <strong class="num" style="color:var(--color-surface-hero)">£21,000</strong>
        </div>
        <span style="color:var(--color-surface-hero);font-weight:600;text-decoration:underline;font-size:var(--text-body-sm-size)">How this is worked out</span>
      </div>`,
    },
    {
      topic: "Saved figures and what-if areas",
      doTitle: "Isolate what-if sliders in a dashed border tagged Illustration, not saved",
      doVisual: `<div class="mini-specimen" style="background:transparent;border-style:dashed;border-color:var(--color-border-input)">
        <div class="mini-specimen-row">
          <strong style="font-size:var(--text-body-sm-size)">Model a change</strong>
          <span class="pill">Illustration, not saved</span>
        </div>
        <span class="swatch-note">Reset to saved figures</span>
      </div>`,
      dontTitle: "Never blend hypothetical inputs into saved cards or offer an Apply button",
      dontVisual: `<div class="mini-specimen">
        <div class="mini-specimen-row">
          <strong style="font-size:var(--text-body-sm-size)">New balance</strong>
          ${renderUiExampleTagSpecimen("paper")}
        </div>
        <span class="pill" style="background:var(--color-primary-solid);color:var(--color-primary-foreground);justify-self:start">Apply to my details</span>
      </div>`,
    },
    {
      topic: "Plain, non-judgemental voice",
      doTitle: "State facts plainly without grading someone's money",
      doVisual: `<div class="mini-specimen">
        <p class="prose" style="color:var(--color-text-primary)">"You owe £8,420 across 3 debts."</p>
      </div>`,
      dontTitle: "Never judge balances, compare households or tell someone what they should do",
      dontVisual: `<div class="mini-specimen">
        <p class="prose" style="color:var(--color-text-primary)">"Still carrying £8,420 of bad debt. You should clear it faster."</p>
      </div>`,
    },
  ];

  const cards = pairs
    .map(
      (item) => `<article class="card">
        <h3 class="card-title">${item.topic}</h3>
        <div class="do-dont-grid">
          <div class="do-dont-pane do-dont-pane-do">
            <span class="do-badge">${DO_ICON}<span>Do</span></span>
            <p class="swatch-note" style="color:var(--color-text-primary);font-weight:600">${item.doTitle}</p>
            ${item.doVisual}
          </div>
          <div class="do-dont-pane do-dont-pane-dont">
            <span class="dont-badge">${DONT_ICON}<span>Do not</span></span>
            <p class="swatch-note" style="color:var(--color-text-primary);font-weight:600">${item.dontTitle}</p>
            ${item.dontVisual}
          </div>
        </div>
      </article>`,
    )
    .join("");

  return `<section class="chapter" id="do-and-do-not">
    ${renderChapterOpener({
      num: "10",
      title: "Do and do not",
      lead: "Visual pairs from Flump's tokens showing what belongs in the product and what stays out.",
      visualHtml: openerVisual,
      surface: "midnight",
      hook: "chapter-10",
    })}

    <div class="spread">
      <div class="spread-inner">
        ${cards}
      </div>
    </div>

    ${renderProvenanceComment("STYLE-GUIDE; UX-GUIDELINES; COPY-GUIDE")}
  </section>`;
}
