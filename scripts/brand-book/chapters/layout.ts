import { renderRadiusScaleDiagram } from "../diagrams/radiusScale";
import { renderSpacingBlocksDiagram } from "../diagrams/spacingBlocks";
import {
  renderChapterOpener,
  renderDesktopScreenOnly,
  renderK2LogoSvg,
  renderProvenanceComment,
  renderScreenPair,
} from "../renderHelpers";
import { colorVar, shadowVar } from "../tokens";
import type { BrandTokens } from "../tokens";

export function renderLayoutChapter(tokens: BrandTokens): string {
  const readingOrder = [
    {
      label: "Page header",
      note: "Title and one plain sentence, at the same height on every page",
      dashed: false,
    },
    { label: "Headline figure", note: "One saved fact, never an estimate", dashed: false },
    { label: "Supporting cards", note: "Figures worked out from saved records", dashed: false },
    {
      label: "Your saved details",
      note: "Editable inputs separated from scenarios",
      dashed: false,
    },
    {
      label: "What-if area",
      note: "Dashed outline, with a reset to the saved figures",
      dashed: true,
    },
    { label: "Further details", note: "Collapsed behind Show details", dashed: false },
  ];

  const readingOrderHtml = `<ol class="reading-order-list">
      ${readingOrder
        .map(
          (
            step,
            i,
          ) => `<li class="reading-order-step${step.dashed ? " reading-order-step-dashed" : ""}">
            <span class="reading-step-num num">${i + 1}</span>
            <div>
              <strong style="display:block;font-size:var(--text-body-sm-size)">${step.label}</strong>
              <span class="swatch-note">${step.note}</span>
            </div>
          </li>`,
        )
        .join("")}
    </ol>`;

  const openerVisual = `<div class="opener-open-visual">
    ${renderDesktopScreenOnly({
      baseName: "web-budget",
      alt: "Your budget page at 1280px showing left over figure above income and outgoing cards",
      caption: "Example household on the budget page (desktop view).",
    })}
    <div class="opener-phone-only">
      <p class="chapter-kicker">One reading order on every page</p>
      ${readingOrderHtml}
    </div>
  </div>`;

  const shadowCards: ReadonlyArray<{
    key: keyof typeof tokens.native.light.shadows;
    level: string;
    name: string;
    note: string;
  }> = [
    {
      key: "xs",
      level: "Level 1",
      name: "Subtle lift",
      note: "Active tab thumbs and small resting pills.",
    },
    {
      key: "card",
      level: "Level 2",
      name: "Resting card",
      note: "Standard cards and tables paired with a 1 pixel edge.",
    },
    {
      key: "raised",
      level: "Level 3",
      name: "Raised surface",
      note: "Hovered cards, dragged items and sticky bars.",
    },
    {
      key: "overlay",
      level: "Level 4",
      name: "Floating overlay",
      note: "Dialogs, side sheets, menus and toasts. A pop-up form keeps Cancel and its main button in view while the fields scroll.",
    },
  ];

  const shadowDemos = shadowCards
    .map(
      (
        item,
        idx,
      ) => `<div class="shadow-stack-item" style="box-shadow:${shadowVar(item.key)};--stack-step:${idx}">
        <div class="shadow-stack-head">
          <strong>${item.name}</strong>
          <span class="chapter-kicker">${item.level}</span>
        </div>
        <p class="swatch-note">${item.note}</p>
      </div>`,
    )
    .join("");

  return `<section class="chapter" id="layout-radius-elevation">
    ${renderChapterOpener({
      num: "06",
      title: "Layout, radius and elevation",
      lead: "Saved facts always lead the page, what-if sliders stay inside dashed zones, and softer inner corners nest inside larger frames.",
      visualHtml: openerVisual,
      surface: "midnight",
      hook: "chapter-06",
    })}

    <div class="spread">
      <div class="spread-inner">
        ${renderScreenPair({
          baseName: "web-budget",
          title: "Progressive disclosure in practice",
          copy: "Your budget opens with the single left-over figure, followed by money in, money going out and what is saved, keeping detailed adjustments tucked cleanly underneath.",
          desktopAlt:
            "Your budget page at 1280px showing left over figure above income and outgoing cards",
          phoneAlt: "Your budget page at 375px phone width",
          caption:
            "Example household on the budget page. Every interactive target keeps at least 44 by 44 pixels on touch screens.",
          layout: "phone-beside",
          extraHtml: `<div style="margin-top:var(--space-2)">${readingOrderHtml}</div>`,
        })}
      </div>
    </div>

    <div class="spread spread-subtle">
      <div class="spread-inner">
        <div class="editorial-split">
          ${renderSpacingBlocksDiagram(tokens)}
          <div class="editorial-copy">
            <h3 class="sub-title">Spacing and responsive steps</h3>
            <p class="prose">
              A 4 pixel spacing scale keeps cards, gutters and sections aligned from a 375 pixel phone up to a 1440 pixel desktop.
            </p>
            <ul class="plain-list">
              <li>Phones have a bottom bar. From 768 pixels a side menu stays beside the page, one area unfolded at a time, and it collapses to a strip of icons, one for each area, each with its name shown at once on hover and focus, and no two alike. The area's pages are then in a row above the page. From 1024 pixels the areas move to the top bar.</li>
              <li>The pages of an area, such as Income, Self Assessment and Work log, sit in one row above the page title with a line under the current one. Nothing opens over the page.</li>
              <li>All features, a button in the wide top bar and More on a phone, on the website and in the app, opens every page as an icon tile over its name, grouped by area. The website leaves Profile and Settings to the profile menu. It fills the screen, and on a very large screen it is a window of its own. On the website each area has a solid card, a few still bubbles of different sizes sit in the background on both sides, and a one-line footer closes the page.</li>
              <li>In the web app the menu is on the left at every width that has one: the side menu on a tablet, and the menu button before the logo on a phone.</li>
              <li>A page header is as tall as its words, and at least 72 pixels beside bubbles, so nothing is left empty under a short title. The first card starts 36 pixels below it, or 56 on a phone.</li>
              <li>Words, figures and icons in a column share one line down each side. A button or row that shows no edge of its own lines up by its words, not by the unseen space around them.</li>
              <li>Someone with a business has a switch at the start of the top bar that names where they are, Personal or the business, and each has its own menu. On a phone it takes the logo's place. In the phone app it is at the top left of each tab, and a tablet has it in the side menu.</li>
              <li>Interactive buttons and links preserve a 44 by 44 pixel minimum tap target even in tighter desktop layouts.</li>
              <li>What-if areas use a dashed border with no background fill so estimates never look like saved balances.</li>
              <li>Decorative orbs never sit behind words. On a phone, a title beside them is given enough height that the line below starts underneath.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>

    <div class="spread">
      <div class="spread-inner">
        <div class="editorial-split editorial-split-text-first">
          <div class="editorial-copy">
            <h3 class="sub-title">Corner radii</h3>
            <p class="prose">
              A nested shape always uses a smaller corner radius than the container around it, stepping smoothly from 24 pixel trays down to 4 pixel table tags. Buttons take the 16 pixel corner. In the web app, cards with grain and summary cards take the 20 pixel panel corner, and the hero block, dialogs and sheets take the 24 pixel tray on all four corners, even where a sheet meets the edge of the screen. The marketing site uses the panel for its fact, depth and AI panels and has a 28 pixel showcase corner for its closing card. Corners step down with the compact density, which never applies on touch screens.
            </p>
          </div>
          ${renderRadiusScaleDiagram(tokens)}
        </div>
      </div>
    </div>

    <div class="spread spread-subtle">
      <div class="spread-inner">
        <div class="editorial-split">
          <div class="editorial-copy">
            <h3 class="sub-title">Elevation and shadows</h3>
            <p class="prose">
              Light mode shadows use a faint deep-green ink tint rather than cold grey-blue. Dark mode separates layers through stepped charcoal surfaces, crisp edges and subtle top highlights.
            </p>
            <p class="prose">
              In the web app a medium depth adds lit top edges and a faint sheen from the top corner of cards, buttons, tabs and the top bar, with a lit corner and a soft mint glow on the hero. Grain is a material, not a level: it never changes a surface's shadow, and it never goes on the canvas or on the panel of a dialog, sheet, popover or toast.
            </p>
          </div>
          <div class="shadow-tray">
            <div class="shadow-stack">
              ${shadowDemos}
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="spread">
      <div class="spread-inner">
        <div class="editorial-split">
          <div class="editorial-copy">
            <h3 class="sub-title">Explained figures without extra clutter</h3>
            <p class="prose">
              Calculated totals on Home and across every workspace page keep a single quiet small-stamp button beside their label. Opening the popover mounts the engine's plain sentence showing which figures were added, subtracted, multiplied or divided, leaving the reading surface calm by default while keeping the maths one tap away.
            </p>
          </div>
          <article class="card-subtle">
            <h4 class="card-title">How this is worked out</h4>
            <p class="prose">
              <strong>Example (left over each month):</strong> £3,000 money in &minus; £1,700 going out = £1,300 left over each month. Screen readers hear spoken words (<em>minus</em>, <em>equals</em>) while the visual equation stays scannable.
            </p>
          </article>
        </div>
      </div>
    </div>

    <div class="spread spread-subtle">
      <div class="spread-inner">
        <div class="editorial-split editorial-split-text-first">
          <div class="editorial-copy">
            <h3 class="sub-title">Emails</h3>
            <p class="prose">
              Every email Flump sends has one layout: the logo and name on the mint canvas, one card of at most 560 pixels with a heading, short paragraphs and at most one button, then small print. It uses the device's own font, and turns Midnight where the mail app follows a dark setting.
            </p>
            <p class="prose">
              The small print always names the company, its number and registered office, and links to the privacy notice. An email someone chose to get also says why it came and has a link to stop it. An email that is part of the service has no such link, and never carries an offer. The logo is the only picture, and nothing records who opens an email.
            </p>
          </div>
          <div style="background:${colorVar("surface.canvas")};border:1px solid ${colorVar("border")};border-radius:20px;padding:24px">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:16px">
              ${renderK2LogoSvg(tokens, { idPrefix: "email-logo", sizePx: 40 })}
              <strong>Flump</strong>
            </div>
            <div class="card-subtle" style="background:${colorVar("surface.card")}">
              <h4 class="card-title">Your monthly check-in</h4>
              <p class="prose">Your monthly check-in is ready. When you have a few minutes, open Flump to update your balances for January 2027.</p>
              <p style="margin-top:16px"><span style="display:inline-block;padding:12px 24px;border-radius:999px;font-weight:600;background:${colorVar("primary.solid")};color:${colorVar("primary.foreground")}">Open your check-in</span></p>
            </div>
            <p class="swatch-note" style="margin-top:16px">You get this email because you turned on check-in reminders. Stop these emails. You can also turn them off in Settings.</p>
          </div>
        </div>
      </div>
    </div>

    ${renderProvenanceComment("STYLE-GUIDE 4, 5 (app radii, W1), 6 (grain is a material), 7.2, rule C6; UX-GUIDELINES G15; packages/tokens/src/index.ts, layout.ts, elevation.ts, breakpoints.ts; apps/backend/src/mail/email-layout.ts")}
  </section>`;
}
