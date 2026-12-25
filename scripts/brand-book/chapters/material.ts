import { renderCardMaterialLayersDiagram } from "../diagrams/cardMaterialLayers";
import { renderGlassOrbLightingDiagram } from "../diagrams/glassOrbLighting";
import { renderChapterOpener, renderProvenanceComment, renderScreenPair } from "../renderHelpers";
import type { AppOrbTone, BrandTokens } from "../tokens";
import { renderUiCardsSpecimen } from "../uiSpecimens";

const HEADER_ORB_TONES: ReadonlyArray<AppOrbTone> = ["teal", "sky", "violet"];

function renderHeaderOrbs(): string {
  const orbs = HEADER_ORB_TONES.map(
    (tone, index) => `<span class="app-orb app-orb-${tone} app-orb-${index + 1}"></span>`,
  ).join("");
  return `<div class="app-header-mock-orbs" aria-hidden="true">${orbs}</div>`;
}

function renderAppHeaderMock(variant: "desktop" | "phone"): string {
  const phone = variant === "phone";
  return `<div class="app-header-mock app-header-mock-drift${phone ? " app-header-mock-phone" : ""}">
    <p class="app-header-mock-title">Your savings</p>
    <p class="app-header-mock-lead">Cash pots and what they earn.</p>
    ${renderHeaderOrbs()}
  </div>`;
}

