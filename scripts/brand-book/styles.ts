import type { ColorKey, ShadowKey } from "../../packages/tokens/src/native.generated";
import { colorVar, shadowVar, toCssIdent } from "./tokens";
import type { BrandTokens } from "./tokens";
import { getUiSpecimensCss } from "./uiSpecimens";

function renderThemeVars(
  mode: "light" | "dark",
  colors: Readonly<Record<ColorKey, string>>,
  shadows: Readonly<Record<ShadowKey, string>>,
  logoOpacity: { backing: number; core: number; mid: number; sheen: number; glint: number },
): string {
  const lines: Array<string> = [];
  for (const [key, value] of Object.entries(colors)) {
    lines.push(`  --color-${toCssIdent(key)}: ${value};`);
  }
  for (const [key, value] of Object.entries(shadows)) {
    lines.push(`  --shadow-${toCssIdent(key)}: ${value};`);
  }
  lines.push(`  --logo-op-backing: ${logoOpacity.backing};`);
  lines.push(`  --logo-op-core: ${logoOpacity.core};`);
  lines.push(`  --logo-op-mid: ${logoOpacity.mid};`);
  lines.push(`  --logo-op-sheen: ${logoOpacity.sheen};`);
  lines.push(`  --logo-op-glint: ${logoOpacity.glint};`);
  lines.push(`  --logo-floor-light-display: ${mode === "light" ? "inline" : "none"};`);
  lines.push(`  --logo-floor-dark-display: ${mode === "dark" ? "inline" : "none"};`);
  lines.push(`  --show-on-light: ${mode === "light" ? "block" : "none"};`);
  lines.push(`  --show-on-dark: ${mode === "dark" ? "block" : "none"};`);
  lines.push(
    `  --scene-ground: ${mode === "light" ? colors["surface.sunken"] : colors["surface.subtle"]};`,
  );
  lines.push(`  --scene-apricot-op: ${mode === "light" ? "0.5" : "0.3"};`);
  lines.push(`  --grain-standard: var(--grain-standard-${mode});`);
  lines.push(`  --grain-figure: var(--grain-figure-${mode});`);
  for (const tone of ["sky", "teal", "violet", "rose"]) {
    lines.push(`  --app-orb-${tone}: var(--app-orb-${tone}-${mode});`);
  }
  lines.push(`  --stamp-ring: ${mode === "light" ? "40%" : "50%"};`);
  lines.push(`  --doc-shadow-op: ${mode === "light" ? "0.14" : "0.6"};`);
  lines.push(
    `  --orb-light: ${mode === "light" ? colors["surface.card"] : colors["text.onContrast"]};`,
  );
  return lines.join("\n");
}

function renderStaticVars(tokens: BrandTokens): string {
  const lines: Array<string> = [];
  const { native, authored } = tokens;

  for (const [key, value] of Object.entries(native.spacing)) {
    lines.push(`  --space-${toCssIdent(key)}: ${value}px;`);
  }
  for (const [key, value] of Object.entries(native.radii)) {
    lines.push(`  --radius-${toCssIdent(key)}: ${value}px;`);
  }
  for (const [key, value] of Object.entries(native.sizes)) {
    lines.push(`  --size-${toCssIdent(key)}: ${value}px;`);
  }
  for (const [key, value] of Object.entries(authored.primitiveFontSizes)) {
    lines.push(`  --font-size-${toCssIdent(key)}: ${value.value};`);
  }
  for (const [key, value] of Object.entries(authored.primitiveDurations)) {
    lines.push(`  --duration-${toCssIdent(key)}: ${value.value};`);
  }
  for (const [key, value] of Object.entries(authored.primitiveEasings)) {
    lines.push(`  --easing-${toCssIdent(key)}: ${value.value};`);
  }
  for (const [key, value] of Object.entries(authored.marketingDurations)) {
    lines.push(`  --duration-marketing-${toCssIdent(key)}: ${value.value};`);
  }
  for (const [key, value] of Object.entries(authored.marketingEasings)) {
    lines.push(`  --easing-marketing-${toCssIdent(key)}: ${value.value};`);
  }
  for (const [key, value] of Object.entries(native.zIndex)) {
    lines.push(`  --z-${toCssIdent(key)}: ${value};`);
  }
  const { grain, orbs } = tokens.appLookAssets;
  for (const theme of ["light", "dark"] as const) {
    lines.push(
      `  --grain-standard-${theme}: url(data:image/webp;base64,${grain.standard[theme]});`,
    );
    lines.push(`  --grain-figure-${theme}: url(data:image/webp;base64,${grain.figure[theme]});`);
    for (const [tone, pair] of Object.entries(orbs)) {
      lines.push(`  --app-orb-${tone}-${theme}: url(data:image/webp;base64,${pair[theme]});`);
    }
  }

  lines.push(`  --font-heading: ${authored.fontFamilies.heading};`);
  lines.push(`  --font-body: ${authored.fontFamilies.body};`);
  lines.push(`  --font-mono: ${authored.fontFamilies.mono};`);
  lines.push(`  --weight-regular: ${authored.fontWeights.regular.value};`);
  lines.push(`  --weight-medium: ${authored.fontWeights.medium.value};`);
  lines.push(`  --weight-semibold: ${authored.fontWeights.semibold.value};`);
  lines.push(`  --weight-bold: ${authored.fontWeights.bold.value};`);

  lines.push(`  --text-display-size: ${authored.webTextStyles.display.value.fontSize};`);
  lines.push(`  --text-display-lh: ${authored.webTextStyles.display.value.lineHeight};`);
  lines.push(`  --text-display-ls: ${authored.webTextStyles.display.value.letterSpacing};`);
  lines.push(`  --text-display-ws: ${authored.webTextStyles.display.value.wordSpacing};`);

  lines.push(`  --text-heading-xl-size: ${authored.webTextStyles.heading.xl.value.fontSize};`);
  lines.push(`  --text-heading-xl-lh: ${authored.webTextStyles.heading.xl.value.lineHeight};`);
  lines.push(`  --text-heading-xl-ls: ${authored.webTextStyles.heading.xl.value.letterSpacing};`);
  lines.push(`  --text-heading-xl-ws: ${authored.webTextStyles.heading.xl.value.wordSpacing};`);

  lines.push(`  --text-heading-lg-size: ${authored.webTextStyles.heading.lg.value.fontSize};`);
  lines.push(`  --text-heading-lg-lh: ${authored.webTextStyles.heading.lg.value.lineHeight};`);
  lines.push(`  --text-heading-lg-ls: ${authored.webTextStyles.heading.lg.value.letterSpacing};`);

  lines.push(`  --text-heading-md-size: ${authored.webTextStyles.heading.md.value.fontSize};`);
  lines.push(`  --text-heading-md-lh: ${authored.webTextStyles.heading.md.value.lineHeight};`);
  lines.push(`  --text-heading-md-ls: ${authored.webTextStyles.heading.md.value.letterSpacing};`);

  lines.push(`  --text-heading-sm-size: ${authored.webTextStyles.heading.sm.value.fontSize};`);
  lines.push(`  --text-heading-sm-lh: ${authored.webTextStyles.heading.sm.value.lineHeight};`);

  lines.push(`  --text-body-lg-size: ${authored.webTextStyles.body.lg.value.fontSize};`);
  lines.push(`  --text-body-lg-lh: ${authored.webTextStyles.body.lg.value.lineHeight};`);
  lines.push(`  --text-body-md-size: ${authored.webTextStyles.body.md.value.fontSize};`);
  lines.push(`  --text-body-md-lh: ${authored.webTextStyles.body.md.value.lineHeight};`);
  lines.push(`  --text-body-sm-size: ${authored.webTextStyles.body.sm.value.fontSize};`);
  lines.push(`  --text-body-sm-lh: ${authored.webTextStyles.body.sm.value.lineHeight};`);
  lines.push(`  --text-label-md-size: ${authored.webTextStyles.label.md.value.fontSize};`);
  lines.push(`  --text-label-md-lh: ${authored.webTextStyles.label.md.value.lineHeight};`);
  lines.push(`  --text-label-sm-size: ${authored.webTextStyles.label.sm.value.fontSize};`);
  lines.push(`  --text-label-sm-lh: ${authored.webTextStyles.label.sm.value.lineHeight};`);
  lines.push(`  --text-numeric-hero-size: ${authored.webTextStyles.numeric.hero.value.fontSize};`);

  return lines.join("\n");
}

