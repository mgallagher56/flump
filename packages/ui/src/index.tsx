export * from "../styled-system/css";
// oxlint-disable-next-line import/export -- the VisuallyHidden primitive below deliberately replaces the Panda pattern of that name.
export * from "../styled-system/jsx";
export * from "../styled-system/patterns";
// Calculators
export * from "./calculators/index.js";
// Hooks and chart helpers
export * from "./charts";
// Foundations
export * from "./foundations/ColorPalette";
export * from "./foundations/SpacingAndRadii";
export * from "./foundations/TypographyScale";
export * from "./hooks";
export * from "./patterns/AppShell";
export * from "./patterns/BreathingRoomPreview";
export * from "./patterns/ChartFigure";
export * from "./patterns/ChartLegend";
export * from "./patterns/ChartTooltipContent";
export * from "./patterns/CheckInPreview";
export * from "./patterns/CoachCard";
export * from "./patterns/CollapsibleSection";
export * from "./patterns/ConfirmDialog";
export * from "./patterns/DashboardPreview";
export * from "./patterns/DebtBorrowingPreview";
export * from "./patterns/DebtHelpLink";
export * from "./patterns/EmptyState";
export * from "./patterns/HeroFigure";
export * from "./patterns/HomeLogo";
// Financial Patterns
export * from "./patterns/KpiStrip";
export * from "./patterns/MarginalRateChart";
export * from "./patterns/MobileBottomBar";
export * from "./patterns/MoneyHelperGuidance";
export * from "./patterns/NavDrawer";
export * from "./patterns/OrbGroup";
export * from "./patterns/PageHeader";
export * from "./patterns/PageSection";
export * from "./patterns/PreviewFrame";
export * from "./patterns/ProjectionNotice";
export * from "./patterns/ResultBlock";
export * from "./patterns/SavingsPensionPreview";
export * from "./patterns/ScenarioZone";
export * from "./patterns/SectionBand";
export * from "./patterns/SectionHeader";
export * from "./patterns/SideNav";
export * from "./patterns/SimulatorSplitLayout";
export * from "./patterns/SiteFooter";
export * from "./patterns/StoragePreference";
export * from "./patterns/TakeHomeDeltaPanel";
export * from "./patterns/TaxRatesStatusBanner";
export * from "./patterns/ThemeToggle";
export * from "./patterns/TopBar";
// Primitives
export * from "./primitives/Button";
export * from "./primitives/Card";
export * from "./primitives/CarouselDots";
export * from "./primitives/CarouselStepButton";
export * from "./primitives/Checkbox";
export * from "./primitives/CollapsibleDrawer";
export * from "./primitives/CurrencyInput";
export * from "./primitives/DataList";
export * from "./primitives/DatePicker";
export * from "./primitives/Dialog";
export * from "./primitives/DocumentIllustration";
export * from "./primitives/ExampleTag";
export * from "./primitives/FigureWorking";
export * from "./primitives/FigureWorkingGroup";
export * from "./primitives/FlumpLogo";
export * from "./primitives/FormField";
export * from "./primitives/Heading";
export * from "./primitives/Icon";
export * from "./primitives/IconTile";
export * from "./primitives/Illustration";
export * from "./primitives/InfoTip";
export * from "./primitives/InlineAlert";
export * from "./primitives/KpiCard";
export { LiveRegion, type LiveRegionProps } from "./primitives/LiveRegion";
export * from "./primitives/Menu";
export * from "./primitives/Money";
export * from "./primitives/OrbImage";
export * from "./primitives/PendingReveal";
export * from "./primitives/PercentInput";
export * from "./primitives/Popover";
export * from "./primitives/ProgressBar";
export * from "./primitives/ProgressRing";
export * from "./primitives/RadioCardGroup";
export * from "./primitives/SavedFigure";
export * from "./primitives/Select";
export * from "./primitives/Sheet";
export * from "./primitives/Skeleton";
export * from "./primitives/SliderField";
export * from "./primitives/StatusBadge";
export * from "./primitives/Stepper";
export * from "./primitives/Switch";
export * from "./primitives/Table";
export * from "./primitives/TableToolbar";
export * from "./primitives/Tabs";
export * from "./primitives/Text";
export * from "./primitives/TextInput";
export * from "./primitives/Toast";
export * from "./primitives/Tooltip";
// Explicit names shadow Panda's generated visually-hidden JSX pattern (star-export ambiguity).
export { VisuallyHidden, type VisuallyHiddenProps } from "./primitives/VisuallyHidden";
export * from "./primitives/WholeNumberInput";
// Page building blocks (E16 P12, P13). The templates themselves stay Storybook-only.
export {
  PageBody,
  type PageBodyProps,
  PageSkeleton,
  type PageSkeletonProps,
} from "./templates/PageTemplates";

// Page-rules test helpers are not exported here: import them from "@repo/ui/testing".

// Short dates ("31 Jan 2028", "Jan 2027") with hand-built three-letter months (copy guide 4.3).
// The web app does not depend on `@flump/format` directly, so it takes them from here.
export { formatDate, formatMonthYear, ordinalDay } from "@flump/format";
// Export Tokens
export * from "./tokens";
