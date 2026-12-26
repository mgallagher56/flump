export * from "../styled-system/css";
// oxlint-disable-next-line import/export -- the VisuallyHidden primitive below deliberately replaces the Panda pattern of that name.
export * from "../styled-system/jsx";
export * from "../styled-system/patterns";
// Calculators
export * from "./calculators/index.js";
// Hooks and chart helpers
export * from "./analytics/umami";
export * from "./charts/axisDefaults";
export * from "./charts/capSeriesWithOther";
export * from "./charts/chartColor";
export * from "./charts/chartCursor";
export * from "./charts/chartInk";
export * from "./charts/chartRules";
export { formatAxisCurrency, type FormatAxisCurrencyOptions } from "@flump/format";
// Foundations
export * from "./foundations/ColorPalette/ColorPalette";
export * from "./foundations/ColorPalette/ColorPalette.styles";
export * from "./foundations/SpacingAndRadii/SpacingAndRadii";
export * from "./foundations/SpacingAndRadii/SpacingAndRadii.styles";
export * from "./foundations/TypographyScale/TypographyScale";
export * from "./foundations/TypographyScale/TypographyScale.styles";
export * from "./hooks/marketingTiming";
export * from "./hooks/useAmbientMotion";
export * from "./hooks/useCarriedFigure";
export * from "./hooks/useChangeover";
export * from "./hooks/useDelayedPending";
export { SECTION_OPEN_STORAGE_KEY } from "./hooks/optionalStorage";
export * from "./hooks/useDrawOnce";
export * from "./hooks/useEventListener";
export * from "./hooks/useFocusWhen";
export * from "./hooks/useFollowed";
export * from "./hooks/useHydrated";
export * from "./hooks/useMovingFigure";
export * from "./hooks/usePageArrival";
export * from "./hooks/usePointerLight";
export * from "./hooks/usePrefersReducedMotion";
export * from "./hooks/useRememberedOpen";
export * from "./hooks/useSaveConfirmation";
export * from "./hooks/useSavedFigureChange";
export * from "./hooks/useScenePower";
export * from "./hooks/useSceneSettle";
export * from "./hooks/useSetupProgressOnce";
export * from "./hooks/useSlidingMarker";
export * from "./hooks/useStepTransition";
export * from "./hooks/useTableFilter";
export * from "./hooks/useTableSort";
export * from "./hooks/useThemePreference";
export * from "./hooks/useTiltLight";
export * from "./patterns/AppShell/AppNav.types";
export * from "./patterns/AppShell/AppShell";
export * from "./patterns/AppShell/AppShell.styles";
export * from "./patterns/AreaTabs/AreaTabs";
export * from "./patterns/AreaTabs/AreaTabs.styles";
export * from "./patterns/BreathingRoomPreview/BreathingRoomPreview";
export * from "./patterns/BreathingRoomPreview/BreathingRoomPreview.wording";
export * from "./patterns/ChartFigure/ChartFigure";
export * from "./patterns/ChartFigure/ChartFigure.styles";
export * from "./patterns/ChartLegend/ChartLegend";
export * from "./patterns/ChartLegend/ChartLegend.styles";
export * from "./patterns/ChartTooltipContent/ChartTooltipContent";
export * from "./patterns/ChartTooltipContent/ChartTooltipContent.styles";
export * from "./patterns/CheckInPreview/CheckInPreview";
export * from "./patterns/CoachCard/CoachCard";
export * from "./patterns/CoachCard/CoachCard.styles";
export * from "./patterns/CollapsibleSection/CollapsibleSection";
export * from "./patterns/CollapsibleSection/CollapsibleSection.styles";
export * from "./patterns/ConfirmDialog/ConfirmDialog";
export * from "./patterns/ColourPicker/ColourPicker";
export * from "./patterns/DashboardPreview/DashboardPreview";
export * from "./patterns/DebtBorrowingPreview/DebtBorrowingPreview";
export * from "./patterns/DebtHelpLink/DebtHelpLink";
export * from "./patterns/DebtHelpLink/DebtHelpLink.styles";
export * from "./patterns/EmptyState/EmptyState";
export * from "./patterns/EmptyState/EmptyState.styles";
export * from "./patterns/HeroFigure/HeroFigure";
export * from "./patterns/HeroFigure/HeroFigure.styles";
export * from "./patterns/HomeLogo/HomeLogo";
export * from "./patterns/HomeLogo/HomeLogo.styles";
// Financial Patterns
export * from "./patterns/KpiStrip/KpiStrip";
export * from "./patterns/KpiStrip/KpiStrip.styles";
export * from "./patterns/MobileBottomBar/MobileBottomBar";
export * from "./patterns/MobileBottomBar/MobileBottomBar.styles";
export * from "./patterns/MoneyHelperGuidance/MoneyHelperGuidance";
export * from "./patterns/MoneyHelperGuidance/MoneyHelperGuidance.styles";
export * from "./patterns/NavDrawer/NavDrawer";
export * from "./patterns/NavDrawer/NavDrawer.styles";
export * from "./patterns/OrbGroup/OrbGroup";
export { orbGroupGlobalCss } from "./patterns/OrbGroup/OrbGroup.styles";
export * from "./patterns/PageActions/PageActions";
export * from "./patterns/PageActions/PageActions.styles";
export * from "./patterns/PageHeader/PageHeader";
export * from "./patterns/PageHeader/PageHeader.styles";
export * from "./patterns/PageSection/PageSection";
export * from "./patterns/PageSection/PageSection.styles";
export * from "./patterns/PreviewFrame/PreviewFrame";
export * from "./patterns/ProjectionNotice/ProjectionNotice";
export * from "./patterns/ProjectionNotice/ProjectionNotice.styles";
export * from "./patterns/ResultBlock/ResultBlock";
export * from "./patterns/ResultBlock/ResultBlock.styles";
export * from "./patterns/SavingsPensionPreview/SavingsPensionPreview";
export * from "./patterns/ScenarioZone/ScenarioZone";
export * from "./patterns/ScenarioZone/ScenarioZone.styles";
export * from "./patterns/SectionBand/SectionBand";
export * from "./patterns/SectionBand/SectionBand.styles";
export * from "./patterns/SectionHeader/SectionHeader";
export * from "./patterns/SectionHeader/SectionHeader.styles";
export * from "./patterns/SideNav/SideNav";
export * from "./patterns/SideNav/SideNav.styles";
export * from "./patterns/SimulatorSplitLayout/SimulatorSplitLayout";
export * from "./patterns/SimulatorSplitLayout/SimulatorSplitLayout.styles";
export * from "./patterns/SiteFooter/SiteFooter";
export * from "./patterns/SiteFooter/SiteFooter.styles";
export * from "./patterns/TakeHomeDeltaPanel/copy";
export * from "./patterns/TakeHomeDeltaPanel/TakeHomeDeltaPanel";
export * from "./patterns/TakeHomeDeltaPanel/TakeHomeDeltaPanel.styles";
export * from "./patterns/TaxRatesStatusBanner/TaxRatesStatusBanner";
export * from "./patterns/TaxRatesStatusBanner/TaxRatesStatusBanner.styles";
export * from "./patterns/ThemeToggle/ThemeToggle";
export * from "./patterns/ThemeToggle/ThemeToggle.styles";
export * from "./patterns/TopBar/TopBar";
export * from "./patterns/TopBar/TopBar.styles";
// Primitives
export * from "./primitives/Button/Button";
export * from "./primitives/Button/Button.styles";
export * from "./primitives/Card/Card";
export * from "./primitives/Card/Card.styles";
export * from "./primitives/CarouselDots/CarouselDots";
export * from "./primitives/CarouselDots/CarouselDots.styles";
export * from "./primitives/CarouselStepButton/CarouselStepButton";
export * from "./primitives/CarouselStepButton/CarouselStepButton.styles";
export * from "./primitives/ChangingFigure/ChangingFigure";
export * from "./primitives/Checkbox/Checkbox";
export * from "./primitives/Checkbox/Checkbox.styles";
export * from "./primitives/CollapsibleDrawer/CollapsibleDrawer";
export * from "./primitives/CollapsibleDrawer/CollapsibleDrawer.styles";
export * from "./primitives/CurrencyInput/CurrencyInput";
export * from "./primitives/CurrencyInput/CurrencyInput.styles";
export {
  formatCurrencyInput,
  formatEnGbNumber,
  moneyChars,
  PERCENT_CHARS,
  parseCurrencyInput,
  parseEnGbNumber,
  roundToDecimals,
  roundToPennies,
} from "./primitives/CurrencyInput/parseCurrency";
export * from "./primitives/DataList/DataList";
export * from "./primitives/DataList/DataList.styles";
export { DatePicker, type DatePickerProps } from "./primitives/DatePicker/DatePicker";
export * from "./primitives/Dialog/Dialog";
export * from "./primitives/Dialog/DialogStandIn";
export * from "./primitives/Dialog/Dialog.styles";
export { focusWithoutJump } from "./primitives/Dialog/useDialogFocusReturn";
export * from "./primitives/DisclosurePanel/DisclosurePanel";
export * from "./primitives/DocumentIllustration/DocumentIllustration";
export * from "./primitives/DocumentIllustration/DocumentIllustration.styles";
export * from "./primitives/ExampleTag/ExampleTag";
export * from "./primitives/ExampleTag/ExampleTag.styles";
export * from "./primitives/FigureWorking/FigureWorking";
export * from "./primitives/FigureWorking/FigureWorking.styles";
export * from "./primitives/FigureWorkingGroup/FigureWorkingGroup";
export * from "./primitives/FigureWorkingGroup/FigureWorkingGroup.styles";
export * from "./primitives/FloatingPanel/FloatingPanel";
export * from "./primitives/FlumpLogo/FlumpLogo";
export { flumpLogoRecipe } from "./primitives/FlumpLogo/FlumpLogo.styles";
export * from "./primitives/FormActions/FormActions";
export * from "./primitives/FormActions/FormActions.styles";
export * from "./primitives/FormField/FormField";
export * from "./primitives/FormField/FormField.styles";
export * from "./primitives/Heading/Heading";
export * from "./primitives/Heading/Heading.styles";
export * from "./primitives/Icon/Icon";
export * from "./primitives/Icon/Icon.styles";
export * from "./primitives/IconTile/IconTile";
export * from "./primitives/IconTile/IconTile.styles";
export * from "./primitives/Illustration/Illustration";
export { DocumentShapeList } from "./primitives/Illustration/Illustration.documentShapes";
export {
  DOCUMENT_GRID_WIDTH,
  DOCUMENT_MIN_TEXT,
  DOCUMENT_MIN_WIDTH,
  DOCUMENT_SPACING,
  type DocumentInk,
  type DocumentOrbAccent,
  type DocumentPicture,
  type DocumentPiece,
  type DocumentPoint,
  type DocumentShape,
  type DocumentSurface,
  documentAppIds,
  documentDefinitions,
  documentExtraIds,
  documentInksBySurface,
  documentOrbInksByAccent,
  documentRoleTokens,
  documentSceneIds,
  documentScenes,
  EXAMPLE_TAG,
  pointOnPiece,
  tornEdgePath,
  walkDocument,
} from "./primitives/Illustration/Illustration.documents";
export {
  budgetSproutShapes,
  illustrationScenes,
  type SceneColorRole,
  type ScenePart,
  type SceneShape,
  SceneShapeList,
  sceneDefinitions,
} from "./primitives/Illustration/Illustration.scenes";
export {
  illustrationRecipe,
  sceneClasses,
} from "./primitives/Illustration/Illustration.scenes.styles";
export {
  documentClasses,
  documentOrbClasses,
  documentOrbRoleTokens,
} from "./primitives/Illustration/Illustration.styles";
export * from "./primitives/InfoTip/InfoTip";
export * from "./primitives/InfoTip/InfoTip.styles";
export * from "./primitives/InlineAlert/InlineAlert";
export * from "./primitives/InlineAlert/InlineAlert.styles";
export * from "./primitives/KpiCard/KpiCard";
export * from "./primitives/KpiCard/KpiCard.styles";
export { LiveRegion, type LiveRegionProps } from "./primitives/LiveRegion/LiveRegion";
export * from "./primitives/Menu/Menu";
export * from "./primitives/Menu/Menu.styles";
export * from "./primitives/Money/Money";
export * from "./primitives/Money/Money.styles";
export * from "./primitives/OrbImage/OrbImage";
export { orbImageGlobalCss } from "./primitives/OrbImage/OrbImage.styles";
export * from "./primitives/PendingReveal/PendingReveal";
export * from "./primitives/PendingReveal/PendingReveal.styles";
export * from "./primitives/PercentInput/PercentInput";
export * from "./primitives/PercentInput/PercentInput.styles";
export * from "./primitives/Popover/Popover";
export * from "./primitives/Popover/Popover.styles";
export * from "./primitives/ProgressBar/ProgressBar";
export * from "./primitives/ProgressBar/ProgressBar.styles";
export * from "./primitives/ProgressRing/ProgressRing";
export * from "./primitives/ProgressRing/ProgressRing.styles";
export * from "./primitives/RadioCardGroup/RadioCardGroup";
export * from "./primitives/RadioCardGroup/RadioCardGroup.styles";
export * from "./primitives/SavedFigure/SavedFigure";
export * from "./primitives/SavedFigure/SavedFigure.styles";
export * from "./primitives/SegmentedControl/SegmentedControl";
export * from "./primitives/SegmentedControl/SegmentedControl.styles";
export * from "./primitives/Select/Select";
export * from "./primitives/Select/Select.styles";
export * from "./primitives/Sheet/Sheet";
export * from "./primitives/Sheet/Sheet.styles";
export * from "./primitives/Skeleton/Skeleton";
export * from "./primitives/Skeleton/Skeleton.styles";
export * from "./primitives/SliderField/SliderField";
export * from "./primitives/SliderField/SliderField.styles";
export * from "./primitives/StatusBadge/StatusBadge";
export * from "./primitives/StatusBadge/StatusBadge.styles";
export * from "./primitives/Stepper/Stepper";
export * from "./primitives/Stepper/Stepper.styles";
export * from "./primitives/Switch/Switch";
export * from "./primitives/Switch/Switch.styles";
export * from "./primitives/Table/Table";
export * from "./primitives/Table/Table.styles";
export * from "./primitives/TableToolbar/TableToolbar";
export * from "./primitives/TableToolbar/TableToolbar.styles";
export * from "./primitives/Tabs/Tabs";
export * from "./primitives/Tabs/Tabs.styles";
export * from "./primitives/Text/Text";
export * from "./primitives/Text/Text.styles";
export * from "./primitives/TextInput/TextInput";
export * from "./primitives/TextInput/TextInput.styles";
export * from "./primitives/Toast/Toast";
export * from "./primitives/Toast/Toast.styles";
export * from "./primitives/Tooltip/Tooltip";
export * from "./primitives/Tooltip/Tooltip.styles";
// Explicit names shadow Panda's generated visually-hidden JSX pattern (star-export ambiguity).
export {
  VisuallyHidden,
  type VisuallyHiddenProps,
} from "./primitives/VisuallyHidden/VisuallyHidden";
export * from "./primitives/DecimalInput/DecimalInput";
export * from "./primitives/DecimalInput/DecimalInput.styles";
export * from "./primitives/WholeNumberInput/WholeNumberInput";
export * from "./primitives/WholeNumberInput/WholeNumberInput.styles";
// Page building blocks (E16 P12, P13). The templates themselves stay Storybook-only.
export {
  PageBody,
  type PageBodyProps,
  PageSkeleton,
  type PageSkeletonProps,
} from "./templates/PageTemplates/PageTemplates";

// Page-rules test helpers are not exported here: import them from "@repo/ui/testing".

// Short dates ("31 Jan 2028", "Jan 2027") with hand-built three-letter months (copy guide 4.3).
// Re-exported so a page takes its dates and its components from one place.
export { formatDate, formatMonthYear, ordinalDay } from "@flump/format";
// Export Tokens
export * from "@flump/tokens";
