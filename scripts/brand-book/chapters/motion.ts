import {
  renderChapterOpener,
  renderDesktopScreenOnly,
  renderProvenanceComment,
  renderScreenPair,
} from "../renderHelpers";
import { toCssIdent } from "../tokens";
import type { BrandTokens } from "../tokens";
import { renderUiExampleTagSpecimen, renderUiStatusBadgesSpecimen } from "../uiSpecimens";

function parseMs(raw: string): number {
  return Number.parseFloat(raw.replace(/ms$/i, ""));
}

export function renderMotionChapter(tokens: BrandTokens): string {
  const { primitiveDurations, marketingDurations } = tokens.authored;
  const h = tokens.sampleHousehold;
  const numFmt = new Intl.NumberFormat("en-GB");

  const appMinMs = numFmt.format(parseMs(primitiveDurations.fast.value));
  const appMaxMs = numFmt.format(parseMs(primitiveDurations.scene.value));
  const mktMinMs = numFmt.format(parseMs(marketingDurations.stagger.value));
  const mktMaxMs = numFmt.format(parseMs(marketingDurations.hero.value));
  const pendingDelayMs = numFmt.format(parseMs(primitiveDurations.pendingDelay.value));
  const countMs = parseMs(marketingDurations.count.value);
  const maxBarMs = parseMs(marketingDurations.hero.value);
  const driftSeconds = numFmt.format(parseMs(primitiveDurations.drift.value) / 1000);

  const openerVisual = `<div class="opener-open-visual">
    ${renderDesktopScreenOnly({
      baseName: "marketing-feature-budget",
      alt: "Budget and breathing room marketing page at 1280px showing glass orbs",
      caption: "Glass orbs and calm motion on the marketing site.",
    })}
    <div class="opener-phone-only">
      <div class="grid-2">
        <div class="motion-stage" data-motion-hook="motion-demo-app">
          <span class="chapter-kicker">App scale</span>
          <strong class="num" style="font-size:var(--text-heading-md-size)">${appMinMs} to ${appMaxMs} ms</strong>
          <p class="swatch-note">Brief transitions that confirm saves and step changes without shifting real balances.</p>
        </div>
        <div class="motion-stage" data-motion-hook="motion-demo-marketing">
          <span class="chapter-kicker">Marketing calm scale</span>
          <strong class="num" style="font-size:var(--text-heading-md-size)">${mktMinMs} to ${mktMaxMs} ms</strong>
          <p class="swatch-note">Unhurried scroll scenes and assembling document cards over sample figures only.</p>
        </div>
      </div>
    </div>
  </div>`;

  const timingGroups: ReadonlyArray<{
    title: string;
    items: ReadonlyArray<{
      label: string;
      durationRaw: string;
      durationCss: string;
      easingCss: string;
    }>;
  }> = [
    {
      title: "App timing scale",
      items: [
        {
          label: "Hover and press",
          durationRaw: primitiveDurations.fast.value,
          durationCss: "var(--duration-fast)",
          easingCss: "var(--easing-standard)",
        },
        {
          label: "Tabs and disclosures",
          durationRaw: primitiveDurations.base.value,
          durationCss: "var(--duration-base)",
          easingCss: "var(--easing-standard)",
        },
        {
          label: "Sheets and dialogs",
          durationRaw: primitiveDurations.slow.value,
          durationCss: "var(--duration-slow)",
          easingCss: "var(--easing-enter)",
        },
        {
          label: "Chart line draw",
          durationRaw: primitiveDurations.draw.value,
          durationCss: "var(--duration-draw)",
          easingCss: "var(--easing-standard)",
        },
        {
          label: "Scene settle",
          durationRaw: primitiveDurations.scene.value,
          durationCss: "var(--duration-scene)",
          easingCss: "var(--easing-settle)",
        },
      ],
    },
    {
      title: "Marketing calm scale",
      items: [
        {
          label: "Stagger gap",
          durationRaw: marketingDurations.stagger.value,
          durationCss: "var(--duration-marketing-stagger)",
          easingCss: "var(--easing-marketing-calm)",
        },
        {
          label: "Hover light and glide",
          durationRaw: marketingDurations.hover.value,
          durationCss: "var(--duration-marketing-hover)",
          easingCss: "var(--easing-marketing-calm)",
        },
        {
          label: "Disclosure open",
          durationRaw: marketingDurations.disclosure.value,
          durationCss: "var(--duration-marketing-disclosure)",
          easingCss: "var(--easing-marketing-calm-in-out)",
        },
        {
          label: "Card entrance",
          durationRaw: marketingDurations.entry.value,
          durationCss: "var(--duration-marketing-entry)",
          easingCss: "var(--easing-marketing-calm)",
        },
        {
          label: "Sample count-up",
          durationRaw: marketingDurations.count.value,
          durationCss: "var(--duration-marketing-count)",
          easingCss: "var(--easing-marketing-calm)",
        },
        {
          label: "Self-drawing chart",
          durationRaw: marketingDurations.chart.value,
          durationCss: "var(--duration-marketing-chart)",
          easingCss: "var(--easing-marketing-calm)",
        },
        {
          label: "Timed hero sequence",
          durationRaw: marketingDurations.hero.value,
          durationCss: "var(--duration-marketing-hero)",
          easingCss: "var(--easing-marketing-calm)",
        },
      ],
    },
  ];

  const timingColumnsHtml = timingGroups
    .map((group) => {
      const rows = group.items
        .map((item) => {
          const ms = parseMs(item.durationRaw);
          const pct = Math.max(4, Math.min(100, Math.round((ms / maxBarMs) * 100)));
          const idCls = toCssIdent(item.label);
          return `<div class="motion-timing-row" data-timing-row="${idCls}">
            <div class="motion-timing-head">
              <span>${item.label}</span>
              <span class="num swatch-note">${numFmt.format(ms)} ms</span>
            </div>
            <div class="motion-timing-track" aria-hidden="true">
              <div class="motion-timing-fill" style="width:${pct}%;--bar-dur:${item.durationCss};--bar-ease:${item.easingCss}"></div>
            </div>
          </div>`;
        })
        .join("");

      return `<div class="motion-timing-group">
        <strong class="card-title">${group.title}</strong>
        <div class="motion-timing-list">${rows}</div>
      </div>`;
    })
    .join("");

  const entranceCards = [
    { title: "Accounts", note: "Balances typed by you", val: h.savings },
    { title: "Budget", note: "Comes in and goes out", val: h.leftOver },
    { title: "Pension", note: "Workplace and personal", val: h.pension },
  ]
    .map(
      (item, idx) => `<div class="motion-entrance-item" style="--stagger-index:${idx}">
        <div class="ui-card-head">
          <strong>${item.title}</strong>
          ${renderUiExampleTagSpecimen("paper")}
        </div>
        <strong class="ui-card-figure num">${item.val}</strong>
        <span class="swatch-note">${item.note}</span>
      </div>`,
    )
    .join("");

  return `<section class="chapter" id="motion" data-motion-chapter="">
    ${renderChapterOpener({
      num: "08",
      title: "Motion",
      lead: "Quiet, brief feedback inside the apps and calm scroll scenes on the marketing site, both pausing cleanly under reduced motion.",
      visualHtml: openerVisual,
      surface: "midnight",
      hook: "chapter-08",
    })}

    <div class="spread">
      <div class="spread-inner">
        <div class="editorial-copy">
          <h3 class="sub-title">Live motion specimens</h3>
          <p class="prose">
            Each specimen below runs at its real timing from the design system. Select Play again to replay any piece, or switch on Reduce motion at the top to see the still state.
          </p>
        </div>

        <div class="grid-2">
          <figure class="motion-demo-card" data-motion-demo="entrance" data-motion-playable="entrance">
            <div class="motion-demo-top">
              <strong class="card-title">Entrance cascade</strong>
              <button type="button" class="motion-replay-btn" data-motion-replay="entrance">Play again</button>
            </div>
            <div class="motion-entrance-grid">
              ${entranceCards}
            </div>
            <figcaption class="diagram-caption">
              Cards arriving once in order by distance and opacity when a marketing section scrolls into view.
            </figcaption>
          </figure>

          <figure class="motion-demo-card" data-motion-demo="count-up" data-motion-playable="count-up">
            <div class="motion-demo-top">
              <strong class="card-title">Sample count-up</strong>
              <button type="button" class="motion-replay-btn" data-motion-replay="count-up">Play again</button>
            </div>
            <div class="motion-count-stage">
              <div class="motion-count-card">
                <div class="ui-card-head">
                  <span class="swatch-note">Cash and savings</span>
                  ${renderUiExampleTagSpecimen("paper")}
                </div>
                <p class="hero-figure num" style="color:var(--color-text-primary)">
                  <span class="sr-only">${h.savings}</span>
                  <span aria-hidden="true" data-count-up="${h.savingsNumeric}" data-count-duration="${countMs}">${h.savings}</span>
                </p>
                <span class="swatch-note num">${h.savingsRate}, sample household</span>
              </div>
            </div>
            <figcaption class="diagram-caption">
              A fixed sample figure tagged Example counting once to its value on the website; personal balances in the apps never count up.
            </figcaption>
          </figure>
        </div>

        <figure class="motion-demo-card" data-motion-demo="timing-scale" data-motion-playable="timing-scale">
          <div class="motion-demo-top">
            <div>
              <strong class="card-title">App pace versus calm marketing pace</strong>
              <p class="swatch-note">Bars travel to scale for their exact duration and easing.</p>
            </div>
            <button type="button" class="motion-replay-btn" data-motion-replay="timing-scale">Play again</button>
          </div>
          <div class="grid-2">
            ${timingColumnsHtml}
          </div>
          <figcaption class="diagram-caption">
            Each bar moves for its real duration and easing so you can compare the brief app pace with the unhurried website pace.
          </figcaption>
        </figure>
      </div>
    </div>

    <div class="spread spread-subtle">
      <div class="spread-inner">
        ${renderScreenPair({
          baseName: "marketing-feature-budget",
          title: "Marketing scenes versus quiet app pages",
          copy: "The web and mobile apps keep their own brief, quiet transitions; 3D scenes and heavy marketing motion never reach the apps. Clear view is the quietest page of all, with main figures and lists in plain type and no bubbles, cards or charts. It prints in dark ink on white in either theme.",
          desktopAlt:
            "Budget and breathing room marketing page at 1280px showing glass orbs and sample monthly card",
          phoneAlt: "Budget and breathing room marketing page at 375px phone width",
          caption:
            "Budget area page on the marketing site. Breathing room means how many months savings would cover essential spending.",
          layout: "phone-beside",
        })}
      </div>
    </div>

    <div class="spread">
      <div class="spread-inner">
        <div class="editorial-copy">
          <h3 class="sub-title">Motion tiers inside the apps</h3>
          <p class="prose">
            Loading indicators wait ${pendingDelayMs} milliseconds before appearing so quick responses never flicker. Once a person's figures are on screen, nothing moves them unexpectedly. Beside the three tiers sits one ambient item: the slow drift of the orbs in page headers.
          </p>
        </div>
        <div class="tier-strip-grid">
          <article class="tier-card">
            <span class="chapter-kicker">Tier A</span>
            <h4 class="card-title">Always fine</h4>
            <p class="prose">Changes no layout, timing or reading order.</p>
            <ul class="plain-list">
              <li>Glass card surfaces on cards holding no figure</li>
              <li>Still textures: the grain, the stamps and lit edges</li>
              <li>Still document pictures</li>
              <li>The round add button on phones fading away while the page scrolls down, and back when it stops or turns</li>
              <li>Menus, tips and messages that fade away in ${appMinMs} milliseconds, sheets and the menu drawer that slide back to the edge they came from, and sections that open and close to their full height so the page moves with them</li>
              <li>A small lift on buttons under a mouse, never after a tap</li>
              <li>Crisp focus rings and quiet hover lights (Home's section cards and check-in row add a fine-pointer light with no tilt, off under reduced motion while keyboard focus keeps a still light centred at the top with no transition)</li>
            </ul>
          </article>

          <article class="tier-card tier-card-muted">
            <span class="chapter-kicker">Tier B</span>
            <h4 class="card-title">Named moments only</h4>
            <p class="prose">Plays once per visit after content is already readable, or once in answer to something the person did.</p>
            <ul class="plain-list">
              <li>Charts drawing themselves once per visit, the first time each is on screen: lines from the left, bars from the foot, and never while a slider moves</li>
              <li>Empty-state and check-in document pictures settling once per visit</li>
              <li>Onboarding step entrances (280ms on caption, picture and step form), stopped under reduced motion</li>
              <li>The next page fading in on the web while the bars around it stay ready to tap, and a figure growing from its Home card into the same figure at the head of its page</li>
              <li>The marker behind the current page, tab or choice, and the line under the current page in an area, gliding to the next one, always at the same speed</li>
              <li>An estimate fading to its new result, never counting to it, and following a dragged slider at once</li>
              <li>A list opening a space for a new account and folding a deleted one away</li>
              <li>Set-up rings and goal bars filling to a new share when it changes, never on first view</li>
              <li>The check-in as a sequence: each account slides on to the next, the line under its place in the list fills, and the last step ends with its picture settling</li>
              <li>In the phone app, things that follow a finger: an account row swiped to show its two actions, and a sheet pulled down to close, which holds on to a form with something typed in it</li>
              <li>In the phone app, a page's title and orbs scrolling away with the page, and its name fading into the bar in their place, so the figures get the room</li>
            </ul>
            <div>${renderUiStatusBadgesSpecimen()}</div>
          </article>

          <article class="tier-card tier-card-muted">
            <span class="chapter-kicker">Ambient</span>
            <h4 class="card-title">One item only</h4>
            <p class="prose">Decorative, slow and away from data and controls, with a Pause motion button.</p>
            <ul class="plain-list">
              <li>The orbs in page headers drifting over ${driftSeconds} seconds</li>
            </ul>
          </article>

          <article class="tier-card tier-card-stop">
            <span class="chapter-kicker">Tier C</span>
            <h4 class="card-title">Never in the app</h4>
            <p class="prose">Delays reading or animates what holds real money.</p>
            <ul class="plain-list">
              <li>Scroll-pinned scenes, 3D graphics or parallax</li>
              <li>Floating bubble fields behind numbers</li>
              <li>Count-up or rolling numbers on real balances</li>
            </ul>
          </article>
        </div>
      </div>
    </div>

    <div class="spread spread-subtle">
      <div class="spread-inner">
        <div class="grid-3">
          <article class="card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <h3 class="card-title">Where figures may move</h3>
              ${renderUiExampleTagSpecimen("paper")}
            </div>
            <p class="prose">
              Real balances never count up, roll or glide inside the apps. On the marketing site only, a fixed sample figure tagged "Example" may count up once on first view, and the interactive pay rise calculator glides smoothly between inputs. The other sample figures a visitor can change with a slider swap at once.
            </p>
          </article>

          <article class="card">
            <h3 class="card-title">The orbs' drift and "Pause motion"</h3>
            <p class="prose">
              The web app has one motion that runs on its own: the orbs in a page header drift a few pixels towards the middle of their group and back, growing by 2.5 to 5%, over ${driftSeconds} seconds with a soft ease in and out. Each orb is on its own phase, and only their position and size change, so nothing on the page moves with them. Wherever orbs move, the top bar's first action is a "Pause motion" button. Pressing it returns the orbs to rest, shows its state to screen readers and is remembered on the device, as the theme is, under the same choice as the website's "Reduce motion". Below 768 pixels, and between 1024 and 1279 pixels so the navigation still fits, it shows as a 44 pixel icon button that keeps the same name.
            </p>
            <p class="prose">
              The orbs also stand still while they are off screen or the tab is hidden. When the device asks for reduced motion they rest from the start and the button is not shown, since there is nothing to pause.
            </p>
          </article>

          <article class="card">
            <h3 class="card-title">Reduced motion and the "Reduce motion" switch</h3>
            <p class="prose">
              When reduced motion is active, transitions become instant or short fades, ambient scenes stop and the app's orbs rest. The marketing site renders its finished still state in HTML first and never loads heavy animation scripts under reduced motion. Every marketing page also has a "Reduce motion" switch in its header: it gives the same still site, stops any scene that would move for more than 5 seconds, the phone that steps through the app's screens included, and is remembered across pages and visits.
            </p>
          </article>
        </div>
      </div>
    </div>

    ${renderProvenanceComment("STYLE-GUIDE 11, 11.1, 11.2; UX-GUIDELINES M5, 12, 12.1, 12.2, AT8; W1 deviations 6, 7 and 8a; packages/tokens/src/motion.ts; OrbGroup.styles.ts; useAmbientMotion")}
  </section>`;
}
