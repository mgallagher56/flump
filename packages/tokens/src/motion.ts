/**
 * E15 motion tokens. Plain strings so E12 can read them as data and so reduced-motion handling is
 * a consumer concern: apply keyframes/animations only under `_motionSafe`, and gate any JS-driven
 * motion on `prefers-reduced-motion`.
 */
export const durations = {
  instant: { value: "0ms" },
  fast: { value: "120ms" },
  base: { value: "200ms" },
  slow: { value: "320ms" },
  // One turn of a continuous loop (the pending spinner in Button). Under reduced motion it slows
  // further rather than stopping, because it says "loading".
  loop: { value: "800ms" },
  // Loading timings (UX-GUIDELINES "Loading"), read by `useDelayedPending` in packages/ui and by the
  // mobile app. A wait shorter than `pendingDelay` shows no loading UI at all; once loading UI shows
  // it stays at least `pendingMinimum`, so it never blinks; content then fades in over `reveal`.
  reveal: { value: "150ms" },
  pendingDelay: { value: "200ms" },
  pendingMinimum: { value: "400ms" },
  // E17: a line or tick drawing itself in, once (a chart line on first view, the saved tick).
  draw: { value: "600ms" },
  // E17: an illustration settling on first view, and the wash behind a figure that was just saved.
  // Plays once per visit, never on a loop and never on a financial event (UX-GUIDELINES M5).
  scene: { value: "900ms" },
  // G6: one cycle of the orbs' slow drift in page headers, the apps' one ambient motion
  // (STYLE-GUIDE 11.1, UX-GUIDELINES AT1). Decorative only; still under reduced motion, under the
  // Pause motion choice, off screen and in a hidden tab (useAmbientMotion).
  drift: { value: "16000ms" },
  // W3: a setup step's caption, picture and form sliding in (OnboardingFlow), a touch quicker than
  // `slow` (320 x 0.875).
  step: { value: "280ms" },
} as const;

export const easings = {
  standard: { value: "cubic-bezier(0.2, 0.6, 0.2, 1)" },
  enter: { value: "cubic-bezier(0, 0, 0.2, 1)" },
  exit: { value: "cubic-bezier(0.4, 0, 1, 1)" },
  // E17: a soft landing with no overshoot, for `durations.scene` motion.
  settle: { value: "cubic-bezier(0.16, 1, 0.3, 1)" },
  // G6: the drift's sine ease in and out, so an orb slows to a stop at each end of its path.
  drift: { value: "cubic-bezier(0.37, 0, 0.63, 1)" },
} as const;

/**
 * The marketing site's calm scale (owner, 27 Nov 2026; STYLE-GUIDE 11, UX-GUIDELINES M2 and
 * MK4). Prototype 11's `TIMING` (branch `claude/marketing-motion-prototypes-66c08d`,
 * `prototypes/shared/pace.tsx`) times the page's 1.4 slowdown. Kept apart from `durations` so the
 * apps' `fast`, `base` and `slow` never change for it: Panda reads it in `apps/marketing` only (as
 * `durations.marketing.*`), and the native theme leaves it out. No faster variants.
 */
export const marketingDurations = {
  // The pay rise tool's result gliding to its new value on the visitor's input (DECISIONS D7,
  // MK13). The short end of the scale, so the figure keeps up with a slider.
  glide: { value: "588ms" },
  // Hover light, tilt settle, colour changes (420 x 1.4).
  hover: { value: "588ms" },
  // The gap between neighbours arriving (140 x 1.4).
  stagger: { value: "196ms" },
  // A disclosure opening or closing: FAQ, more detail (700 x 1.4).
  disclosure: { value: "980ms" },
  // One card, tag or line arriving (1100 x 1.4).
  entry: { value: "1540ms" },
  // A sample figure tagged "Example" counting to its value, once (1600 x 1.4).
  count: { value: "2240ms" },
  // A chart line drawing itself, once (1900 x 1.4).
  chart: { value: "2660ms" },
  // The whole hero sequence when it plays on time rather than on scroll (3400 x 1.4).
  hero: { value: "4760ms" },
} as const;

/** The marketing easings: a gentle out and a gentle in-out. Neither overshoots. */
export const marketingEasings = {
  // Arriving, opening, gliding.
  calm: { value: "cubic-bezier(0.25, 0.1, 0.2, 1)" },
  // Travel, and a disclosure's height.
  calmInOut: { value: "cubic-bezier(0.45, 0, 0.3, 1)" },
} as const;

