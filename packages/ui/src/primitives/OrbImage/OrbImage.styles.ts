/**
 * One orb (A4, G6; spec 4 and 5.5): the marketing 3D orb's image for the theme, masked to its disc
 * with a soft 4% edge and no rim. The image is a CSS background so only the current theme's file
 * is requested, and a slot hidden by its group (`display: none`) requests nothing. The box is set
 * before the image arrives (`--orb-size`, or the slot's own size), so nothing shifts when it does.
 * Ornament only: gone in forced colours, where an image would draw over system colours, and in
 * print. It sets no `display`, so a parent can hide a slot without a specificity fight: place it
 * absolutely or in a flex or grid parent, which makes it a block. A parent sizes it through
 * `--orb-size`; the height follows the width.
 *
 * Global CSS keyed on the orb's `data-orb-emphasis` (the marketing site's glass orbs carry
 * `data-orb-tone` too, so that is not the key), added by the web app's Panda config, and its
 * images come from `orbs.css` by tone, so neither ships in any page's script (app redesign G11).
 * A caller's class still outranks it.
 */
export const orbImageGlobalCss = {
  "[data-orb-emphasis]": {
    flexShrink: "0",
    width: "var(--orb-size, 100%)",
    height: "auto",
    aspectRatio: "1",
    borderRadius: "full",
    pointerEvents: "none",
    backgroundImage: "var(--orb-light)",
    backgroundPosition: "center",
    backgroundSize: "140%",
    backgroundRepeat: "no-repeat",
    boxShadow: "none",
    maskImage: "radial-gradient(closest-side, black 96%, transparent 100%)",
    _dark: { backgroundImage: "var(--orb-dark)" },
    _highContrast: { display: "none" },
    _print: { display: "none" },
  },
  /**
   * `full`: the header group's orbs, which its group may set drifting. `quiet`: 60%, beside
   * empty states, onboarding art and the check-in picture. `still`: 85%, the error card's one
   * orb. Neither of the last two ever moves, whatever an ancestor sets.
   */
  '[data-orb-emphasis="quiet"]': { opacity: "0.6", animation: "none!" },
  '[data-orb-emphasis="still"]': { opacity: "0.85", animation: "none!" },
};
