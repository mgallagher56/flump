import { renderPaletteEvolutionDiagram } from "../diagrams/paletteEvolution";
import {
  renderChapterOpener,
  renderDocumentPictureSvg,
  renderFlatSceneSvg,
  renderK2LogoSvg,
  renderProvenanceComment,
  renderThemedImage,
} from "../renderHelpers";
import type { BrandTokens } from "../tokens";

interface KeyFrame {
  file: string;
  title: string;
  date: string;
  caption: string;
  chosen?: boolean;
}

const MARKETING_KEY_FRAMES: ReadonlyArray<KeyFrame> = [
  {
    file: "proto-first-round.jpg",
    title: "First round: quiet interactive details",
    date: "26 November 2026",
    caption:
      "Early exploration kept the page mostly still and tested small interactive responses around the dashboard summary.",
  },
  {
    file: "proto-orb-guide.jpg",
    title: "The glass orb as a guide",
    date: "26 November 2026",
    caption:
      "Placed a lit glass orb beside the headline as a visual guide that could travel with the reader down the page.",
  },
  {
    file: "proto-scroll-journey.jpg",
    title: "The scroll journey",
    date: "26 November 2026",
    caption:
      "Tested a continuous dotted path carrying small floating spheres through each area of household money.",
  },
  {
    file: "proto-chosen-home.jpg",
    title: "The chosen home page design",
    date: "26 and 27 November 2026",
    caption:
      "Combined assembling document cards over the finished dashboard at the top with the calm scroll journey underneath.",
    chosen: true,
  },
];

