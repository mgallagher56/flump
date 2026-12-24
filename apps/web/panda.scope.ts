/**
 * Components of `@repo/ui` that only the marketing site or tests render. Panda reads every source
 * file it is pointed at, whether or not a page imports it, so without this list their styles were
 * in the stylesheet every page of the web app loads. `scripts/check-web-styles.ts` fails the build
 * if a page starts to render one: take it off the list then. Globs from `packages/ui/src`.
 */
export const NOT_IN_WEB_APP = [
  "patterns/{BreathingRoomPreview,CheckInPreview,CoachCard,DashboardPreview,DebtBorrowingPreview,PreviewFrame,SavingsPensionPreview,SectionBand,SideNav}/**",
  "primitives/{CarouselDots,CarouselStepButton,ExampleTag,SavedFigure}/**",
  "patterns/AppShell/AppShell.{styles.ts,tsx}",
  "testing/**",
];