/** Panda `keyframes`. Reference only under `_motionSafe` (e.g. `_motionSafe: { animation: ... }`). */
export const motionKeyframes = {
  fadeIn: {
    from: { opacity: "0" },
    to: { opacity: "1" },
  },
  slideUp: {
    from: { opacity: "0", transform: "translateY(8px)" },
    to: { opacity: "1", transform: "translateY(0)" },
  },
  slideInRight: {
    from: { opacity: "0", transform: "translateX(24px)" },
    to: { opacity: "1", transform: "translateX(0)" },
  },
  // Sheets and the navigation drawer slide in solid, all the way from their edge: fading one in let
  // the page show through it while it moved (phone check, 27 November 2026), and a short hop in
  // followed by a full slide out read as two different things (owner, 22 December 2026).
  sheetUp: {
    from: { transform: "translateY(100%)" },
    to: { transform: "translateY(0)" },
  },
  sheetInRight: {
    from: { transform: "translateX(100%)" },
    to: { transform: "translateX(0)" },
  },
  sheetInLeft: {
    from: { transform: "translateX(-100%)" },
    to: { transform: "translateX(0)" },
  },
  // slideUp's 8px with no opacity, for content that must be readable from its first frame (the
  // onboarding step's form).
  settleUp: {
    from: { transform: "translateY(8px)" },
    to: { transform: "translateY(0)" },
  },
  scaleIn: {
    from: { opacity: "0", transform: "scale(0.96)" },
    to: { opacity: "1", transform: "scale(1)" },
  },
  // Exits for the modals (Dialog, Sheet, ConfirmDialog), the enter keyframes run backwards. Each
  // has its own name because Radix keeps a closing modal mounted only while a different animation
  // from its enter one runs on `data-state="closed"`; with none it unmounts at once (owner A4,
  // 20 December 2026: a modal that just vanished read as jarring).
  fadeOut: {
    from: { opacity: "1" },
    to: { opacity: "0" },
  },
  slideOutDown: {
    from: { opacity: "1", transform: "translateY(0)" },
    to: { opacity: "0", transform: "translateY(8px)" },
  },
  scaleOut: {
    from: { opacity: "1", transform: "scale(1)" },
    to: { opacity: "0", transform: "scale(0.96)" },
  },
  sheetDown: {
    from: { transform: "translateY(0)" },
    to: { transform: "translateY(100%)" },
  },
  sheetOutRight: {
    from: { transform: "translateX(0)" },
    to: { transform: "translateX(100%)" },
  },
  sheetOutLeft: {
    from: { transform: "translateX(0)" },
    to: { transform: "translateX(-100%)" },
  },
  // A disclosure (DisclosurePanel) growing to its content's height and back: the panel is a one-row
  // grid, so no height is measured. `--disclosure-gap` is the space its parent puts above it, taken
  // back while it is shut so nothing jumps as it mounts or leaves. Clipped only while it moves, so
  // focus rings inside are never cut at rest.
  discloseOpen: {
    from: {
      gridTemplateRows: "0fr",
      marginTop: "calc(var(--disclosure-gap, 0px) * -1)",
      opacity: "0",
      overflow: "hidden",
    },
    to: { gridTemplateRows: "1fr", marginTop: "0", opacity: "1", overflow: "hidden" },
  },
  discloseClose: {
    from: { gridTemplateRows: "1fr", marginTop: "0", opacity: "1", overflow: "hidden" },
    to: {
      gridTemplateRows: "0fr",
      marginTop: "calc(var(--disclosure-gap, 0px) * -1)",
      opacity: "0",
      overflow: "hidden",
    },
  },
  // A gentle placeholder pulse for skeletons and the navigation bar: run it with `durations.loop`
  // and `animationDirection: alternate` (a 1.6s breath), never a sweep.
  pulse: {
    from: { opacity: "1" },
    to: { opacity: "0.55" },
  },
  shimmer: {
    "0%": { backgroundPosition: "-200% 0" },
    "100%": { backgroundPosition: "200% 0" },
  },
  // E17: Demo 1 - wash behind a figure that was just saved over durations.scene
  wash: {
    "0%": { opacity: "0" },
    "20%": { opacity: "1" },
    "100%": { opacity: "0" },
  },
  // E17: Demo 3 - check-in advancing between accounts
  slideInLeft: {
    from: { opacity: "0", transform: "translateX(-24px)" },
    to: { opacity: "1", transform: "translateX(0)" },
  },
  // E17: Demo 5 - save confirmation tick draws over durations.base
  tick: {
    from: { strokeDashoffset: "24" },
    to: { strokeDashoffset: "0" },
  },
  // A chart drawing in over durations.draw (owner, 22 December 2026): a window opens over the
  // finished marks, lines from the left and bars up from the foot. The margins keep a line's
  // own thickness and a bar's edge inside the window once it is open.
  drawAcross: {
    from: { clipPath: "inset(-8px 100% -8px -8px)" },
    to: { clipPath: "inset(-8px -8px -8px -8px)" },
  },
  drawUp: {
    from: { clipPath: "inset(100% -8px -8px -8px)" },
    to: { clipPath: "inset(-8px -8px -8px -8px)" },
  },
  // The point a chart calls out, once the line has reached it.
  drawEnd: {
    "0%, 75%": { opacity: "0" },
    "100%": { opacity: "1" },
  },
  // E17: Demo 7 - illustration scene sprout grows and sun rises over durations.scene with easings.settle
  sceneGrow: {
    from: { transform: "scale(0.2)", opacity: "0" },
    to: { transform: "scale(1)", opacity: "1" },
  },
  sceneRise: {
    from: { transform: "translateY(10px)", opacity: "0" },
    to: { transform: "translateY(0)", opacity: "1" },
  },
  // G6: an orb's slow drift (OrbGroup in packages/ui), one cycle over durations.drift with
  // easings.drift on each half. Two keyframes run together on each orb: `drift` carries it across
  // (`--orb-dx`) and changes its size (`--orb-ds`, 2.5 to 5%); `driftCross` carries it up or down
  // (`--orb-dy`) a quarter cycle apart from it. Out of step like that, one axis is at full speed whenever
  // the other turns, so the orb circles an ellipse and never stops. With both axes on one
  // keyframe it moved out and back on a line and came to a full stop at each end, which read as
  // stop-start rather than a float. Transform and translate only, so it never moves layout and
  // both run on the compositor.
  drift: {
    "0%, 100%": { transform: "translate3d(0, 0, 0) scale(1)" },
    "50%": { transform: "translate3d(var(--orb-dx), 0, 0) scale(var(--orb-ds))" },
  },
  driftCross: {
    "0%, 100%": { translate: "0 0" },
    "50%": { translate: "0 var(--orb-dy)" },
  },
} as const;
