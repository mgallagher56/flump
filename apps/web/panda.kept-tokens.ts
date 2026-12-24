import { token } from "@repo/ui/styled-system/tokens";

/**
 * Tokens the web app uses where Panda cannot see it, so `optimize.removeUnusedTokens` keeps their
 * CSS variables: plain stylesheets (`app-look.css`, `index.css`) and `chartColor()`, which builds
 * the name as it runs. Panda reads this file (`include` in panda.config.ts); nothing imports it, so
 * none of it reaches a page. It needs the names written out. `scripts/check-web-styles.ts` fails
 * the build when a token a page uses has no value, and names the one to add here.
 */
export const KEPT_TOKENS = [
  token.var("colors.chart.accent"),
  token.var("colors.chart.accentCyan"),
  token.var("colors.chart.accentPurple"),
  token.var("colors.chart.band"),
  token.var("colors.chart.baseline"),
  token.var("colors.chart.debt"),
  token.var("colors.chart.grid"),
  token.var("colors.chart.other"),
  token.var("colors.chart.primary"),
  token.var("colors.chart.projection"),
  token.var("colors.chart.series1"),
  token.var("colors.chart.series2"),
  token.var("colors.chart.series3"),
  token.var("colors.chart.series4"),
  token.var("colors.chart.series5"),
  token.var("colors.chart.series6"),
  token.var("colors.chart.series7"),
  token.var("colors.chart.series8"),
  token.var("colors.chart.warning"),
  token.var("colors.chart.wealth"),
  token.var("colors.material.stamp.glint"),
  token.var("colors.surface"),
  token.var("colors.text.onCard.secondary"),
  token.var("gradients.buttonOutline"),
  token.var("gradients.buttonPrimary"),
  token.var("gradients.hero"),
  token.var("gradients.sheen"),
  token.var("gradients.stampDisc"),
  token.var("gradients.stampSeal"),
  token.var("gradients.topBar"),
  token.var("shadows.buttonOutline"),
  token.var("shadows.buttonPrimary"),
  token.var("shadows.heroGlow"),
  token.var("shadows.stamp"),
  token.var("shadows.stampSmall"),
  token.var("shadows.topBar"),
];