export function renderEvolutionChapter(tokens: BrandTokens): string {
  const openerVisual = `<div class="opener-open-visual">
    ${renderThemedImage({
      lightFile: "baseline-2026-11-14-home-light.jpg",
      darkFile: "baseline-2026-11-14-home-dark.jpg",
      alt: "Flump marketing home page on 14 November 2026 in the initial warm cream and deep green palette",
      width: 960,
      height: 675,
      caption: "Where it started on 14 November 2026: warm cream grounds and deep green panels.",
    })}
  </div>`;

  const keyFramesHtml = MARKETING_KEY_FRAMES.map((frame) => {
    const cls = frame.chosen ? "contact-tile contact-tile-chosen" : "contact-tile";
    return `<figure class="${cls}">
      <img class="history-img" src="assets/history/${frame.file}" alt="${frame.title} in dark theme" width="960" height="600" loading="lazy"/>
      <figcaption class="contact-tile-meta">
        <span class="contact-tile-title">${frame.title}</span>
        <span class="contact-tile-date">${frame.date}</span>
        <span class="swatch-note">${frame.caption}</span>
      </figcaption>
    </figure>`;
  }).join("");

  return `<section class="chapter" id="evolution">
    ${renderChapterOpener({
      num: "11",
      title: "How the brand has evolved",
      lead: "Two focused weeks in November 2026 moved Flump from a warm cream palette to Mint and Midnight, paper documents and the three-bubble mark.",
      visualHtml: openerVisual,
      surface: "midnight",
      hook: "chapter-11",
    })}

    <div class="spread">
      <div class="spread-inner">
        <div class="timeline">
          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">14 to 20 November 2026</span>
              <h3 class="card-title">The first look: warm cream, deep green and sand</h3>
            </div>
            <p class="prose">
              The initial release paired warm cream backgrounds and sand-tinted neutrals with deep teal-green headline panels, Plus Jakarta Sans headings and Inter body text. On 15 November, a round of updates added a soft plum accent, simple flat illustrations, the setup progress ring and the plain-language label "Breathing room" (how many months savings would cover essential spending).
            </p>
            <div class="grid-2">
              ${renderThemedImage({
                lightFile: "baseline-2026-11-14-dash-light.jpg",
                darkFile: "baseline-2026-11-14-dash-dark.jpg",
                alt: "Web dashboard on 14 November 2026 in the first warm cream and deep green palette",
                width: 960,
                height: 570,
                caption:
                  "Web dashboard on 14 November 2026: warm cream canvas, deep green net worth panel and red debt figures before the calm colour rules.",
              })}
              ${renderThemedImage({
                lightFile: "baseline-2026-11-20-home-light.jpg",
                darkFile: "baseline-2026-11-20-home-dark.jpg",
                alt: "Marketing home page on 20 November 2026 in the warm cream and deep green palette",
                width: 960,
                height: 675,
                caption:
                  'Home page on 20 November 2026: "All your money. One clear picture." with the updated Breathing room summary.',
              })}
            </div>
            ${renderProvenanceComment("DECISIONS.md (round 5, 12 Nov 2026), STYLE-GUIDE 14, commits f9e258b65, fd845e44f, c9bf34005, 9e385a3dc, f80ed2fc6")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">24 and 25 November 2026</span>
              <h3 class="card-title">Moving to Midnight and Mint</h3>
            </div>
            <p class="prose">
              We replaced the warm cream and deep green look on 24 November 2026 to give Flump a look of its own. Mint introduced a pale mint canvas with a solid mint headline card and charcoal primary buttons; Midnight introduced cool charcoal surfaces with mint figures. On 25 November, the light logo mark returned from charcoal to deep teal.
            </p>
            <div class="grid-2">
              ${renderThemedImage({
                lightFile: "baseline-2026-11-20-dash-light.jpg",
                darkFile: "baseline-2026-11-20-dash-dark.jpg",
                alt: "Web dashboard before the switch on 20 November 2026",
                width: 960,
                height: 477,
                caption: "Before (20 November 2026): warm cream and warm dark surfaces.",
              })}
              ${renderThemedImage({
                lightFile: "baseline-2026-11-25-dash-light.jpg",
                darkFile: "baseline-2026-11-25-dash-dark.jpg",
                alt: "Web dashboard after the Midnight and Mint switch on 25 November 2026",
                width: 960,
                height: 477,
                caption:
                  "After (25 November 2026): Mint in light mode and cool charcoal Midnight in dark mode. The seven vertical bars on the right of the headline card show the net worth trend across recent months.",
              })}
            </div>
            ${renderPaletteEvolutionDiagram(tokens)}
            ${renderProvenanceComment("STYLE-GUIDE 14 (24 and 25 Nov 2026), DECISIONS.md (24 Nov 2026), PRs 901, 913, 937, commits 8734d8a21, 79e77ba59, 515cbcb92")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">15 to 27 November 2026</span>
              <h3 class="card-title">Pictures: from flat scenes to paper documents</h3>
            </div>
            <p class="prose">
              Early illustrations used simple rounded geometric scenes with a sun and dotted arc. On 27 November 2026, Flump moved to tilted paper documents, bank cards and calendar slips drawn from shared shape data, keeping every sample figure clearly marked with a readable "Example" tag.
            </p>
            <div class="grid-2">
              <figure class="card-subtle">
                ${renderFlatSceneSvg(tokens.illustration.scenes["check-in-done"], "Earlier flat illustration of a completed monthly check-in", "hist-flat-checkin")}
                <figcaption class="swatch-note">Before: flat geometric calendar scene with rounded forms and confirmation tick.</figcaption>
              </figure>
              <figure class="card-subtle">
                ${renderDocumentPictureSvg(tokens, tokens.illustration.definitions["check-in-done"], "hist-doc-checkin", "app")}
                <figcaption class="swatch-note">After: paper check-in slip drawn directly from vector shapes, carrying the "Example" tag.</figcaption>
              </figure>
            </div>
            ${renderProvenanceComment("STYLE-GUIDE 8.1, 8.3, 14; PR 968 (cac6aab93); Illustration.scenes.tsx and Illustration.documents.ts")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">26 and 27 November 2026</span>
              <h3 class="card-title">Designing the home page</h3>
            </div>
            <p class="prose">
              On 26 and 27 November 2026, thirteen interactive motion prototypes tested how the marketing site should move without overwhelming people. Four key stages trace the path from quiet interactive details to the chosen design.
            </p>
            <div class="theme-frame theme-dark proto-dark-gallery" data-theme="dark">
              <div class="grid-2">
                ${keyFramesHtml}
              </div>
              <p class="swatch-note">Captured and shown in dark mode (Midnight).</p>
            </div>
            ${renderProvenanceComment("origin/claude/marketing-motion-prototypes-66c08d commits 35544df46, e82a4bf0f, 502794f3a, 6f3f0922d (2026-11-26) and 015481a1d, 588ba532d, 82fe9b9a3, a2d7c8ca7, 034c0069e, 64e1b45aa, 8763cade2 (2026-11-27); ROLLOUT-PLAN.md; DECISIONS.md (27 Nov 2026, D1 to D7)")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">27 and 28 November 2026</span>
              <h3 class="card-title">The finished home page</h3>
            </div>
            <p class="prose">
              On 27 and 28 November 2026, the rebuilt home page and feature pages shipped with assembling document cards, glass orbs and the new three-bubble mark, while leaving full-width solid colour bands behind.
            </p>
            ${renderThemedImage({
              lightFile: "baseline-2026-11-25-home-light.jpg",
              darkFile: "baseline-2026-11-25-home-dark.jpg",
              alt: "Marketing home page before the rebuild on 25 November 2026",
              width: 960,
              height: 675,
              caption: "Before (25 November 2026): single-column hero above a solid colour band.",
            })}
            <div class="grid-2">
              <figure class="history-figure">
                <div class="history-video-wrap">
                  <video class="history-video" muted loop playsinline preload="metadata" poster="assets/history/baseline-2026-11-28-home-light.jpg" width="960" height="675" data-brand-video="hero">
                    <source src="assets/video/home-hero-light.webm" type="video/webm">
                  </video>
                  <img class="history-video-poster" src="assets/history/baseline-2026-11-28-home-light.jpg" alt="Still poster of the home page hero assembling in light theme" width="960" height="675" loading="lazy"/>
                </div>
                <div class="video-controls-bar">
                  <button type="button" class="video-toggle-btn" data-video-toggle="hero" aria-label="Play home page hero recording" aria-pressed="false">Play</button>
                </div>
                <figcaption class="swatch-note">After (28 November 2026): the finished home page hero assembling from six household documents in light theme.</figcaption>
              </figure>
              <figure class="history-figure">
                <div class="history-video-wrap">
                  <video class="history-video" muted loop playsinline preload="metadata" poster="assets/history/baseline-2026-11-28-home-dark.jpg" width="960" height="600" data-brand-video="journey">
                    <source src="assets/video/home-journey-dark.webm" type="video/webm">
                  </video>
                  <img class="history-video-poster" src="assets/history/baseline-2026-11-28-home-dark.jpg" alt="Still poster of the home page scroll journey in dark theme" width="960" height="600" loading="lazy"/>
                </div>
                <div class="video-controls-bar">
                  <button type="button" class="video-toggle-btn" data-video-toggle="journey" aria-label="Play scroll journey recording" aria-pressed="false">Play</button>
                </div>
                <figcaption class="swatch-note">The scroll journey stepping through Flump's money areas in dark theme.</figcaption>
              </figure>
            </div>
            ${renderProvenanceComment("Visual baselines 79e77ba59 (25 Nov 2026) and 2949ac139 (28 Nov 2026); PRs 975, 980, 986; .brand-inputs/v2/home-hero-light.webm and home-journey-dark.webm")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">12 to 27 November 2026</span>
              <h3 class="card-title">The logo: from a soft teal blob to three glass bubbles</h3>
            </div>
            <p class="prose">
              Flump began with a soft teal blob. When the marketing site introduced lit glass bubbles, design rounds tested clearer silhouettes that could still read at small tab sizes before landing on the three-bubble mark on 27 November 2026.
            </p>

            <div class="card-subtle">
              <h4 class="card-title">The earlier mark: a soft teal blob</h4>
              <div class="logo-old-frame">
                ${renderThemedImage({
                  lightFile: "logo-old-light.png",
                  darkFile: "logo-old-dark.png",
                  alt: "Earlier soft teal blob Flump mark and wordmark",
                  width: 976,
                  height: 298,
                  caption:
                    "Soft teal blob mark used from 12 November 2026 through the initial Midnight and Mint release.",
                })}
              </div>
            </div>

            <h4 class="sub-title">Two core alternatives considered</h4>
            <div class="logo-alt-grid">
              ${renderThemedImage({
                lightFile: "logo-alt-rising-light.png",
                darkFile: "logo-alt-rising-dark.png",
                alt: "Alternative logo: rising bubbles",
                width: 976,
                height: 298,
                caption: "Rising bubbles: a large base bubble lifting two smaller spheres.",
              })}
              ${renderThemedImage({
                lightFile: "logo-alt-cluster-light.png",
                darkFile: "logo-alt-cluster-dark.png",
                alt: "Alternative logo: bubble cluster",
                width: 976,
                height: 298,
                caption: "Bubble cluster: four nested spheres grouped around the teal core.",
              })}
            </div>

            <h4 class="sub-title">The chosen three-bubble mark</h4>
            <div class="logo-showcase-hero">
              ${renderK2LogoSvg(tokens, { idPrefix: "hist-chosen-logo", sizePx: 280, title: "Chosen three-bubble Flump mark" })}
              <div>
                <div class="brand-wordmark">Flump</div>
                <p class="prose">Three glass bubbles climbing over one floor shadow adapt cleanly to light and dark themes from shared geometry, and simplify to crisp flat fills at browser tab size. On 23 December 2026 each bubble became one colour throughout. A second colour on the lower right edges had read as purple and red spots.</p>
              </div>
            </div>
            ${renderProvenanceComment("STYLE-GUIDE 9 and 14 (27 Nov 2026); PR 981 (5bf009a04); earlier teal blob commit 14f119be6 (12 Nov 2026); .brand-inputs/v2/r1-1, r1-4, r2-6; FlumpLogo.art.ts")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">1 to 3 December 2026</span>
              <h3 class="card-title">The web app gains texture</h3>
            </div>
            <p class="prose">
              On 1 and 2 December 2026 the owner approved a redesign of the app, and its first part shipped to the web app on 3 December. Cards gained a still grain, fainter where a headline figure sits. Every icon tile became a pressed paper stamp. Page headers gained pictures of the website's orbs, drifting slowly beside the title with a "Pause motion" button in the top bar. Page titles grew to the display size, and cards, the hero, dialogs and sheets took softer corners. Figures, colour rules and contrast stayed as strict as before, and the phone app follows in its own foundation work.
            </p>
            ${renderProvenanceComment("STYLE-GUIDE 14 (2 Dec 2026, slice W1); PRODUCTION-PLAN.md section 3, W1; PR 1012 (main 7b4e02c5c); W1 deviations approved by the owner on 3 Dec 2026")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">3 December 2026</span>
              <h3 class="card-title">Budget ledger, check-in, Settings and the menu</h3>
            </div>
            <p class="prose">
              The budget's category list became a ledger, with each amount in its own column and a suggestion to link an account set as a paper slip under its row. The monthly check-in moved to teal outline buttons, with a dashed, grey Update until a figure is typed, and its finished state shows the month in brief on a paper slip and net worth on a mint card. Settings lays its data choices out two by two, with both delete actions together below a divider, and gains a compact Motion card. The menu became a card with rounded inner corners: labelled groups, the current page as a raised mint pill, a plain fill on hover, and Settings, Connect AI and Calculators as a two-column set above Sign out. The Budget page dropped the line under its figures that spelt out how left over is worked out; the headline's tip says it.
            </p>
            ${renderProvenanceComment("STYLE-GUIDE 14 (W4, 3 Dec 2026); PRODUCTION-PLAN W4; prototype 08bdad7c5 prototype-r4.css sections 2, 6, 7, 8, 10")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">3 December 2026</span>
              <h3 class="card-title">Home net worth trend and fine-pointer light</h3>
            </div>
            <p class="prose">
              Home's net worth trend fits positive monthly runs cleanly between 30% and 100% height (holding a calm 60% line when nearly flat or showing one month, marking up to three missed months with quiet baseline dots, and appending today's balance when this month has no check-in yet), while dropping back to a drawn zero line on an uncropped scale whenever any month reaches zero or below. Home's section cards and check-in row also gain a gentle radial pointer light on hovering mice and trackpads, turning off under reduced motion while keyboard focus keeps a still light centred at the top.
            </p>
            ${renderProvenanceComment("STYLE-GUIDE 2.7, 11.1, 14 (W2, 3 Dec 2026); UX-GUIDELINES C6, AT3; data-viz.md")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">3 December 2026</span>
              <h3 class="card-title">App redesign W3: paper documents on the first screens</h3>
            </div>
            <p class="prose">
              Shared paper document pictures replaced flat scenes in web empty states, onboarding, the terms screen and app error pages. Spacing inside <code>DOCUMENT_SPACING</code> grew the paper canvases instead of shrinking labels below 12 pixels, <code>not-found-app</code> added Home and Accounts destination tabs with one still sky orb, and onboarding gained uncropped step art with a 280ms entrance that stops under reduced motion.
            </p>
            ${renderProvenanceComment("STYLE-GUIDE 8.2, 8.3, 11.1, 14 (3 Dec 2026); PRODUCTION-PLAN A5, A6, A11 to A13, G9, G10, G12")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">3 December 2026</span>
              <h3 class="card-title">Explained figures across every calculation</h3>
            </div>
            <p class="prose">
              Added a shared <code>FigureWorking</code> contract alongside every real finance-engine calculation and wired the small-stamped "How this is worked out" popover across 33 places spanning Home, Accounts, History, Budget, Pay, Debt, Savings and Pension, retiring the inline budget equation chip cleanly while keeping mobile entry exports in sync.
            </p>
            ${renderProvenanceComment("STYLE-GUIDE 7.2, 14 (W5, 3 Dec 2026); UX-GUIDELINES G15; PRODUCTION-PLAN W5")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">22 December 2026</span>
              <h3 class="card-title">A design pass over the site and the web app</h3>
            </div>
            <p class="prose">
              A review looked at every page of the site and the apps, and the first fixes brought small details back in line. Headings got back the word spacing they were drawn with, orbs were given room so they never sit behind a title or the line under it, summary cards took the same corners and padding as every other card, with slightly tighter padding on a phone, and guides and calculators opened from the app show the app's one footer. The add button from phones came to the top bar on tablets and desktops, and on phones it steps aside while the page scrolls down. The phone app took the brand's heading font, a smaller page header, green saved messages and light taps for a save, a choice or a problem. On the web, whatever opens now closes the way it came, and a balance you save fades to its new figure over one pale wash. Every list of accounts now reads the same way, and page titles and headline cards start at one height from page to page. A screen keeps to four kinds of button, longer histories share one "Show details", and the introduction's Next button stays put from step to step. On the marketing home page each stop sets off while the last one is still going, so the frame is never empty, and cards further down arrive in half the time. Each area has one colour on the site, the web and the phone, Accounts has its own petrol in both themes, and information messages are a muted blue in place of indigo. Last came the small things: explanations on the phone open under the figure they explain, buttons on a tablet stop at a readable width, a page's info button stays beside the last word of its title, the two plans on the pricing page sit side by side, and a chart's label never lies on its own line.
            </p>
            ${renderProvenanceComment("STYLE-GUIDE 2.7 (MC5), 3, 5, 12; PR 1476")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">23 December 2026</span>
              <h3 class="card-title">No plain sections on the site</h3>
            </div>
            <p class="prose">
              The last bands of bare bullets on the marketing site were redrawn. Steps are numbered down a line, as on the home page. Short facts are each led by a teal stamp that pictures them. The five areas became tiles, each under its own orb. Nothing moves beside set-up steps, and the legal pages stay plain text.
            </p>
            ${renderProvenanceComment("docs/audit/plans/decisions/2026-12-23-plain-marketing-sections.md; StepRail, StampList, AreaPills")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">23 December 2026</span>
              <h3 class="card-title">Settings headings move beside their cards</h3>
            </div>
            <p class="prose">
              On the web Settings tabs one section ran into the next. Each heading now sits in a column to the left of its card on a wide screen, the rule under it is gone, and the sections sit further apart. On a narrow screen the heading stays above its card.
            </p>
            ${renderProvenanceComment("STYLE-GUIDE 12.5; decisions/2026-12-23-settings-section-headings.md")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">23 December 2026</span>
              <h3 class="card-title">The phone's terms screen, without a picture</h3>
            </div>
            <p class="prose">
              On the phone the picture over the terms left most of its panel empty. Four still orbs now sit over a larger heading, the two documents are rows that open inside the app, and the two large download buttons became rows of one card, here and in Settings.
            </p>
            ${renderProvenanceComment("docs/audit/plans/decisions/2026-12-23-phone-terms-screen.md; ListRow, LegalReaderSheet")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">24 December 2026</span>
              <h3 class="card-title">Small graphs on the Home cards</h3>
            </div>
            <p class="prose">
              Cards and loans, Mortgage, Savings and Pension each gain a small line in their own colour on a softly tinted panel. Recorded months are solid and the next 12 months are dotted. The first and last amounts sit above their months, and the scale keeps a small change looking small.
            </p>
            ${renderProvenanceComment("STYLE-GUIDE 2.4 (24 Dec 2026); data-viz.md, Home card graphs; UX-GUIDELINES C1, C5")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">24 December 2026</span>
              <h3 class="card-title">Home reads the same on the phone</h3>
            </div>
            <p class="prose">
              The phone app's Home took the website's section cards: a coloured bar along the top, a stamp, one figure, one line and one link, in the order each person chose. The info button moved to the corner of every figure card on the phone, on a soft tint over the hero, and a pencil beside it changes what counts in net worth without leaving Home.
            </p>
            ${renderProvenanceComment("apps/mobile/src/components/HomeCard/HomeCard.tsx, HomeSectionsSheet, InfoTip; E12-mobile-parity-log.md")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">24 December 2026</span>
              <h3 class="card-title">The phone's controls match the website's</h3>
            </div>
            <p class="prose">
              Form boxes on the phone are softly tinted and turn to the card colour while you type, choice boxes point down, and switches are larger with a tick when on. "Show details" and its like are small outlined pills. The guidance note is one quiet line under a hairline, and page help closes from a cross beside the page's name.
            </p>
            ${renderProvenanceComment("apps/mobile/src/components/DisclosurePill, Switch, SelectField, ProjectionNotice, PageHelp; E12-mobile-parity-log.md")}
          </article>

          <article class="timeline-entry">
            <div class="timeline-head">
              <span class="pill num">24 December 2026</span>
              <h3 class="card-title">Feature pages drawn as charts</h3>
            </div>
            <p class="prose">
              Feature pages can explain themselves with pictures of one example: bars either side of a line for who owes and who is owed, ribbons as thick as each payment, and one bar cut into named parts. Each person keeps one colour, with their name and amount beside it.
            </p>
            ${renderProvenanceComment("data-viz.md, Example pictures on the marketing feature pages; BalanceBars, SettleRibbons, SplitBar")}
          </article>
        </div>
      </div>
    </div>

    ${renderProvenanceComment("STYLE-GUIDE 2.2, 2.7, 8.3, 9, 14; DECISIONS.md; ROLLOUT-PLAN.md; PRODUCTION-PLAN.md; git history; visual baselines; PRs 901 to 1012")}
  </section>`;
}