export function renderStyles(tokens: BrandTokens): string {
  const { native, logo, fontsBase64 } = tokens;
  const lightThemeCss = renderThemeVars(
    "light",
    native.light.colors,
    native.light.shadows,
    logo.opacity.light,
  );
  const darkThemeCss = renderThemeVars(
    "dark",
    native.dark.colors,
    native.dark.shadows,
    logo.opacity.dark,
  );
  const staticVarsCss = renderStaticVars(tokens);
  const bpMd = `${native.breakpoints.md}px`;
  const bpLg = `${native.breakpoints.lg}px`;
  const uiSpecimensCss = getUiSpecimensCss();

  return `
@font-face {
  font-family: 'Plus Jakarta Sans Variable';
  font-style: normal;
  font-display: swap;
  font-weight: 200 800;
  src: url(data:font/woff2;base64,${fontsBase64.headingLatinWoff2}) format('woff2-variations');
  unicode-range: U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;
}

@font-face {
  font-family: 'Inter Variable';
  font-style: normal;
  font-display: swap;
  font-weight: 100 900;
  src: url(data:font/woff2;base64,${fontsBase64.bodyLatinWoff2}) format('woff2-variations');
  unicode-range: U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;
}

:root {
  color-scheme: light;
${staticVarsCss}
${lightThemeCss}
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    color-scheme: dark;
${darkThemeCss}
  }
}

:root[data-theme="dark"] {
  color-scheme: dark;
${darkThemeCss}
}

:root[data-theme="light"] {
  color-scheme: light;
${lightThemeCss}
}

.logo-floor-light { display: var(--logo-floor-light-display); }
.logo-floor-dark { display: var(--logo-floor-dark-display); }
:root .themed-img-light { display: var(--show-on-light); }
:root .themed-img-dark { display: var(--show-on-dark); }

.theme-light {
  color-scheme: light;
${lightThemeCss}
}

.theme-dark {
  color-scheme: dark;
${darkThemeCss}
}

*, *::before, *::after {
  box-sizing: border-box;
}

html {
  scroll-behavior: smooth;
}

@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  *, *::before, *::after {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}

:root[data-motion="reduce"] {
  scroll-behavior: auto;
}

:root[data-motion="reduce"] *,
:root[data-motion="reduce"] *::before,
:root[data-motion="reduce"] *::after {
  transition-duration: 0.01ms !important;
  animation-duration: 0.01ms !important;
}

html, body {
  margin: 0;
  padding: 0;
  overflow-x: clip;
  background-color: ${colorVar("surface.canvas")};
  color: ${colorVar("text.primary")};
  font-family: var(--font-body);
  font-size: var(--text-body-md-size);
  line-height: var(--text-body-md-lh);
  font-weight: var(--weight-regular);
  -webkit-font-smoothing: antialiased;
}

a {
  color: ${colorVar("primary")};
  text-decoration: underline;
  text-underline-offset: 3px;
}

a:hover {
  color: ${colorVar("primary.emphasis")};
}

:focus-visible {
  outline: 2px solid ${colorVar("border.focusRing")};
  outline-offset: 2px;
}

code {
  font-family: var(--font-mono);
  font-size: var(--text-label-sm-size);
  background-color: ${colorVar("surface.subtle")};
  color: ${colorVar("text.primary")};
  padding: 1px var(--space-1);
  border-radius: var(--radius-xs);
  border: 1px solid ${colorVar("border.subtle")};
  overflow-wrap: anywhere;
}

.num, td.num, th.num, .swatch-val {
  font-variant-numeric: tabular-nums;
}

.skip-link {
  position: absolute;
  left: -9999px;
  top: var(--space-2);
  background: ${colorVar("primary.solid")};
  color: ${colorVar("primary.foreground")};
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-control);
  font-weight: var(--weight-semibold);
  text-decoration: none;
  z-index: var(--z-skip-link);
}

.skip-link:focus {
  left: var(--space-4);
}

.book-bar {
  position: sticky;
  top: 0;
  z-index: var(--z-header);
  background-color: color-mix(in oklab, ${colorVar("surface.canvas")} 90%, transparent);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border-bottom: 1px solid ${colorVar("border")};
}

.book-bar-inner {
  max-width: 1320px;
  margin: 0 auto;
  padding: 10px var(--space-page-gutter-sm);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

@media (min-width: ${bpMd}) {
  .book-bar-inner {
    padding: 12px var(--space-page-gutter-md);
  }
}

@media (min-width: ${bpLg}) {
  .book-bar-inner {
    padding: 12px var(--space-page-gutter-lg);
  }
}

.book-bar-left {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  position: relative;
}

.book-brand {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  text-decoration: none;
  color: ${colorVar("text.primary")};
  font-family: var(--font-heading);
  font-size: var(--text-heading-sm-size);
  font-weight: var(--weight-bold);
  letter-spacing: -0.02em;
  min-height: 36px;
}

.book-brand:hover {
  color: ${colorVar("primary")};
}

.toc-drawer {
  position: relative;
}

.toc-trigger {
  list-style: none;
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 36px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-full);
  border: 1px solid ${colorVar("border.strong")};
  background-color: ${colorVar("surface.card")};
  color: ${colorVar("text.primary")};
  font-size: var(--text-body-sm-size);
  font-weight: var(--weight-medium);
  cursor: pointer;
  user-select: none;
}

.toc-trigger::-webkit-details-marker {
  display: none;
}

.toc-trigger:hover {
  background-color: ${colorVar("surface.subtle")};
}

.toc-panel {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  width: min(320px, calc(100vw - 32px));
  max-height: 75vh;
  overflow-y: auto;
  background-color: ${colorVar("surface.overlay")};
  border: 1px solid ${colorVar("border.strong")};
  border-radius: var(--radius-card);
  box-shadow: ${shadowVar("overlay")};
  padding: var(--space-3);
  z-index: var(--z-dropdown);
}

.toc-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 2px;
}

.toc-list a {
  display: flex;
  align-items: baseline;
  gap: var(--space-2);
  padding: var(--space-2);
  border-radius: var(--radius-sm);
  text-decoration: none;
  font-size: var(--text-body-sm-size);
  line-height: var(--text-body-sm-lh);
  font-weight: var(--weight-medium);
  color: ${colorVar("text.secondary")};
}

.toc-list a:hover {
  background-color: ${colorVar("surface.subtle")};
  color: ${colorVar("primary.emphasis")};
}

.toc-num {
  font-variant-numeric: tabular-nums;
  color: ${colorVar("text.muted")};
  font-size: var(--text-label-sm-size);
  min-width: var(--space-6);
}

.page-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.theme-switch {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin: 0;
  padding: 3px;
  border-radius: var(--radius-full);
  border: 1px solid ${colorVar("border.strong")};
  background-color: ${colorVar("surface.card")};
}

.theme-btn,
.motion-toggle {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-height: 34px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-full);
  border: 1px solid transparent;
  background-color: transparent;
  color: ${colorVar("text.secondary")};
  font-family: var(--font-body);
  font-size: var(--text-label-sm-size);
  font-weight: var(--weight-medium);
  cursor: pointer;
}

.motion-toggle {
  border-color: ${colorVar("border.strong")};
  background-color: ${colorVar("surface.card")};
  color: ${colorVar("text.primary")};
}

.theme-btn:hover,
.motion-toggle:hover {
  background-color: ${colorVar("surface.subtle")};
  color: ${colorVar("text.primary")};
}

.theme-btn[aria-pressed="true"],
.motion-toggle[aria-pressed="true"] {
  background-color: ${colorVar("primary.solid")};
  border-color: ${colorVar("primary.solid")};
  color: ${colorVar("primary.foreground")};
}

.theme-btn svg,
.motion-toggle svg {
  flex-shrink: 0;
}

.book-main {
  display: grid;
  min-width: 0;
}

.spread-inner {
  width: 100%;
  max-width: 1320px;
  margin: 0 auto;
  padding: 0 var(--space-page-gutter-sm);
  display: grid;
  gap: clamp(24px, 3.5vw, 44px);
  min-width: 0;
}

@media (min-width: ${bpMd}) {
  .spread-inner {
    padding: 0 var(--space-page-gutter-md);
  }
}

@media (min-width: ${bpLg}) {
  .spread-inner {
    padding: 0 var(--space-page-gutter-lg);
  }
}

.cover-spread {
  scroll-margin-top: var(--book-bar-offset, 128px);
  position: relative;
  overflow: hidden;
  min-height: min(86vh, 840px);
  display: grid;
  align-items: center;
  padding: clamp(48px, 8vw, 96px) 0 clamp(40px, 6vw, 72px);
  background-color: ${colorVar("surface.canvas")};
  background-image:
    radial-gradient(60% 55% at 15% 15%, color-mix(in oklab, ${colorVar("orb.skyTeal.core")} 10%, transparent), transparent 70%),
    radial-gradient(50% 50% at 88% 80%, color-mix(in oklab, ${colorVar("orb.violetRose.core")} 9%, transparent), transparent 70%);
}

.cover-mark-stage {
  position: relative;
  width: 100%;
  max-width: 680px;
  min-height: clamp(220px, 32vw, 310px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.cover-orbs {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

.glass-orb {
  position: relative;
  display: inline-block;
  flex: none;
  width: var(--orb-size, 4.5rem);
  aspect-ratio: 1;
  border-radius: 9999px;
  pointer-events: none;
  background:
    radial-gradient(circle at 31% 24%, color-mix(in oklab, var(--orb-light) 92%, transparent) 0 4%, color-mix(in oklab, var(--orb-light) 30%, transparent) 9%, transparent 20%),
    radial-gradient(circle at 66% 78%, color-mix(in oklab, currentColor 46%, transparent) 0, transparent 42%),
    radial-gradient(circle at 50% 50%, color-mix(in oklab, currentColor 6%, transparent) 0 46%, color-mix(in oklab, currentColor 26%, transparent) 78%, color-mix(in oklab, currentColor 58%, transparent) 100%);
  box-shadow:
    inset 0 0 0 1px color-mix(in oklab, currentColor 55%, transparent),
    inset 0 calc(var(--orb-size, 4.5rem) * 0.08) calc(var(--orb-size, 4.5rem) * 0.1) color-mix(in oklab, var(--orb-light) 28%, transparent),
    inset 0 calc(var(--orb-size, 4.5rem) * -0.1) calc(var(--orb-size, 4.5rem) * 0.18) color-mix(in oklab, currentColor 34%, transparent),
    0 calc(var(--orb-size, 4.5rem) * 0.22) calc(var(--orb-size, 4.5rem) * 0.3) calc(var(--orb-size, 4.5rem) * -0.16) color-mix(in oklab, currentColor 55%, transparent);
}

.glass-orb::after {
  content: "";
  position: absolute;
  inset: 3%;
  border-radius: 9999px;
  border: 1.5px solid transparent;
  border-top-color: color-mix(in oklab, var(--orb-light) 55%, transparent);
  border-left-color: color-mix(in oklab, var(--orb-light) 25%, transparent);
  transform: rotate(-12deg);
}

.glass-orb-sky { color: ${colorVar("orb.skyTeal.core")}; }
.glass-orb-teal { color: ${colorVar("orb.skyTeal.shade")}; }
.glass-orb-violet { color: ${colorVar("orb.violetRose.core")}; }
.glass-orb-rose { color: ${colorVar("orb.violetRose.shade")}; }

.cover-orb {
  position: absolute;
  opacity: 0.78;
}

.cover-orb-1 {
  --orb-size: clamp(3.4rem, 8vw, 6.2rem);
  top: 14%;
  right: 4%;
}

.cover-orb-2 {
  --orb-size: clamp(2.5rem, 6vw, 4.5rem);
  top: 18%;
  left: 5%;
}

.cover-orb-3 {
  --orb-size: clamp(2.8rem, 6.5vw, 5rem);
  bottom: 16%;
  right: 8%;
}

.cover-orb-4 {
  --orb-size: clamp(2rem, 4.5vw, 3.4rem);
  bottom: 20%;
  left: 9%;
}

.cover-content {
  position: relative;
  z-index: 1;
  display: grid;
  gap: clamp(24px, 4vw, 44px);
  justify-items: center;
  text-align: center;
}

.cover-mark-wrap {
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
}

.cover-mark-wrap svg {
  width: clamp(160px, 24vw, 240px);
  height: auto;
}

.cover-kicker {
  margin: 0;
  font-size: var(--text-label-md-size);
  font-weight: var(--weight-semibold);
  color: ${colorVar("primary")};
}

.cover-title {
  font-family: var(--font-heading);
  font-size: clamp(2.85rem, 7vw, 5.5rem);
  line-height: 1.02;
  letter-spacing: -0.035em;
  word-spacing: var(--text-display-ws);
  font-weight: var(--weight-bold);
  margin: 0;
  color: ${colorVar("text.primary")};
}

.cover-lead {
  font-size: clamp(1.0625rem, 1.8vw, 1.375rem);
  line-height: 1.5;
  color: ${colorVar("text.secondary")};
  margin: 0;
  max-width: 46ch;
}

.cover-meta-line {
  font-size: var(--text-body-sm-size);
  color: ${colorVar("text.muted")};
  margin: 0;
  max-width: 56ch;
}

.cover-index {
  width: 100%;
  border-top: 1px solid ${colorVar("border")};
  padding-top: var(--space-6);
  text-align: left;
}

.cover-index-grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr));
  gap: var(--space-2) var(--space-5);
}

.cover-index-grid a {
  display: flex;
  align-items: baseline;
  gap: var(--space-2);
  padding: var(--space-1) 0;
  text-decoration: none;
  font-size: var(--text-body-sm-size);
  font-weight: var(--weight-medium);
  color: ${colorVar("text.secondary")};
}

.cover-index-grid a:hover {
  color: ${colorVar("primary.emphasis")};
}

.chapter {
  display: grid;
  min-width: 0;
  scroll-margin-top: var(--book-bar-offset, 128px);
}

@media (min-width: ${bpMd}) {
  .cover-spread,
  .chapter {
    scroll-margin-top: var(--book-bar-offset, 76px);
  }
}

.chapter-opener {
  padding: clamp(56px, 8vw, 112px) 0;
  border-top: 1px solid ${colorVar("border")};
  border-bottom: 1px solid ${colorVar("border")};
}

.chapter-opener-subtle {
  background-color: ${colorVar("surface.subtle")};
}

.chapter-opener-card {
  background-color: ${colorVar("surface.card")};
}

.chapter-opener-canvas {
  background-color: ${colorVar("surface.canvas")};
  background-image:
    radial-gradient(55% 65% at 88% 20%, color-mix(in oklab, ${colorVar("orb.skyTeal.core")} 9%, transparent), transparent 70%);
}

.chapter-opener-midnight {
  background-color: ${colorVar("surface.canvas")};
  color: ${colorVar("text.primary")};
  background-image:
    radial-gradient(55% 65% at 86% 18%, color-mix(in oklab, ${colorVar("orb.skyTeal.core")} 12%, transparent), transparent 70%),
    radial-gradient(45% 55% at 12% 85%, color-mix(in oklab, ${colorVar("orb.violetRose.core")} 10%, transparent), transparent 70%);
}

.chapter-opener-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: clamp(28px, 4.5vw, 60px);
  align-items: center;
}

@media (min-width: ${bpLg}) {
  .chapter-opener-grid {
    grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr);
  }
}

.chapter-opener-copy {
  display: grid;
  gap: var(--space-3);
  min-width: 0;
}

.chapter-num {
  font-family: var(--font-heading);
  font-size: clamp(3.5rem, 8vw, 6rem);
  font-weight: var(--weight-bold);
  line-height: 0.92;
  letter-spacing: -0.04em;
  color: ${colorVar("primary")};
}

.chapter-display-title {
  font-family: var(--font-heading);
  font-size: clamp(2.15rem, 4.6vw, 3.5rem);
  line-height: 1.06;
  letter-spacing: -0.03em;
  word-spacing: var(--text-display-ws);
  font-weight: var(--weight-bold);
  margin: 0;
  color: ${colorVar("text.primary")};
}

.chapter-lead {
  font-size: clamp(1.0625rem, 1.5vw, 1.25rem);
  line-height: 1.55;
  color: ${colorVar("text.secondary")};
  margin: 0;
  max-width: 46ch;
}

.chapter-opener-visual {
  min-width: 0;
}

.opener-hero-stack {
  display: grid;
  gap: var(--space-3);
  justify-items: center;
  text-align: center;
  min-width: 0;
}

.opener-statement {
  display: grid;
  gap: var(--space-3);
  justify-items: start;
  min-width: 0;
  border-left: 3px solid ${colorVar("primary")};
  padding-left: clamp(16px, 3vw, 28px);
}

.opener-statement-kicker {
  margin: 0;
  font-size: var(--text-label-sm-size);
  font-weight: var(--weight-semibold);
  color: ${colorVar("primary")};
}

.opener-statement-body {
  margin: 0;
  font-size: var(--text-body-md-size);
  line-height: var(--text-body-md-lh);
  color: ${colorVar("text.secondary")};
  max-width: 46ch;
}

.opener-open-visual {
  display: grid;
  gap: var(--space-3);
  min-width: 0;
}

.opener-phone-only {
  display: grid;
  gap: var(--space-3);
}

@media (min-width: ${bpMd}) {
  .opener-phone-only {
    display: none;
  }
}

.screen-desktop-only {
  display: none;
}

@media (min-width: ${bpMd}) {
  .screen-desktop-only {
    display: block;
  }
}

.spread {
  padding: clamp(36px, 5.5vw, 72px) 0;
}

.spread-subtle {
  background-color: ${colorVar("surface.subtle")};
  border-top: 1px solid ${colorVar("border.subtle")};
  border-bottom: 1px solid ${colorVar("border.subtle")};
}

.spread-card {
  background-color: ${colorVar("surface.card")};
  border-top: 1px solid ${colorVar("border.subtle")};
  border-bottom: 1px solid ${colorVar("border.subtle")};
}

.editorial-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: clamp(24px, 4vw, 52px);
  align-items: center;
}

@media (min-width: ${bpLg}) {
  .editorial-split {
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr);
  }
  .editorial-split-even {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
  .editorial-split-text-first {
    grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr);
  }
}

.editorial-copy {
  display: grid;
  gap: var(--space-3);
  align-content: start;
  min-width: 0;
}

.chapter-kicker {
  font-size: var(--text-label-sm-size);
  font-weight: var(--weight-medium);
  line-height: var(--text-label-sm-lh);
  color: ${colorVar("text.muted")};
  font-variant-numeric: tabular-nums;
}

.sub-title {
  font-family: var(--font-heading);
  font-size: var(--text-heading-lg-size);
  line-height: var(--text-heading-lg-lh);
  letter-spacing: var(--text-heading-lg-ls);
  word-spacing: var(--text-display-ws);
  font-weight: var(--weight-semibold);
  margin: 0;
  color: ${colorVar("text.primary")};
}

.card-title {
  font-family: var(--font-heading);
  font-size: var(--text-heading-md-size);
  line-height: var(--text-heading-md-lh);
  letter-spacing: var(--text-heading-md-ls);
  word-spacing: var(--text-display-ws);
  font-weight: var(--weight-semibold);
  margin: 0;
  color: ${colorVar("text.primary")};
}

.prose {
  margin: 0;
  max-width: 62ch;
  color: ${colorVar("text.secondary")};
}

.prose strong {
  color: ${colorVar("text.primary")};
}

.screen-spread {
  display: grid;
  gap: var(--space-5);
  min-width: 0;
}

.screen-spread-head {
  display: grid;
  gap: var(--space-2);
  max-width: 60ch;
}

.screen-pair {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-5);
  align-items: start;
}

@media (min-width: ${bpLg}) {
  .screen-pair {
    grid-template-columns: minmax(0, 1.65fr) minmax(0, 0.72fr);
  }
  .screen-pair-reverse {
    grid-template-columns: minmax(0, 0.72fr) minmax(0, 1.65fr);
  }
  .screen-pair-reverse .screen-frame-phone {
    order: -1;
  }
}

.screen-showcase-wide {
  display: grid;
  gap: var(--space-5);
}

.screen-phone-slot {
  display: grid;
  justify-items: center;
}

.screen-frame {
  margin: 0;
  display: grid;
  gap: var(--space-2);
  min-width: 0;
}

.screen-frame-desktop {
  display: none;
}

@media (min-width: ${bpMd}) {
  .screen-frame-desktop {
    display: grid;
  }
  .screen-showcase-wide .screen-frame-phone {
    display: none;
  }
}

.screen-frame-phone {
  max-width: 340px;
  width: 100%;
  justify-self: center;
}

@media (min-width: ${bpLg}) {
  .screen-pair .screen-frame-phone {
    max-width: none;
    justify-self: stretch;
  }
}

.screen-viewport {
  border-radius: var(--radius-card);
  border: 1px solid ${colorVar("border.strong")};
  box-shadow: ${shadowVar("raised")};
  overflow: hidden;
  background-color: ${colorVar("surface.card")};
  aspect-ratio: var(--screen-aspect, auto);
}

.screen-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: top;
}

.screen-caption,
.screen-pair-caption {
  margin: 0;
  font-size: var(--text-body-sm-size);
  line-height: var(--text-body-sm-lh);
  color: ${colorVar("text.muted")};
}

.card {
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-card);
  box-shadow: ${shadowVar("card")};
  padding: var(--space-5);
  display: grid;
  gap: var(--space-3);
  min-width: 0;
}

.card-subtle {
  margin: 0;
  background-color: ${colorVar("surface.subtle")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-card);
  padding: var(--space-4);
  display: grid;
  gap: var(--space-3);
  min-width: 0;
}

@media (min-width: ${bpMd}) {
  .card-subtle {
    padding: var(--space-5);
  }
}

.hero-panel {
  background-color: ${colorVar("surface.hero")};
  border: 1px solid ${colorVar("border.hero")};
  border-radius: var(--radius-tray);
  padding: var(--space-6);
  color: ${colorVar("text.onHero")};
  display: grid;
  gap: var(--space-2);
  min-width: 0;
}

.hero-figure {
  font-size: var(--text-numeric-hero-size);
  line-height: var(--text-display-lh);
  letter-spacing: var(--text-display-ls);
  font-weight: var(--weight-bold);
  font-variant-numeric: tabular-nums;
  color: ${colorVar("text.heroFigure")};
  margin: 0;
}

.quote-box {
  background-color: ${colorVar("surface.subtle")};
  border-left: 3px solid ${colorVar("primary")};
  border-radius: var(--radius-control);
  padding: var(--space-4) var(--space-5);
  margin: 0;
  display: grid;
  gap: var(--space-1);
  color: ${colorVar("text.primary")};
  min-width: 0;
}

.grid-2 {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-5);
}

@media (min-width: ${bpMd}) {
  .grid-2 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.grid-3 {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
}

@media (min-width: ${bpMd}) {
  .grid-3 {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.grid-4 {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
}

@media (min-width: ${bpMd}) {
  .grid-4 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (min-width: ${bpLg}) {
  .grid-4 {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.opener-canvas-pair,
.canvas-showcase-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
}

@media (min-width: ${bpMd}) {
  .canvas-showcase-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.canvas-panel {
  background-color: ${colorVar("surface.canvas")};
  color: ${colorVar("text.primary")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-tray);
  box-shadow: ${shadowVar("card")};
  padding: clamp(20px, 3vw, 32px);
  display: grid;
  gap: var(--space-4);
  min-width: 0;
}

.canvas-panel-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
}

.canvas-panel-surface {
  display: grid;
  gap: var(--space-3);
}

.canvas-panel-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr));
  gap: var(--space-3);
}

.canvas-panel-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

.orb-field-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr));
  gap: var(--space-4);
}

.orb-field-panel {
  border-radius: var(--radius-tray);
  border: 1px solid ${colorVar("border")};
  box-shadow: ${shadowVar("card")};
  overflow: hidden;
  background-color: ${colorVar("surface.card")};
  display: grid;
  grid-template-rows: 152px 1fr;
  min-width: 0;
}

.orb-field-swatch {
  display: grid;
  place-items: center;
  border-bottom: 1px solid ${colorVar("border.subtle")};
}

.orb-field-meta {
  padding: var(--space-4);
  display: grid;
  gap: var(--space-2);
  align-content: start;
}

.swatch-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-3);
}

@media (min-width: ${bpMd}) {
  .swatch-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.swatch-card {
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-lg);
  padding: var(--space-3);
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr);
  gap: var(--space-3);
  align-items: start;
  min-width: 0;
}

.swatch-chip {
  width: 44px;
  height: 44px;
  border-radius: var(--radius-control);
  border: 1px solid ${colorVar("border.strong")};
  flex-shrink: 0;
}

.swatch-meta {
  display: grid;
  gap: var(--space-1);
  min-width: 0;
}

.swatch-values {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  font-size: var(--text-label-sm-size);
  line-height: var(--text-label-sm-lh);
  color: ${colorVar("text.secondary")};
}

.swatch-note {
  font-size: var(--text-body-sm-size);
  line-height: var(--text-body-sm-lh);
  color: ${colorVar("text.muted")};
  margin: 0;
}

.theme-frame {
  background-color: ${colorVar("surface.canvas")};
  color: ${colorVar("text.primary")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-tray);
  padding: clamp(20px, 3vw, 32px);
  display: grid;
  gap: var(--space-4);
  min-width: 0;
}

.logo-stage {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
}

.logo-box {
  display: grid;
  place-items: center;
  padding: var(--space-4);
  border-radius: var(--radius-lg);
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border")};
}

.diagram-figure {
  margin: 0;
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-card);
  box-shadow: ${shadowVar("card")};
  padding: var(--space-4);
  display: grid;
  gap: var(--space-3);
  min-width: 0;
}

.diagram-figure svg,
.doc-svg-wrap svg {
  width: 100%;
  height: auto;
  display: block;
}

.diagram-figure .diagram-svg-wide {
  display: none;
}

.diagram-figure .diagram-svg-narrow {
  display: block;
}

.palette-evol-mobile {
  display: grid;
  gap: var(--space-3);
}

@media (min-width: ${bpMd}) {
  .diagram-figure .diagram-svg-wide {
    display: block;
  }
  .diagram-figure .diagram-svg-narrow {
    display: none;
  }
  .palette-evol-mobile {
    display: none;
  }
}

.palette-evol-card {
  background-color: ${colorVar("surface.subtle")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-lg);
  padding: var(--space-3);
  display: grid;
  gap: var(--space-2);
}

.palette-evol-role {
  font-size: var(--text-body-sm-size);
  color: ${colorVar("text.primary")};
}

.palette-evol-pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
}

.palette-evol-col {
  display: grid;
  gap: 6px;
}

.palette-evol-era {
  font-size: var(--text-label-sm-size);
  font-weight: var(--weight-semibold);
  color: ${colorVar("text.muted")};
}

.palette-evol-era-now {
  color: ${colorVar("primary")};
}

.palette-evol-swatches {
  display: grid;
  gap: 4px;
}

.palette-evol-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--text-label-sm-size);
  color: ${colorVar("text.primary")};
}

.palette-evol-chip {
  width: 16px;
  height: 16px;
  border-radius: 4px;
  border: 1px solid ${colorVar("border.strong")};
  flex-shrink: 0;
}

.diagram-caption {
  font-size: var(--text-body-sm-size);
  line-height: var(--text-body-sm-lh);
  color: ${colorVar("text.muted")};
  margin: 0;
}

.ui-specimen-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

.ui-card-trio {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
}

@media (min-width: ${bpLg}) {
  .ui-card-trio {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.ui-card-inner {
  display: grid;
  gap: var(--space-3);
}

.ui-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.ui-card-figure {
  margin: 0;
  font-size: var(--text-heading-lg-size);
  line-height: 1.2;
  font-weight: var(--weight-bold);
  color: ${colorVar("text.primary")};
}

.domain-tile-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr));
  gap: var(--space-3);
}

.domain-tile-card {
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-card);
  padding: var(--space-4);
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  min-width: 0;
}

.domain-tile-meta {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.domain-tile-name {
  font-size: var(--text-body-sm-size);
  font-weight: var(--weight-semibold);
  color: ${colorVar("text.primary")};
}

.domain-tile-colour {
  font-size: var(--text-label-sm-size);
  font-weight: var(--weight-medium);
  color: ${colorVar("primary")};
}

/* The app look (W1): stamps on the area tiles, grain swatches and a page header with orbs. */
.stamp-look span[data-tile-tone] {
  border-width: 0;
  border-radius: 9999px;
  color: var(--stamp-ink);
  background:
    radial-gradient(circle, transparent 0 60%, color-mix(in oklab, currentColor var(--stamp-ring), transparent) 61% 63%, transparent 64%),
    radial-gradient(circle at 40% 30%, ${colorVar("material.stamp.highlight")}, ${colorVar("material.stamp.paper")} 70%);
  box-shadow:
    inset 0 1px 0 0 ${colorVar("material.stamp.edge")},
    inset 0 -2px 3px 0 ${colorVar("material.stamp.press")},
    0 1px 2px 0 ${colorVar("material.stamp.shade")};
}
.stamp-look span[data-tile-tone] > svg {
  scale: 0.84;
  stroke-width: 2.1;
  filter: drop-shadow(0 1px 0 ${colorVar("material.stamp.glint")});
}
.stamp-look [data-tile-tone="teal"] { --stamp-ink: ${colorVar("chart.series1")}; }
.stamp-look [data-tile-tone="sage"] { --stamp-ink: ${colorVar("chart.series2")}; }
.stamp-look [data-tile-tone="apricot"] { --stamp-ink: ${colorVar("chart.series3")}; }
.stamp-look [data-tile-tone="violet"] { --stamp-ink: ${colorVar("chart.series4")}; }
.stamp-look [data-tile-tone="rose"] { --stamp-ink: ${colorVar("chart.series5")}; }
.stamp-look [data-tile-tone="sky"] { --stamp-ink: ${colorVar("chart.series6")}; }
.stamp-look [data-tile-tone="accent"] { --stamp-ink: ${colorVar("accent")}; }

.grain-swatch-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr));
  gap: var(--space-4);
}
.grain-swatch {
  min-height: 140px;
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-panel);
  background-color: ${colorVar("surface.card")};
  background-repeat: repeat;
  background-size: 160px 160px;
  padding: var(--space-4);
  display: grid;
  align-content: end;
  gap: 2px;
}
.grain-swatch-standard { background-image: var(--grain-standard); }
.grain-swatch-figure { background-image: var(--grain-figure); }
.grain-swatch-none { background-image: none; }

.app-header-mock {
  position: relative;
  container-type: inline-size;
  background-color: ${colorVar("surface.canvas")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-card);
  padding: var(--space-5);
  min-height: 160px;
  display: grid;
  align-content: center;
  gap: var(--space-1);
  overflow: hidden;
}
.app-header-mock-title {
  font-family: var(--font-heading);
  font-size: clamp(2rem, 1.45rem + 1.8vw, 3rem);
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: -0.02em;
  color: ${colorVar("text.primary")};
  margin: 0;
  padding-right: 240px;
  text-wrap: balance;
}
.app-header-mock-lead {
  color: ${colorVar("text.secondary")};
  margin: 0;
  max-width: 44ch;
  padding-right: 240px;
}
.app-header-mock-orbs {
  position: absolute;
  right: var(--space-5);
  top: 50%;
  width: 220px;
  height: 128px;
  translate: 0 -50%;
  pointer-events: none;
}
.app-header-mock-phone {
  max-width: 375px;
  min-height: 0;
  padding: var(--space-4) var(--space-3);
  align-content: start;
}
.app-header-mock-phone .app-header-mock-title {
  font-size: 2rem;
  padding-right: 112px;
}
.app-header-mock-phone .app-header-mock-lead { padding-right: 112px; }
@media (max-width: ${bpMd}) {
  .app-header-figure-wide { display: none; }
}
@container (max-width: 519px) {
  .app-header-mock .app-header-mock-title { font-size: 2rem; padding-right: 112px; }
  .app-header-mock .app-header-mock-lead { padding-right: 112px; }
  .app-header-mock .app-header-mock-orbs { top: var(--space-4); right: var(--space-3); width: 112px; height: 56px; translate: none; }
  .app-header-mock .app-orb-1 { --orb-size: 48px; right: 22px; top: 0; --orb-dx: -5px; --orb-dy: 3px; }
  .app-header-mock .app-orb-2 { --orb-size: 24px; top: 30px; --orb-dx: -6px; --orb-dy: -5px; }
  .app-header-mock .app-orb-3 { --orb-size: 16px; right: 80px; top: 34px; --orb-dx: 7px; --orb-dy: -4px; }
  .app-header-mock .app-orb-4 { display: none; }
}
.app-header-mock-phone .app-header-mock-orbs {
  top: var(--space-4);
  right: var(--space-3);
  width: 112px;
  height: 56px;
  translate: none;
}
.app-orb {
  position: absolute;
  width: var(--orb-size);
  aspect-ratio: 1;
  background-size: contain;
  background-repeat: no-repeat;
}
.app-orb-sky { background-image: var(--app-orb-sky); }
.app-orb-teal { background-image: var(--app-orb-teal); }
.app-orb-violet { background-image: var(--app-orb-violet); }
.app-orb-rose { background-image: var(--app-orb-rose); }
.app-orb-1 { --orb-size: 92px; right: 44px; top: 8px; --orb-dx: -10px; --orb-dy: 6px; --orb-ds: 1.025; }
.app-orb-2 { --orb-size: 40px; right: 0; top: 78px; --orb-dx: -14px; --orb-dy: -10px; --orb-ds: 1.04; animation-delay: calc(var(--duration-drift) * -0.075); }
.app-orb-3 { --orb-size: 26px; right: 160px; top: 74px; --orb-dx: 16px; --orb-dy: -9px; --orb-ds: 1.05; animation-delay: calc(var(--duration-drift) * -0.13125); }
.app-orb-4 { --orb-size: 16px; right: 150px; top: 14px; --orb-dx: 12px; --orb-dy: 11px; --orb-ds: 1.04; animation-delay: calc(var(--duration-drift) * -0.0375); }
.app-header-mock-phone .app-orb-1 { --orb-size: 48px; right: 22px; top: 0; --orb-dx: -5px; --orb-dy: 3px; }
.app-header-mock-phone .app-orb-2 { --orb-size: 24px; top: 30px; --orb-dx: -6px; --orb-dy: -5px; }
.app-header-mock-phone .app-orb-3 { --orb-size: 16px; right: 80px; top: 34px; --orb-dx: 7px; --orb-dy: -4px; }
.app-header-mock-phone .app-orb-4 { display: none; }
.app-header-mock-drift .app-orb {
  animation: appOrbDrift var(--duration-drift) var(--easing-drift) infinite both;
}
@keyframes appOrbDrift {
  0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
  50% { transform: translate3d(var(--orb-dx), var(--orb-dy), 0) scale(var(--orb-ds)); }
}
@media (prefers-reduced-motion: reduce) {
  .app-header-mock-drift .app-orb { animation: none !important; }
}
:root[data-motion="reduce"] .app-header-mock-drift .app-orb { animation: none !important; }
@media (forced-colors: active) {
  .stamp-look span[data-tile-tone] {
    background: none;
    box-shadow: none;
    border: 1px solid CanvasText;
    color: CanvasText;
  }
  .stamp-look span[data-tile-tone] > svg { filter: none; }
  .grain-swatch { background-image: none; }
  .app-header-mock-orbs { display: none; }
}

.specimen-sheet {
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-tray);
  box-shadow: ${shadowVar("card")};
  padding: clamp(24px, 4vw, 44px);
  display: grid;
  gap: var(--space-4);
  min-width: 0;
}

.specimen-glyph {
  font-size: clamp(3.5rem, 8vw, 6.5rem);
  line-height: 0.95;
  letter-spacing: -0.04em;
  font-weight: var(--weight-bold);
  color: ${colorVar("text.primary")};
}

.tabular-demo-list {
  background-color: ${colorVar("surface.subtle")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-card);
  padding: var(--space-4);
  display: grid;
  gap: var(--space-2);
}

.type-specimen-spread {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
}

@media (min-width: ${bpMd}) {
  .type-specimen-spread {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .type-specimen-card-wide {
    grid-column: span 2;
  }
}

.type-specimen-card {
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-card);
  padding: var(--space-5);
  display: grid;
  gap: var(--space-3);
  align-content: start;
  min-width: 0;
}

.type-specimen-role {
  display: grid;
  gap: 2px;
}

.tabular-demo-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--space-3);
  padding-bottom: var(--space-2);
  border-bottom: 1px solid ${colorVar("border.subtle")};
}

.tabular-demo-row:last-child {
  padding-bottom: 0;
  border-bottom: none;
}

.tabular-demo-fig {
  font-family: var(--font-body);
  font-weight: var(--weight-semibold);
  font-variant-numeric: tabular-nums;
  color: ${colorVar("text.primary")};
}

.type-sample-row {
  padding: var(--space-4) 0;
  border-bottom: 1px solid ${colorVar("border.subtle")};
  display: grid;
  gap: var(--space-2);
}

.type-sample-row:last-child {
  border-bottom: none;
}

.type-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  font-size: var(--text-label-sm-size);
  color: ${colorVar("text.muted")};
}

.example-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px var(--space-2);
  border-radius: var(--radius-full);
  background-color: ${colorVar("surface.sunken")};
  border: 1px solid ${colorVar("border")};
  color: ${colorVar("text.secondary")};
  font-size: var(--text-label-sm-size);
  line-height: var(--text-label-sm-lh);
  font-weight: var(--weight-medium);
}

.badge-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.pill {
  display: inline-flex;
  align-items: center;
  padding: 3px var(--space-3);
  border-radius: var(--radius-full);
  font-size: var(--text-label-sm-size);
  font-weight: var(--weight-medium);
  border: 1px solid ${colorVar("border")};
  background-color: ${colorVar("surface.subtle")};
  color: ${colorVar("text.primary")};
}

.radius-demo {
  height: 56px;
  background-color: ${colorVar("primary.subtle")};
  border: 1.5px solid ${colorVar("primary.border")};
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--text-label-sm-size);
  font-weight: var(--weight-semibold);
  color: ${colorVar("text.primary")};
}

.shadow-tray {
  background-color: ${colorVar("surface.subtle")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-tray);
  padding: clamp(20px, 3vw, 32px);
  display: grid;
  gap: var(--space-4);
}

.shadow-stack {
  display: grid;
  gap: var(--space-3);
}

.shadow-stack-item {
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-card);
  padding: var(--space-4) var(--space-5);
  display: grid;
  gap: var(--space-1);
  min-width: 0;
}

@media (min-width: ${bpMd}) {
  .shadow-stack-item {
    margin-left: calc(var(--stack-step, 0) * 14px);
  }
}

.shadow-stack-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
}

.shadow-demo {
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-card);
  padding: var(--space-5);
  display: grid;
  gap: var(--space-2);
  min-width: 0;
}

.tier-strip-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
}

@media (min-width: ${bpMd}) {
  .tier-strip-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (min-width: ${bpLg}) {
  .tier-strip-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.tier-card {
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border")};
  border-top: 3px solid ${colorVar("primary")};
  border-radius: var(--radius-card);
  padding: var(--space-5);
  display: grid;
  gap: var(--space-3);
  align-content: start;
}

.tier-card-muted {
  border-top-color: ${colorVar("border.strong")};
}

.tier-card-stop {
  border-top-color: ${colorVar("status.danger.text")};
}

.motion-stage {
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-tray);
  padding: var(--space-5);
  display: grid;
  gap: var(--space-3);
  min-width: 0;
}

.contrast-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr));
  gap: var(--space-4);
}

.contrast-stat {
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-card);
  padding: var(--space-4);
  display: grid;
  gap: var(--space-1);
}

.contrast-ratio {
  font-family: var(--font-heading);
  font-size: var(--text-heading-lg-size);
  font-weight: var(--weight-bold);
  color: ${colorVar("primary")};
  font-variant-numeric: tabular-nums;
}

.plain-list {
  margin: 0;
  padding-left: var(--space-5);
  display: grid;
  gap: var(--space-2);
  color: ${colorVar("text.secondary")};
}

.launcher-icon-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-4);
}

.launcher-icon-tile {
  background-color: ${colorVar("surface.canvas")};
  color: ${colorVar("text.primary")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-card);
  padding: var(--space-4);
  display: grid;
  justify-items: center;
  gap: var(--space-2);
}

.icon-img {
  width: 96px;
  height: 96px;
  border-radius: var(--radius-tray);
  border: 1px solid ${colorVar("border")};
  display: block;
}

.favicon-img {
  width: 48px;
  height: 48px;
  display: block;
}

.do-dont-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
}

@media (min-width: ${bpMd}) {
  .do-dont-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.do-dont-pane {
  background-color: ${colorVar("surface.subtle")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-card);
  padding: var(--space-4);
  display: grid;
  gap: var(--space-3);
  align-content: start;
  min-width: 0;
}

.do-dont-pane-do {
  border-left: 3px solid ${colorVar("status.positive.text")};
}

.do-dont-pane-dont {
  border-left: 3px solid ${colorVar("status.danger.text")};
}

.do-badge,
.dont-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  justify-self: start;
  padding: 3px var(--space-2);
  border-radius: var(--radius-full);
  font-size: var(--text-label-sm-size);
  font-weight: var(--weight-semibold);
}

.do-badge {
  background-color: ${colorVar("status.positive.bg")};
  color: ${colorVar("status.positive.text")};
  border: 1px solid ${colorVar("status.positive.border")};
}

.dont-badge {
  background-color: ${colorVar("status.danger.bg")};
  color: ${colorVar("status.danger.text")};
  border: 1px solid ${colorVar("status.danger.border")};
}

.mini-specimen {
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-lg);
  padding: var(--space-3);
  display: grid;
  gap: var(--space-2);
  min-width: 0;
}

.mini-specimen-center {
  place-items: center;
  min-height: 92px;
}

.mini-specimen-bar {
  height: 4px;
  border-radius: var(--radius-full);
}

.mini-specimen-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  font-size: var(--text-body-sm-size);
}

.mini-specimen-num {
  font-size: var(--text-heading-lg-size);
  line-height: 1.2;
  color: ${colorVar("text.primary")};
}

.timeline {
  display: grid;
  gap: var(--space-6);
}

.timeline-entry {
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border")};
  border-left: 3px solid ${colorVar("primary")};
  border-radius: var(--radius-card);
  box-shadow: ${shadowVar("card")};
  padding: var(--space-4);
  display: grid;
  gap: var(--space-4);
  min-width: 0;
}

@media (min-width: ${bpMd}) {
  .timeline-entry {
    padding: clamp(20px, 3vw, 32px);
  }
}

.timeline-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
}

.history-figure {
  margin: 0;
  display: grid;
  gap: var(--space-2);
  min-width: 0;
}

.history-img,
.history-video {
  width: 100%;
  height: auto;
  display: block;
  border-radius: var(--radius-card);
  border: 1px solid ${colorVar("border")};
  box-shadow: ${shadowVar("card")};
  background-color: ${colorVar("surface.sunken")};
}

.contact-tile {
  margin: 0;
  background-color: ${colorVar("surface.subtle")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-card);
  padding: var(--space-3);
  display: grid;
  gap: var(--space-3);
  align-content: start;
  min-width: 0;
}

.contact-tile-chosen {
  border: 2px solid ${colorVar("primary")};
  background-color: ${colorVar("primary.subtle")};
}

.contact-tile-meta {
  display: grid;
  gap: 2px;
  font-size: var(--text-label-sm-size);
  line-height: var(--text-label-sm-lh);
}

.contact-tile-title {
  font-weight: var(--weight-semibold);
  color: ${colorVar("text.primary")};
}

.contact-tile-date {
  color: ${colorVar("text.muted")};
  font-variant-numeric: tabular-nums;
}

.proto-dark-gallery {
  background-color: ${colorVar("surface.canvas")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-tray);
  padding: var(--space-4);
  display: grid;
  gap: var(--space-3);
}

.history-video-wrap {
  position: relative;
  min-width: 0;
}

.video-controls-bar {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: var(--space-2);
}

.video-toggle-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  min-width: 72px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-full);
  border: 1px solid ${colorVar("border.strong")};
  background-color: ${colorVar("surface.subtle")};
  color: ${colorVar("text.primary")};
  font-family: var(--font-body);
  font-size: var(--text-label-sm-size);
  font-weight: var(--weight-semibold);
  cursor: pointer;
}

.video-toggle-btn:hover {
  background-color: ${colorVar("primary.subtle")};
  border-color: ${colorVar("primary")};
}

.logo-old-frame {
  max-width: 220px;
}

.logo-alt-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
}

@media (min-width: ${bpMd}) {
  .logo-alt-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.logo-showcase-hero {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-6);
  padding: clamp(20px, 3vw, 36px);
  border-radius: var(--radius-tray);
  border: 1px solid ${colorVar("border")};
  background-color: ${colorVar("surface.card")};
  box-shadow: ${shadowVar("card")};
}

.logo-showcase-hero svg {
  width: 200px;
  height: 200px;
  flex-shrink: 0;
}

@media (min-width: ${bpMd}) {
  .logo-showcase-hero svg {
    width: 280px;
    height: 280px;
  }
}

.brand-wordmark {
  font-family: var(--font-heading);
  font-size: clamp(2.5rem, 5vw, 4rem);
  line-height: 1.05;
  letter-spacing: -0.03em;
  word-spacing: var(--text-display-ws);
  font-weight: var(--weight-bold);
  color: ${colorVar("text.primary")};
}

.reading-order-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--space-2);
}

.reading-order-step {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-control);
}

.reading-order-step-dashed {
  background-color: transparent;
  border-style: dashed;
  border-color: ${colorVar("border.input")};
}

.reading-step-num {
  width: 26px;
  height: 26px;
  border-radius: var(--radius-full);
  background-color: ${colorVar("primary.subtle")};
  color: ${colorVar("primary")};
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: var(--text-label-sm-size);
  font-weight: var(--weight-bold);
  flex-shrink: 0;
}

.doc-svg-wrap svg {
  max-width: 340px;
  margin: 0 auto;
}

.flat-scene-wrap svg {
  max-width: 240px;
  margin: 0 auto;
}

.doc-shadow {
  opacity: var(--doc-shadow-op);
  filter: blur(8px);
}

.scene-ground { fill: var(--scene-ground); }
.scene-apricot { fill: ${colorVar("chart.debt")}; fill-opacity: var(--scene-apricot-op); }
.scene-sage { fill: ${colorVar("chart.wealth")}; }
.scene-teal-soft { fill: ${colorVar("primary.subtle")}; }
.scene-teal { fill: ${colorVar("primary")}; }
.scene-leaf { fill: ${colorVar("primary")}; }
.scene-paper { fill: ${colorVar("surface.card")}; }
.scene-accent { fill: ${colorVar("accent")}; }
.scene-dots { stroke: ${colorVar("text.muted")}; fill: none; stroke-width: 3; stroke-linecap: round; stroke-dasharray: 1 9; }
.scene-stem { stroke: ${colorVar("chart.wealth")}; fill: none; stroke-width: 4; stroke-linecap: round; }
.scene-pole { stroke: ${colorVar("primary")}; fill: none; stroke-width: 5; stroke-linecap: round; }
.scene-tick { stroke: ${colorVar("primary.foreground")}; fill: none; stroke-width: 4.5; stroke-linecap: round; stroke-linejoin: round; }

.ref-stack {
  display: grid;
  gap: var(--space-3);
}

.ref-section {
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-card);
  overflow: hidden;
}

.ref-summary {
  list-style: none;
  padding: var(--space-4) var(--space-5);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  cursor: pointer;
  font-family: var(--font-heading);
  font-size: var(--text-heading-sm-size);
  font-weight: var(--weight-semibold);
  color: ${colorVar("text.primary")};
}

.ref-summary::-webkit-details-marker {
  display: none;
}

.ref-summary:hover {
  background-color: ${colorVar("surface.subtle")};
}

.ref-summary-meta {
  font-family: var(--font-body);
  font-size: var(--text-label-sm-size);
  font-weight: var(--weight-medium);
  color: ${colorVar("text.muted")};
  font-variant-numeric: tabular-nums;
}

.ref-body {
  padding: var(--space-5);
  border-top: 1px solid ${colorVar("border.subtle")};
  display: grid;
  gap: var(--space-4);
}

.ref-scale-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-3);
}

@media (min-width: ${bpMd}) {
  .ref-scale-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.ref-scale-row {
  background-color: ${colorVar("surface.subtle")};
  border: 1px solid ${colorVar("border.subtle")};
  border-radius: var(--radius-lg);
  padding: var(--space-3) var(--space-4);
  display: grid;
  gap: var(--space-2);
  min-width: 0;
}

.ref-scale-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
}

.ref-scale-val {
  font-size: var(--text-body-sm-size);
  color: ${colorVar("text.primary")};
}

.ref-ruler-track {
  height: 8px;
  border-radius: var(--radius-full);
  background-color: ${colorVar("surface.sunken")};
  border: 1px solid ${colorVar("border.subtle")};
  overflow: hidden;
}

.ref-ruler-fill {
  height: 100%;
  border-radius: var(--radius-full);
  background-color: ${colorVar("primary")};
}

.ref-ruler-layer {
  background-color: ${colorVar("accent")};
}

.ref-radius-card {
  background-color: ${colorVar("surface.subtle")};
  border: 1px solid ${colorVar("border.subtle")};
  border-radius: var(--radius-lg);
  padding: var(--space-3) var(--space-4);
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr);
  gap: var(--space-3);
  align-items: center;
  min-width: 0;
}

.ref-radius-shape {
  width: 56px;
  height: 44px;
  background-color: ${colorVar("primary.subtle")};
  border: 1.5px solid ${colorVar("primary")};
}

.ref-radius-meta {
  display: grid;
  gap: var(--space-1);
  min-width: 0;
}

.ref-type-list {
  display: grid;
  gap: var(--space-3);
}

.ref-type-row {
  background-color: ${colorVar("surface.subtle")};
  border: 1px solid ${colorVar("border.subtle")};
  border-radius: var(--radius-lg);
  padding: var(--space-4);
  display: grid;
  gap: var(--space-2);
  min-width: 0;
}

.table-wrap {
  width: 100%;
  overflow-x: auto;
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-card);
  background-color: ${colorVar("surface.card")};
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--text-body-sm-size);
  line-height: var(--text-body-sm-lh);
  text-align: left;
}

th, td {
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid ${colorVar("border.subtle")};
  vertical-align: top;
}

th {
  font-weight: var(--weight-semibold);
  color: ${colorVar("text.primary")};
  background-color: ${colorVar("surface.subtle")};
}

tr:last-child td {
  border-bottom: none;
}

.book-footer {
  border-top: 1px solid ${colorVar("border")};
  padding: var(--space-6) 0 var(--space-10);
  color: ${colorVar("text.muted")};
  font-size: var(--text-body-sm-size);
}

.book-footer-inner {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: var(--space-3);
}

${uiSpecimensCss}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.history-video-poster {
  display: none;
  width: 100%;
  height: auto;
  border-radius: var(--radius-card);
  border: 1px solid ${colorVar("border")};
  box-shadow: ${shadowVar("card")};
}

@keyframes orbFloatA {
  0%, 100% { transform: translate3d(0, 0, 0); }
  50% { transform: translate3d(0, -10px, 0); }
}

@keyframes orbFloatB {
  0%, 100% { transform: translate3d(0, 0, 0); }
  50% { transform: translate3d(6px, 8px, 0); }
}

@keyframes bubbleDrift {
  0%, 100% { transform: translate3d(0, 0, 0); }
  50% { transform: translate3d(var(--drift-x, 12px), var(--drift-y, -16px), 0); }
}

@keyframes entranceArrive {
  from { opacity: 0; transform: translateY(16px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes barTravel {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}

@keyframes chartDraw {
  from { stroke-dashoffset: 100; }
  to { stroke-dashoffset: 0; }
}

@keyframes chartAreaReveal {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes gatherPieceIn {
  0% { opacity: 1; transform: translate(var(--from-x, 0px), var(--from-y, 0px)) rotate(var(--from-rot, 0deg)) scale(1); }
  72% { opacity: 1; transform: translate(0, 0) rotate(0deg) scale(0.92); }
  100% { opacity: 0; transform: translate(0, 0) rotate(0deg) scale(0.86); }
}

@keyframes gatherLayerFade {
  0%, 82% { opacity: 1; }
  100% { opacity: 0; visibility: hidden; }
}

.cover-orb-1,
.cover-orb-3 {
  animation: orbFloatA calc(var(--duration-marketing-hero) * 2) var(--easing-marketing-calm-in-out) infinite;
}

.cover-orb-2,
.cover-orb-4 {
  animation: orbFloatB calc(var(--duration-marketing-hero) * 2.4) var(--easing-marketing-calm-in-out) infinite;
}

.motion-demo-card {
  margin: 0;
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-card);
  box-shadow: ${shadowVar("card")};
  padding: var(--space-4);
  display: grid;
  gap: var(--space-3);
  align-content: start;
  min-width: 0;
}

.motion-demo-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.motion-demo-body {
  display: grid;
  gap: var(--space-1);
}

.motion-demo-controls {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.motion-replay-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-full);
  border: 1px solid ${colorVar("border.strong")};
  background-color: ${colorVar("surface.subtle")};
  color: ${colorVar("text.primary")};
  font-family: var(--font-body);
  font-size: var(--text-label-sm-size);
  font-weight: var(--weight-semibold);
  cursor: pointer;
}

.motion-replay-btn:hover:not(:disabled) {
  background-color: ${colorVar("primary.subtle")};
  border-color: ${colorVar("primary")};
}

.motion-replay-btn:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

.motion-stage-frame {
  position: relative;
  overflow: hidden;
  border-radius: var(--radius-lg);
  border: 1px solid ${colorVar("border")};
  background-color: ${colorVar("surface.canvas")};
  min-height: 200px;
  padding: var(--space-4);
  display: grid;
  place-items: center;
}

.motion-orb-stage {
  background-image:
    radial-gradient(60% 60% at 25% 25%, color-mix(in oklab, ${colorVar("orb.skyTeal.core")} 10%, transparent), transparent 70%),
    radial-gradient(50% 50% at 80% 80%, color-mix(in oklab, ${colorVar("orb.violetRose.core")} 10%, transparent), transparent 70%);
}

.motion-hero-orb {
  position: absolute;
}

.motion-hero-orb-1 {
  --orb-size: 74px;
  left: 20%;
  top: 22%;
  animation: orbFloatA calc(var(--duration-marketing-hero) * 1.6) var(--easing-marketing-calm-in-out) infinite;
}

.motion-hero-orb-2 {
  --orb-size: 52px;
  right: 20%;
  top: 18%;
  animation: orbFloatB calc(var(--duration-marketing-hero) * 1.9) var(--easing-marketing-calm-in-out) infinite;
}

.motion-hero-orb-3 {
  --orb-size: 46px;
  left: 32%;
  bottom: 16%;
  animation: orbFloatB calc(var(--duration-marketing-hero) * 2.1) var(--easing-marketing-calm-in-out) infinite;
}

.motion-hero-orb-4 {
  --orb-size: 36px;
  right: 26%;
  bottom: 20%;
  animation: orbFloatA calc(var(--duration-marketing-hero) * 1.7) var(--easing-marketing-calm-in-out) infinite;
}

.motion-bubble-stage {
  align-content: center;
}

.motion-bubble-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.motion-bubble {
  position: absolute;
  border-radius: 9999px;
  opacity: 0.85;
  animation: bubbleDrift calc(var(--duration-marketing-hero) * 2.2) var(--easing-marketing-calm-in-out) infinite;
}

.motion-bubble-sky {
  background: radial-gradient(circle at 35% 30%, ${colorVar("orb.skyTeal.bubble")}, ${colorVar("orb.skyTeal.bubbleShade")} 80%);
  box-shadow: inset 0 0 0 1px ${colorVar("orb.skyTeal.rim")};
}

.motion-bubble-violet {
  background: radial-gradient(circle at 35% 30%, ${colorVar("orb.violetRose.bubble")}, ${colorVar("orb.violetRose.bubbleShade")} 80%);
  box-shadow: inset 0 0 0 1px ${colorVar("orb.violetRose.rim")};
}

.motion-bubble-teal {
  background: radial-gradient(circle at 35% 30%, ${colorVar("orb.skyTeal.bubbleShade")}, ${colorVar("orb.skyTeal.bubble")} 80%);
  box-shadow: inset 0 0 0 1px ${colorVar("orb.skyTeal.rim")};
}

.motion-bubble-1 {
  width: 112px;
  height: 112px;
  right: -24px;
  top: -18px;
  --drift-x: -10px;
  --drift-y: 16px;
}

.motion-bubble-2 {
  width: 72px;
  height: 72px;
  left: -14px;
  bottom: -14px;
  --drift-x: 14px;
  --drift-y: -14px;
}

.motion-bubble-3 {
  width: 44px;
  height: 44px;
  right: 22%;
  bottom: 10%;
  --drift-x: -8px;
  --drift-y: -12px;
}

.motion-bubble-copy {
  position: relative;
  z-index: 1;
  display: grid;
  gap: var(--space-1);
  text-align: left;
}

.motion-tilt-stage {
  background-color: ${colorVar("surface.subtle")};
}

.motion-tilt-card {
  position: relative;
  width: 100%;
  background-color: ${colorVar("material.glass.fill")};
  border: 1px solid ${colorVar("material.glass.border")};
  border-radius: var(--radius-card);
  box-shadow: ${shadowVar("card")};
  padding: var(--space-4);
  display: grid;
  gap: var(--space-2);
  transform: perspective(900px) rotateX(var(--tilt-rx, 0deg)) rotateY(var(--tilt-ry, 0deg));
  transition-property: transform, box-shadow;
  transition-duration: var(--duration-marketing-hover);
  transition-timing-function: var(--easing-marketing-calm);
}

.motion-tilt-card::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background-image: radial-gradient(
    280px circle at var(--light-x, 50%) var(--light-y, 20%),
    color-mix(in oklab, ${colorVar("primary")} 18%, transparent),
    color-mix(in oklab, ${colorVar("primary")} 6%, transparent) 42%,
    transparent 74%
  );
  opacity: 0;
  transition-property: opacity;
  transition-duration: var(--duration-marketing-hover);
  transition-timing-function: var(--easing-marketing-calm);
}

.motion-tilt-card[data-tilt-light="on"],
.motion-tilt-card:hover {
  box-shadow: ${shadowVar("raised")};
}

.motion-tilt-card[data-tilt-light="on"]::after,
.motion-tilt-card:hover::after {
  opacity: 1;
}

.motion-entrance-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-3);
}

@media (min-width: ${bpMd}) {
  .motion-entrance-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.motion-entrance-item {
  background-color: ${colorVar("surface.subtle")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-lg);
  padding: var(--space-3);
  display: grid;
  gap: var(--space-2);
  animation: entranceArrive var(--duration-marketing-entry) var(--easing-marketing-calm) calc(var(--stagger-index, 0) * var(--duration-marketing-stagger)) both;
}

.js-motion [data-motion-playable="entrance"]:not(.is-playing) .motion-entrance-item {
  animation: none;
  opacity: 1;
  transform: none;
}

.motion-count-stage {
  display: grid;
  place-items: center;
  min-height: 156px;
}

.motion-count-card {
  width: 100%;
  background-color: ${colorVar("material.paper.fill")};
  border: 1px solid ${colorVar("material.paper.edge")};
  border-radius: var(--radius-card);
  padding: var(--space-4);
  display: grid;
  gap: var(--space-2);
}

.motion-timing-group {
  display: grid;
  gap: var(--space-3);
  align-content: start;
}

.motion-timing-list {
  display: grid;
  gap: var(--space-2);
}

.motion-timing-row {
  display: grid;
  gap: 4px;
}

.motion-timing-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--space-2);
  font-size: var(--text-body-sm-size);
}

.motion-timing-track {
  height: 10px;
  border-radius: var(--radius-full);
  background-color: ${colorVar("surface.sunken")};
  border: 1px solid ${colorVar("border.subtle")};
  overflow: hidden;
}

.motion-timing-fill {
  height: 100%;
  border-radius: var(--radius-full);
  background-color: ${colorVar("primary")};
  transform-origin: left center;
  animation: barTravel var(--bar-dur, var(--duration-base)) var(--bar-ease, var(--easing-standard)) both;
}

.js-motion [data-motion-playable="timing-scale"]:not(.is-playing) .motion-timing-fill {
  animation: none;
  transform: scaleX(1);
}

.motion-chart-line {
  stroke-dasharray: none;
  stroke-dashoffset: 0;
  animation: none;
}

.motion-chart-area,
.motion-chart-dot {
  animation: none;
  opacity: 1;
}

.js-motion [data-motion-playable="drawn-chart"].is-playing .motion-chart-line {
  stroke-dasharray: 100;
  stroke-dashoffset: 0;
  animation: chartDraw var(--duration-draw) var(--easing-standard) both;
}

.js-motion [data-motion-playable="drawn-chart"].is-playing .motion-chart-area,
.js-motion [data-motion-playable="drawn-chart"].is-playing .motion-chart-dot {
  animation: chartAreaReveal var(--duration-draw) var(--easing-standard) both;
}

.motion-gather-stage {
  position: relative;
  display: grid;
}

.motion-gather-card {
  background-color: ${colorVar("surface.subtle")};
  border: 1px solid ${colorVar("border")};
  border-radius: var(--radius-card);
  padding: var(--space-4);
  display: grid;
  gap: var(--space-3);
}

.gather-kpis {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-3);
}

@media (min-width: ${bpMd}) {
  .gather-kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.gather-made-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--space-2);
}

.gather-made-row {
  display: grid;
  grid-template-columns: 4px minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
  background-color: ${colorVar("surface.card")};
  border: 1px solid ${colorVar("border.subtle")};
  border-radius: var(--radius-control);
}

.gather-row-bar {
  width: 4px;
  height: 22px;
  border-radius: var(--radius-full);
  background-color: ${colorVar("primary")};
}

.gather-row-text {
  display: grid;
  gap: 1px;
  min-width: 0;
}

.gather-row-fig {
  font-weight: var(--weight-semibold);
  color: ${colorVar("text.primary")};
}

.motion-gather-layer {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  pointer-events: none;
  animation: gatherLayerFade var(--duration-marketing-hero) var(--easing-marketing-calm) both;
}

.js-motion [data-motion-playable="assembling-hero"]:not(.is-playing) .motion-gather-layer {
  display: none;
  animation: none;
}

.gather-piece {
  position: absolute;
  min-width: 124px;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-control);
  box-shadow: ${shadowVar("raised")};
  border: 1px solid ${colorVar("border.strong")};
  display: grid;
  gap: 2px;
  animation: gatherPieceIn var(--duration-marketing-entry) var(--easing-marketing-calm) calc(var(--piece-index, 0) * var(--duration-marketing-stagger)) both;
}

.gather-piece-paper {
  background-color: ${colorVar("material.paper.fill")};
  border-color: ${colorVar("material.paper.edge")};
  color: ${colorVar("text.primary")};
}

.gather-piece-charcoal {
  background-color: ${colorVar("surface.contrast")};
  color: ${colorVar("text.onContrast")};
}

.gather-piece-mint {
  background-color: ${colorVar("primary.subtle")};
  border-color: ${colorVar("primary.border")};
  color: ${colorVar("text.primary")};
}

.gather-piece-title {
  font-size: var(--text-label-sm-size);
  font-weight: var(--weight-semibold);
}

.gather-piece-fig {
  font-size: var(--text-body-md-size);
  font-weight: var(--weight-bold);
}

.gather-piece-tl { --from-x: -70px; --from-y: -85px; --from-rot: -5deg; }
.gather-piece-tr { --from-x: 70px; --from-y: -80px; --from-rot: 4deg; }
.gather-piece-ml { --from-x: -90px; --from-y: 0px; --from-rot: -4deg; }
.gather-piece-mr { --from-x: 90px; --from-y: 8px; --from-rot: 5deg; }
.gather-piece-bl { --from-x: -64px; --from-y: 88px; --from-rot: 3deg; }
.gather-piece-br { --from-x: 64px; --from-y: 92px; --from-rot: -6deg; }

@media (prefers-reduced-motion: reduce) {
  .cover-orb,
  .motion-hero-orb,
  .motion-bubble,
  .motion-entrance-item,
  .motion-timing-fill,
  .motion-chart-line,
  .motion-chart-area,
  .motion-chart-dot,
  .gather-piece {
    animation: none !important;
  }
  .motion-entrance-item {
    opacity: 1 !important;
    transform: none !important;
  }
  .motion-timing-fill {
    transform: scaleX(1) !important;
  }
  .motion-chart-line {
    stroke-dasharray: none !important;
    stroke-dashoffset: 0 !important;
  }
  .motion-chart-area,
  .motion-chart-dot {
    opacity: 1 !important;
  }
  .motion-gather-layer {
    display: none !important;
  }
  .motion-tilt-card {
    transform: none !important;
  }
}

:root[data-motion="reduce"] .cover-orb,
:root[data-motion="reduce"] .motion-hero-orb,
:root[data-motion="reduce"] .motion-bubble,
:root[data-motion="reduce"] .motion-entrance-item,
:root[data-motion="reduce"] .motion-timing-fill,
:root[data-motion="reduce"] .motion-chart-line,
:root[data-motion="reduce"] .motion-chart-area,
:root[data-motion="reduce"] .motion-chart-dot,
:root[data-motion="reduce"] .gather-piece {
  animation: none !important;
}

:root[data-motion="reduce"] .motion-entrance-item {
  opacity: 1 !important;
  transform: none !important;
}

:root[data-motion="reduce"] .motion-timing-fill {
  transform: scaleX(1) !important;
}

:root[data-motion="reduce"] .motion-chart-line {
  stroke-dasharray: none !important;
  stroke-dashoffset: 0 !important;
}

:root[data-motion="reduce"] .motion-chart-area,
:root[data-motion="reduce"] .motion-chart-dot {
  opacity: 1 !important;
}

:root[data-motion="reduce"] .motion-gather-layer {
  display: none !important;
}

:root[data-motion="reduce"] .motion-tilt-card {
  transform: none !important;
}

@page {
  size: A4 landscape;
  margin: 12mm;
}

@media print {
  :root,
  :root[data-theme="dark"],
  :root[data-theme="light"] {
    color-scheme: light;
${lightThemeCss}
  }
  .chapter-opener-midnight.theme-dark {
    color-scheme: light;
${lightThemeCss}
    background-image: none;
  }
  html,
  body {
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  .book-bar,
  .skip-link,
  .page-controls,
  .motion-demo-controls,
  .motion-replay-btn,
  .video-controls-bar,
  .video-toggle-btn,
  video.history-video {
    display: none !important;
  }
  img.history-video-poster {
    display: block !important;
  }
  *,
  *::before,
  *::after {
    animation: none !important;
    transition: none !important;
  }
  .motion-entrance-item {
    opacity: 1 !important;
    transform: none !important;
  }
  .motion-timing-fill {
    transform: scaleX(1) !important;
  }
  .motion-chart-line {
    stroke-dasharray: none !important;
    stroke-dashoffset: 0 !important;
  }
  .motion-chart-area,
  .motion-chart-dot {
    opacity: 1 !important;
  }
  .motion-gather-layer {
    display: none !important;
  }
  .motion-tilt-card {
    transform: none !important;
  }
  .cover-spread {
    min-height: auto;
    break-after: page;
  }
  /* Chrome's PDF output draws shadows and blurs as hard grey boxes, so print drops them all,
     the elevation specimens included: their cards still list each shadow's values. */
  *,
  *::before,
  *::after {
    box-shadow: none !important;
    text-shadow: none !important;
    filter: none !important;
    backdrop-filter: none !important;
  }
  .book-main,
  .chapter {
    display: block;
  }
  .chapter {
    break-before: page;
  }
  .spread {
    padding: 14px 0;
  }
  .chapter-opener {
    padding: 20px 0;
  }
  .spread-inner {
    display: block;
  }
  .spread-inner > * + * {
    margin-top: 16px;
  }
  .editorial-copy {
    display: block;
    break-inside: avoid;
  }
  .editorial-copy > * + * {
    margin-top: 8px;
  }
  .grid-2,
  .grid-3,
  .grid-4 {
    display: flex;
    flex-wrap: wrap;
    align-items: stretch;
  }
  .grid-2 > * {
    flex: 0 0 calc((100% - var(--space-5)) / 2);
    min-width: 0;
  }
  .grid-3 > * {
    flex: 0 0 calc((100% - 2 * var(--space-4)) / 3);
    min-width: 0;
  }
  .grid-4 > * {
    flex: 0 0 calc((100% - 3 * var(--space-4)) / 4);
    min-width: 0;
  }
  .screen-pair {
    grid-template-columns: minmax(0, 1.65fr) minmax(0, 0.72fr);
  }
  .screen-pair-reverse {
    grid-template-columns: minmax(0, 0.72fr) minmax(0, 1.65fr);
  }
  .screen-pair-reverse .screen-frame-phone {
    order: -1;
  }
  .screen-pair .screen-frame-phone {
    max-width: none;
    justify-self: stretch;
  }
  .history-figure img,
  img.history-video-poster,
  .diagram-figure svg {
    max-height: 160mm;
    width: auto;
    max-width: 100%;
    object-fit: contain;
  }
  .card,
  .card-subtle,
  .tier-card,
  .swatch-card,
  .color-field-card,
  .screen-frame,
  .history-figure,
  .motion-demo-card,
  article,
  .contrast-stat,
  .type-specimen-card,
  .editorial-split > *,
  .theme-frame,
  .canvas-panel,
  .grid-2,
  .grid-3,
  .grid-4,
  [class$="-grid"],
  [class*="-grid "],
  .grid-2 > *,
  .grid-3 > *,
  .grid-4 > *,
  figure {
    break-inside: avoid;
  }
  /* Blocks taller than a page break between their items instead of leaving their heading alone
     at a page foot: the reference token groups and the dark prototype gallery. Grids become
     blocks and wrapping rows, since Chrome cuts grid rows across pages. */
  .ref-section,
  .ref-body,
  .swatch-grid,
  .ref-scale-grid,
  .ref-type-list,
  .proto-dark-gallery,
  .proto-dark-gallery .grid-2 {
    break-inside: auto;
  }
  .ref-section {
    overflow: visible;
  }
  .ref-body,
  .ref-type-list,
  .proto-dark-gallery {
    display: block;
  }
  .ref-body > * + *,
  .ref-type-list > * + *,
  .proto-dark-gallery > * + * {
    margin-top: var(--space-3);
  }
  .swatch-grid,
  .ref-scale-grid {
    display: flex;
    flex-wrap: wrap;
  }
  .swatch-grid > *,
  .ref-scale-grid > * {
    flex: 0 0 calc(50% - var(--space-3) / 2);
    min-width: 0;
  }
  .ref-scale-row,
  .ref-type-row,
  .ref-radius-card,
  .shadow-demo,
  .contact-tile {
    break-inside: avoid;
  }
  .ref-summary {
    break-after: avoid;
  }
  h2,
  h3,
  h4 {
    break-after: avoid;
  }
  a {
    color: ${colorVar("text.primary")};
    text-decoration: none;
  }
}
`.trim();
}