export function renderMaterialChapter(tokens: BrandTokens): string {
  const driftSeconds = Number.parseFloat(tokens.authored.primitiveDurations.drift.value) / 1000;
  const orbBytes = Object.values(tokens.appLookAssets.orbs).reduce(
    (sum, pair) =>
      sum + Buffer.from(pair.light, "base64").length + Buffer.from(pair.dark, "base64").length,
    0,
  );
  const orbKb = Math.ceil(orbBytes / 1024);

  const openerVisual = `<div class="opener-hero-stack">
    <div style="display:flex;align-items:center;justify-content:center;gap:24px;padding:12px 0">
      <span class="glass-orb glass-orb-sky" style="--orb-size:7rem" aria-hidden="true"></span>
      <span class="glass-orb glass-orb-violet" style="--orb-size:4.75rem" aria-hidden="true"></span>
      <span class="glass-orb glass-orb-teal" style="--orb-size:3.75rem" aria-hidden="true"></span>
    </div>
    <p class="swatch-note">Neutral glass and paper surfaces paired with colour-tinted glass spheres.</p>
  </div>`;

  return `<section class="chapter" id="material">
    ${renderChapterOpener({
      num: "05",
      title: "Material",
      lead: "Crisp neutral card surfaces keep financial text legible. Lit glass orbs carry depth on the marketing site, and in the web app a still grain, pressed stamps and pictured orbs add texture without touching a figure.",
      visualHtml: openerVisual,
      surface: "canvas",
      hook: "chapter-05",
    })}

    <div class="spread">
      <div class="spread-inner">
        <div class="editorial-copy">
          <h3 class="sub-title">Three card surfaces</h3>
          <p class="prose">
            Solid resting cards hold saved figures, soft glass cards wrap navigation and marketing tiles, and ruled paper cards carry sample statements with a readable "Example" tag.
          </p>
          <p class="prose">
            In the web app, glass goes only on cards holding no figure. Lists of accounts are the exception. Accounts, Savings, Debt, Pension and Household all draw the same one: an icon, the name and type, one figure and an arrow, on glass. The whole row opens the account, apart from Household's shared ones, which have no page to open and so no arrow. No other card holding a figure may carry glass.
          </p>
        </div>
        ${renderUiCardsSpecimen()}
      </div>
    </div>

    <div class="spread spread-subtle">
      <div class="spread-inner">
        ${renderScreenPair({
          baseName: "marketing-features",
          title: "Glass orbs and feature cards together",
          copy: "Orbs provide calm colour and spatial depth at the top of a page while neutral feature cards keep links and descriptions crisp underneath.",
          desktopAlt:
            "Marketing features page showing glass orbs beside the headline and neutral feature cards",
          phoneAlt: "Marketing features page at phone width",
          caption:
            "Everything Flump does. Card materials stay neutral so text meets strict contrast in both themes.",
          layout: "wide",
        })}
      </div>
    </div>


    <div class="spread">
      <div class="spread-inner">
        
          <div class="editorial-copy">
            <h3 class="sub-title">Grain in the web app</h3>
            <p class="prose">
              A still, fine speckle sits on the surfaces that come forward: cards, summary cards, the hero, panels, bands, outline and secondary buttons, the top bar and the menu. The canvas behind them stays smooth, so the two layers never both carry it.
            </p>
            <ul class="plain-list">
              <li><strong>Standard</strong> grain goes everywhere it is used.</li>
              <li><strong>Figure</strong> grain, about 60% as strong, goes on any card holding a page's headline figure: summary cards, the hero and Home's section cards. An amount in a list row is not a headline figure, so the Accounts and Savings lists take the standard grain.</li>
              <li>A card states its strength itself (standard, figure or none); nothing guesses from what it holds.</li>
              <li>Never on the canvas, the phone bottom bar, tabs, inputs, filled primary, ghost or link buttons, or the panel of a dialog, sheet, popover or toast, though a card inside a dialog keeps its own.</li>
            </ul>
            <p class="prose">
              The speckle is drawn from small pre-rendered tiles, 160 pixels square, one ink per theme: dark speckle on Mint and light speckle in Midnight. Every browser draws the same speckle, so text contrast is measured over its strongest pixel. Grain never moves, and it is removed in forced colours and in print.
            </p>
          </div>
          <div class="grain-swatch-grid" data-ui-specimen="grain">
            <figure class="grain-swatch grain-swatch-standard">
              <strong class="card-title">Standard grain</strong>
              <figcaption class="swatch-note">Cards, panels, bands, the top bar and outline buttons.</figcaption>
            </figure>
            <figure class="grain-swatch grain-swatch-figure">
              <strong class="card-title num">£21,000</strong>
              <figcaption class="swatch-note">Figure grain, fainter, on a card holding a headline figure (Example household).</figcaption>
            </figure>
            <figure class="grain-swatch grain-swatch-none">
              <strong class="card-title">No grain</strong>
              <figcaption class="swatch-note">The smooth card for comparison. The canvas is always smooth.</figcaption>
            </figure>
          </div>
      </div>
    </div>

    <div class="spread spread-subtle">
      <div class="spread-inner">
        <div class="editorial-copy">
          <h3 class="sub-title">The stamp</h3>
          <p class="prose">
            Every icon tile in the web app is a stamp: a round paper seal, lit from its upper left, with a thin pressed ring just inside its edge and the glyph in its area's ink. The ring and glyph take the area colours shown in the colour chapter, and debt is apricot, never rose. Stamps come in 16, 20, 24 and 40 pixel sizes, with a ring at every size; app screens use the 40 pixel tile.
          </p>
          <p class="prose">
            Inline icons may carry a small stamp: a paper disc with no ring, chosen at each place it is used. It sits on the leading icons of outline, secondary and ghost buttons, on notices and status lines, on info buttons and on the Pause motion button, and it grows inside the control's padding, so no control or touch target changes size. Two kinds of glyph are never stamped: glyphs on a filled primary button, and direction glyphs such as chevrons, arrows, close, tick, external link and minus. On the web app's bottom bar on phones, each item is a stamp and the current page is the seal in mint ink.
          </p>
          <p class="prose">
            Stamps are decorative: the words beside them carry the meaning. In forced colours a stamp becomes a plain ring in a system colour around the glyph, and a small stamp keeps just its glyph.
          </p>
        </div>
      </div>
    </div>

    <div class="spread">
      <div class="spread-inner">
        <div class="editorial-copy">
          <h3 class="sub-title">Orbs in the web app</h3>
          <p class="prose">
            The web app shows the marketing orb as a picture, never as a live 3D scene. There are eight 256 pixel images, one for each of the four orb tones (sky, teal, violet and rose) in each theme, made from the website's bubbles and masked to a soft-edged disc with no rim. Together they weigh ${orbKb} KB, within a budget of 25 KB, and a page requests at most four. They are never preloaded, and each sits in a reserved box so nothing on the page shifts when it arrives.
          </p>
          <p class="prose">
            Page headers carry a group of three orbs at full strength, top right beside the title and lead only. Where a page opens with a card, two larger ones rest partly behind its top edge instead, and wide windows show more behind the outer edges of the cards below. They stand still. None is ever behind a word, a figure, a chart or a control. Settings does the same beside its cards, and washes each section's icon stamp with a little of its own ink. Each area keeps its tones, and Debt uses violet, teal and sky, never rose. Quieter orbs at 60% strength, standing still, sit beside empty states, onboarding art and the check-in picture, and one still orb marks the route error card.
          </p>
        </div>
        <div class="grid-2" data-ui-specimen="header-orbs">
          <figure class="card-subtle app-header-figure-wide">
            ${renderAppHeaderMock("desktop")}
            <figcaption class="swatch-note">From 768 pixels: the title and lead keep 132 pixels clear on the right, and the orbs drift within that space over ${driftSeconds} seconds.</figcaption>
          </figure>
          <figure class="card-subtle">
            ${renderAppHeaderMock("phone")}
            <figcaption class="swatch-note">At 375 pixels: three orbs in a 112 by 56 pixel box at the header's top right, and the title stops 112 pixels short of the edge so it never runs under them. On a phone with very large text the orbs are left out and the title takes the whole width.</figcaption>
          </figure>
        </div>
      </div>
    </div>

    <div class="spread">
      <div class="spread-inner">
        <div class="editorial-copy">
          <h3 class="sub-title">Live materials on the website</h3>
          <p class="prose">
            Marketing pages add slow ambient depth and pointer light around glass materials. Inside the apps, only Home's section cards and monthly check-in card add a subtle hovering pointer light over grained surfaces, with no tilt, blur or movement.
          </p>
        </div>

        <div class="grid-3">
          <figure class="motion-demo-card" data-motion-demo="hero-orbs">
            <div class="motion-stage-frame motion-orb-stage" aria-hidden="true">
              <span class="glass-orb glass-orb-sky motion-hero-orb motion-hero-orb-1"></span>
              <span class="glass-orb glass-orb-violet motion-hero-orb motion-hero-orb-2"></span>
              <span class="glass-orb glass-orb-teal motion-hero-orb motion-hero-orb-3"></span>
              <span class="glass-orb glass-orb-rose motion-hero-orb motion-hero-orb-4"></span>
            </div>
            <div class="motion-demo-body">
              <strong class="card-title">Floating glass orbs</strong>
              <figcaption class="swatch-note">
                Four glass orbs floating slowly in place, used in the top band of the features, area and AI connection pages on the website.
              </figcaption>
            </div>
          </figure>

          <figure class="motion-demo-card" data-motion-demo="bubble-field">
            <div class="motion-stage-frame motion-bubble-stage">
              <div class="motion-bubble-layer" aria-hidden="true">
                <span class="motion-bubble motion-bubble-sky motion-bubble-1"></span>
                <span class="motion-bubble motion-bubble-violet motion-bubble-2"></span>
                <span class="motion-bubble motion-bubble-teal motion-bubble-3"></span>
              </div>
              <div class="motion-bubble-copy">
                <span class="chapter-kicker">Marketing band</span>
                <p class="card-title">Soft bubbles drift behind headings, never behind figures.</p>
              </div>
            </div>
            <div class="motion-demo-body">
              <strong class="card-title">Bubble field</strong>
              <figcaption class="swatch-note">
                Soft drifting circles in the two orb colour sets, used behind marketing bands and never behind personal figures.
              </figcaption>
            </div>
          </figure>

          <figure class="motion-demo-card" data-motion-demo="tilt-light">
            <div class="motion-stage-frame motion-tilt-stage">
              <div class="motion-tilt-card" data-motion-tilt="">
                <span class="chapter-kicker">Interactive specimen</span>
                <strong class="card-title">Soft glass tile</strong>
                <p class="swatch-note">Move a pointer across this tile to see the light follow and up to six degrees of tilt.</p>
              </div>
            </div>
            <div class="motion-demo-body">
              <strong class="card-title">Tilt and light hover</strong>
              <figcaption class="swatch-note">
                Pointer light and up to six degrees of tilt on hover, used on marketing tiles. Inside the apps, Home's section cards and check-in row take the pointer light alone without tilt or movement.
              </figcaption>
            </div>
          </figure>
        </div>
      </div>
    </div>

    <div class="spread spread-subtle">
      <div class="spread-inner">
        <div class="grid-2">
          ${renderGlassOrbLightingDiagram(tokens)}
          ${renderCardMaterialLayersDiagram(tokens)}
        </div>
      </div>
    </div>

    <div class="spread">
      <div class="spread-inner">
        <article class="card">
          <h3 class="card-title">The phone app</h3>
          <p class="prose">
            The phone app carries the same grain, stamps and pictured orbs as the web app, with its own Pause motion button in the header. Their values come from the shared design tokens, so both apps match without any new colours. Its pages have large bubbles in the background: two beside the title that run off the edge of the screen, and still, fainter ones at the foot of the page. A Home card with nothing set has two in its corner, on the website too. They may pass behind a solid card but never behind words, a figure or a button, and Settings has none. Where the header keeps the title in view, its two bubbles end inside the header. In its intro a large group fills the welcome, and quieter ones stand behind an example document on a panel in the area's own faint colour, which takes whatever height the words leave. Its set-up form is a sheet of the same paper: figures are written on dashed lines, each step's orbs stand over its name, and the total sits on a mint stub at the foot, torn along a dashed edge, and follows what is typed. Page titles and headings use Plus Jakarta Sans, and body text and most figures use the phone's own font. A saved change shows in green with a light tap from the phone, and a short question before a delete is a rounded card with a red button on Android, and the system's own alert on iPhone.
          </p>
        </article>
      </div>
    </div>

    ${renderProvenanceComment("STYLE-GUIDE 2.7 (MC4, MC5, overriding the app look), 6, 7, 8.3, 14, rule C6; UX-GUIDELINES 12.1, AT3, AT8; CROSS-PLATFORM; PRs 963, 968, 1012; Card.styles.ts; GlassOrb.styles.ts; IconTile.tsx; OrbGroup.styles.ts; PageHeader.styles.ts; packages/ui/src/assets")}
  </section>`;
}
