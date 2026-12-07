import { createElement, Fragment, useState } from "react";
import type { ComponentType, ReactElement } from "react";
import { View } from "react-native";
import { AccountGroup } from "../../components/AccountGroup";
import { accountGroupStates } from "../../components/AccountGroup/AccountGroup.states";
import { AccountRow } from "../../components/AccountRow";
import { accountRowStates } from "../../components/AccountRow/AccountRow.states";
import { AppHeader } from "../../components/AppHeader";
import { appHeaderStates } from "../../components/AppHeader/AppHeader.states";
import { AppLockSetting } from "../../components/AppLockSetting";
import { appLockSettingStates } from "../../components/AppLockSetting/AppLockSetting.states";
import { BreathingRoom } from "../../components/BreathingRoom";
import { breathingRoomStates } from "../../components/BreathingRoom/BreathingRoom.states";
import { BtlOverview } from "../../components/BtlOverview";
import { btlOverviewStates } from "../../components/BtlOverview/BtlOverview.states";
import { BudgetCategoryList } from "../../components/BudgetCategoryList";
import { budgetCategoryListStates } from "../../components/BudgetCategoryList/BudgetCategoryList.states";
import { BudgetEditor } from "../../components/BudgetEditor";
import { budgetEditorStates } from "../../components/BudgetEditor/BudgetEditor.states";
import { BudgetEntryForm } from "../../components/BudgetEntryForm";
import { budgetEntryFormStates } from "../../components/BudgetEntryForm/BudgetEntryForm.states";
import { BudgetSetupWizard } from "../../components/BudgetSetupWizard";
import { budgetSetupWizardStates } from "../../components/BudgetSetupWizard/BudgetSetupWizard.states";
import { Button } from "../../components/Button";
import { buttonStates } from "../../components/Button/Button.states";
import { Card } from "../../components/Card";
import { cardStates } from "../../components/Card/Card.states";
import { ChartFigure } from "../../components/ChartFigure";
import { chartFigureStates } from "../../components/ChartFigure/ChartFigure.states";
import { CollapsibleDrawer } from "../../components/CollapsibleDrawer";
import { collapsibleDrawerStates } from "../../components/CollapsibleDrawer/CollapsibleDrawer.states";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import type { ConfirmDialogProps } from "../../components/ConfirmDialog/ConfirmDialog";
import { confirmDialogStates } from "../../components/ConfirmDialog/ConfirmDialog.states";
import { ContributionWhatIf } from "../../components/ContributionWhatIf";
import { contributionWhatIfStates } from "../../components/ContributionWhatIf/ContributionWhatIf.states";
import { CurrencyInput } from "../../components/CurrencyInput";
import { currencyInputStates } from "../../components/CurrencyInput/CurrencyInput.states";
import { DataList } from "../../components/DataList";
import { dataListStates } from "../../components/DataList/DataList.states";
import { DateField } from "../../components/DateField";
import { dateFieldStates } from "../../components/DateField/DateField.states";
import { DebtHelpLink } from "../../components/DebtHelpLink";
import { debtHelpLinkStates } from "../../components/DebtHelpLink/DebtHelpLink.states";
import { DebtList } from "../../components/DebtList";
import { debtListStates } from "../../components/DebtList/DebtList.states";
import { DebtRowsEditor } from "../../components/DebtRowsEditor";
import { debtRowsEditorStates } from "../../components/DebtRowsEditor/DebtRowsEditor.states";
import { DocumentPicture } from "../../components/DocumentPicture";
import { documentPictureStates } from "../../components/DocumentPicture/DocumentPicture.states";
import { EmptyState } from "../../components/EmptyState";
import { emptyStateStates } from "../../components/EmptyState/EmptyState.states";
import { ErrorState } from "../../components/ErrorState";
import { errorStateStates } from "../../components/ErrorState/ErrorState.states";
import { ExportDataSection } from "../../components/ExportDataSection";
import { exportDataSectionStates } from "../../components/ExportDataSection/ExportDataSection.states";
import { FigureWorking } from "../../components/FigureWorking";
import { figureWorkingStates } from "../../components/FigureWorking/FigureWorking.states";
import { FlumpLogo } from "../../components/FlumpLogo";
import { flumpLogoStates } from "../../components/FlumpLogo/FlumpLogo.states";
import { FormField } from "../../components/FormField";
import { formFieldStates } from "../../components/FormField/FormField.states";
import { GrainLayer } from "../../components/GrainLayer";
import type { GrainLayerProps } from "../../components/GrainLayer/GrainLayer";
import { grainLayerStates } from "../../components/GrainLayer/GrainLayer.states";
import { HeroFigure } from "../../components/HeroFigure";
import { heroFigureStates } from "../../components/HeroFigure/HeroFigure.states";
import { HideAmountsSetting } from "../../components/HideAmountsSetting";
import { hideAmountsSettingStates } from "../../components/HideAmountsSetting/HideAmountsSetting.states";
import { HomeEquityLine } from "../../components/HomeEquityLine";
import { homeEquityLineStates } from "../../components/HomeEquityLine/HomeEquityLine.states";
import { HousingRoomDetails } from "../../components/HousingRoomDetails";
import { housingRoomDetailsStates } from "../../components/HousingRoomDetails/HousingRoomDetails.states";
import { Icon } from "../../components/Icon";
import { iconStates } from "../../components/Icon/Icon.states";
import { IconTile } from "../../components/IconTile";
import { iconTileStates } from "../../components/IconTile/IconTile.states";
import { InfoTip } from "../../components/InfoTip";
import { infoTipStates } from "../../components/InfoTip/InfoTip.states";
import { InlineAlert } from "../../components/InlineAlert";
import { inlineAlertStates } from "../../components/InlineAlert/InlineAlert.states";
import { KpiStrip } from "../../components/KpiStrip";
import { kpiStripStates } from "../../components/KpiStrip/KpiStrip.states";
import { ListRow } from "../../components/ListRow";
import { listRowStates } from "../../components/ListRow/ListRow.states";
import { McpSetupSteps } from "../../components/McpSetupSteps";
import { mcpSetupStepsStates } from "../../components/McpSetupSteps/McpSetupSteps.states";
import { McpTokenBanner } from "../../components/McpTokenBanner";
import { mcpTokenBannerStates } from "../../components/McpTokenBanner/McpTokenBanner.states";
import { McpTokenForm } from "../../components/McpTokenForm";
import { mcpTokenFormStates } from "../../components/McpTokenForm/McpTokenForm.states";
import { McpTokenList } from "../../components/McpTokenList";
import { mcpTokenListStates } from "../../components/McpTokenList/McpTokenList.states";
import { Money } from "../../components/Money";
import { moneyStates } from "../../components/Money/Money.states";
import { MoneyHelperGuidance } from "../../components/MoneyHelperGuidance";
import { moneyHelperGuidanceStates } from "../../components/MoneyHelperGuidance/MoneyHelperGuidance.states";
import { MortgageDetails } from "../../components/MortgageDetails";
import { mortgageDetailsStates } from "../../components/MortgageDetails/MortgageDetails.states";
import { MortgageEstimateTools } from "../../components/MortgageEstimateTools";
import { mortgageEstimateToolsStates } from "../../components/MortgageEstimateTools/MortgageEstimateTools.states";
import { MortgageWhatIf } from "../../components/MortgageWhatIf";
import { mortgageWhatIfStates } from "../../components/MortgageWhatIf/MortgageWhatIf.states";
import { MtdNotice } from "../../components/MtdNotice";
import { mtdNoticeStates } from "../../components/MtdNotice/MtdNotice.states";
import { NetWorthBasisLine } from "../../components/NetWorthBasisLine";
import { netWorthBasisLineStates } from "../../components/NetWorthBasisLine/NetWorthBasisLine.states";
import { NetWorthTrendBars } from "../../components/NetWorthTrendBars";
import { netWorthTrendBarsStates } from "../../components/NetWorthTrendBars/NetWorthTrendBars.states";
import { OnboardingLiveSummary } from "../../components/OnboardingLiveSummary";
import { onboardingLiveSummaryStates } from "../../components/OnboardingLiveSummary/OnboardingLiveSummary.states";
import { OnboardingStepper } from "../../components/OnboardingStepper";
import { onboardingStepperStates } from "../../components/OnboardingStepper/OnboardingStepper.states";
import { OptionList } from "../../components/OptionList";
import type { OptionListProps } from "../../components/OptionList/OptionList";
import { optionListStates } from "../../components/OptionList/OptionList.states";
import { OrbGroup } from "../../components/OrbGroup";
import type { OrbGroupProps } from "../../components/OrbGroup/OrbGroup";
import { orbGroupStates } from "../../components/OrbGroup/OrbGroup.states";
import { ORB_GROUP_BOX } from "../../components/OrbGroup/OrbGroup.styles";
import { PauseMotionButton } from "../../components/PauseMotionButton";
import { pauseMotionButtonStates } from "../../components/PauseMotionButton/PauseMotionButton.states";
import { PayDetailsForm } from "../../components/PayDetailsForm";
import { payDetailsFormStates } from "../../components/PayDetailsForm/PayDetailsForm.states";
import { PayExtraTool } from "../../components/PayExtraTool";
import { payExtraToolStates } from "../../components/PayExtraTool/PayExtraTool.states";
import { PaymentDates } from "../../components/PaymentDates";
import { paymentDatesStates } from "../../components/PaymentDates/PaymentDates.states";
import { PayRiseTool } from "../../components/PayRiseTool";
import { payRiseToolStates } from "../../components/PayRiseTool/PayRiseTool.states";
import { PensionDetails } from "../../components/PensionDetails";
import { pensionDetailsStates } from "../../components/PensionDetails/PensionDetails.states";
import { PensionRules } from "../../components/PensionRules";
import { pensionRulesStates } from "../../components/PensionRules/PensionRules.states";
import { PercentInput } from "../../components/PercentInput";
import { percentInputStates } from "../../components/PercentInput/PercentInput.states";
import { PhraseConfirm } from "../../components/PhraseConfirm";
import { phraseConfirmStates } from "../../components/PhraseConfirm/PhraseConfirm.states";
import { PictureScene } from "../../components/PictureScene";
import { pictureSceneStates } from "../../components/PictureScene/PictureScene.states";
import { PotList } from "../../components/PotList";
import { potListStates } from "../../components/PotList/PotList.states";
import { Pressable } from "../../components/Pressable";
import { pressableStates } from "../../components/Pressable/Pressable.states";
import { ProgressRing } from "../../components/ProgressRing";
import { progressRingStates } from "../../components/ProgressRing/ProgressRing.states";
import { ProjectionNotice } from "../../components/ProjectionNotice";
import { projectionNoticeStates } from "../../components/ProjectionNotice/ProjectionNotice.states";
import { QuickBalanceUpdate } from "../../components/QuickBalanceUpdate";
import { quickBalanceUpdateStates } from "../../components/QuickBalanceUpdate/QuickBalanceUpdate.states";
import { RateChangeTool } from "../../components/RateChangeTool";
import { rateChangeToolStates } from "../../components/RateChangeTool/RateChangeTool.states";
import { RecordedReturns } from "../../components/RecordedReturns";
import { recordedReturnsStates } from "../../components/RecordedReturns/RecordedReturns.states";
import { RetirementPlanForm } from "../../components/RetirementPlanForm";
import { retirementPlanFormStates } from "../../components/RetirementPlanForm/RetirementPlanForm.states";
import { RetirementPotChart } from "../../components/RetirementPotChart";
import { retirementPotChartStates } from "../../components/RetirementPotChart/RetirementPotChart.states";
import { RetirementWhatIf } from "../../components/RetirementWhatIf";
import { retirementWhatIfStates } from "../../components/RetirementWhatIf/RetirementWhatIf.states";
import { RetirementYearList } from "../../components/RetirementYearList";
import { retirementYearListStates } from "../../components/RetirementYearList/RetirementYearList.states";
import { RulesDrawer } from "../../components/RulesDrawer";
import { rulesDrawerStates } from "../../components/RulesDrawer/RulesDrawer.states";
import { SavedFiguresFrame } from "../../components/SavedFiguresFrame";
import { savedFiguresFrameStates } from "../../components/SavedFiguresFrame/SavedFiguresFrame.states";
import { SavingsList } from "../../components/SavingsList";
import { savingsListStates } from "../../components/SavingsList/SavingsList.states";
import { SavingsWhatIf } from "../../components/SavingsWhatIf";
import { savingsWhatIfStates } from "../../components/SavingsWhatIf/SavingsWhatIf.states";
import { ScenarioZone } from "../../components/ScenarioZone";
import { scenarioZoneStates } from "../../components/ScenarioZone/ScenarioZone.states";
import { Screen } from "../../components/Screen";
import { screenStates } from "../../components/Screen/Screen.states";
import { SectionHeader } from "../../components/SectionHeader";
import { sectionHeaderStates } from "../../components/SectionHeader/SectionHeader.states";
import { SelectField } from "../../components/SelectField";
import type { SelectFieldProps } from "../../components/SelectField/SelectField";
import { selectFieldStates } from "../../components/SelectField/SelectField.states";
import { SetupChecklist } from "../../components/SetupChecklist";
import { setupChecklistStates } from "../../components/SetupChecklist/SetupChecklist.states";
import { SheetModal } from "../../components/SheetModal";
import type { SheetModalProps } from "../../components/SheetModal/SheetModal";
import { sheetModalStates } from "../../components/SheetModal/SheetModal.states";
import { SignedOutAccountPrompt } from "../../components/SignedOutAccountPrompt";
import { signedOutAccountPromptStates } from "../../components/SignedOutAccountPrompt/SignedOutAccountPrompt.states";
import { Skeleton } from "../../components/Skeleton";
import { skeletonStates } from "../../components/Skeleton/Skeleton.states";
import { StampDutyEstimate } from "../../components/StampDutyEstimate";
import { stampDutyEstimateStates } from "../../components/StampDutyEstimate/StampDutyEstimate.states";
import { StatusBadge } from "../../components/StatusBadge";
import { statusBadgeStates } from "../../components/StatusBadge/StatusBadge.states";
import { Switch } from "../../components/Switch";
import { switchStates } from "../../components/Switch/Switch.states";
import { TabBar } from "../../components/TabBar";
import { tabBarStates } from "../../components/TabBar/TabBar.states";
import { TaxRatesStatusBanner } from "../../components/TaxRatesStatusBanner";
import { taxRatesStatusBannerStates } from "../../components/TaxRatesStatusBanner/TaxRatesStatusBanner.states";
import { TaxRecordForm } from "../../components/TaxRecordForm";
import { taxRecordFormStates } from "../../components/TaxRecordForm/TaxRecordForm.states";
import { TaxRecordList } from "../../components/TaxRecordList";
import { taxRecordListStates } from "../../components/TaxRecordList/TaxRecordList.states";
import { TaxWorkings } from "../../components/TaxWorkings";
import { taxWorkingsStates } from "../../components/TaxWorkings/TaxWorkings.states";
import { Text } from "../../components/Text";
import { textStates } from "../../components/Text/Text.states";
import { TextField } from "../../components/TextField";
import { textFieldStates } from "../../components/TextField/TextField.states";
import { ThemeCycleButton } from "../../components/ThemeCycleButton";
import { themeCycleButtonStates } from "../../components/ThemeCycleButton/ThemeCycleButton.states";
import { Toast } from "../../components/Toast";
import { toastStates } from "../../components/Toast/Toast.states";
import { TokenGradient } from "../../components/TokenGradient";
import type { TokenGradientProps } from "../../components/TokenGradient/TokenGradient";
import { tokenGradientStates } from "../../components/TokenGradient/TokenGradient.states";
import { ToolInputs } from "../../components/ToolInputs";
import { toolInputsStates } from "../../components/ToolInputs/ToolInputs.states";
import { ToolList } from "../../components/ToolList";
import { toolListStates } from "../../components/ToolList/ToolList.states";
import { ToolOutcome } from "../../components/ToolOutcome";
import { toolOutcomeStates } from "../../components/ToolOutcome/ToolOutcome.states";
import { WholeNumberInput } from "../../components/WholeNumberInput";
import { wholeNumberInputStates } from "../../components/WholeNumberInput/WholeNumberInput.states";
import { useTheme } from "../../theme/ThemeProvider";

interface GalleryState {
  readonly name: string;
  readonly render: () => ReactElement;
}

export interface GalleryEntry {
  readonly component: string;
  readonly states: ReadonlyArray<GalleryState>;
}

function entry<P extends object>(
  component: string,
  Component: ComponentType<P>,
  states: Record<string, P>,
): GalleryEntry {
  return {
    component,
    states: Object.entries(states).map(([name, props]) => ({
      name,
      render: () => createElement(Component, props),
    })),
  };
}

/**
 * The dialog is the platform's alert, so the gallery shows a button that opens it rather than
 * opening one alert per panel on arrival.
 */
function ConfirmDialogPreview(props: ConfirmDialogProps) {
  const [open, setOpen] = useState(false);
  return createElement(
    Fragment,
    null,
    createElement(Button, {
      label: `Open: ${props.confirmLabel}`,
      variant: "secondary",
      onPress: () => setOpen(true),
    }),
    createElement(ConfirmDialog, {
      ...props,
      visible: open,
      onConfirm: () => setOpen(false),
      onCancel: () => setOpen(false),
    }),
  );
}

/** A sheet covers the whole screen, so the gallery shows a button that opens it and one to close it. */
function SheetModalPreview(props: SheetModalProps) {
  const [open, setOpen] = useState(false);
  return createElement(
    Fragment,
    null,
    createElement(Button, {
      label: "Open the sheet",
      variant: "secondary",
      onPress: () => setOpen(true),
    }),
    createElement(
      SheetModal,
      { ...props, visible: open, onRequestClose: () => setOpen(false) },
      props.children,
      createElement(Button, { label: "Close", onPress: () => setOpen(false) }),
    ),
  );
}

/** The grain fills its parent, so the gallery gives it a card-sized box on the card surface. */
function GrainLayerPreview(props: GrainLayerProps) {
  const theme = useTheme();
  return createElement(
    View,
    {
      style: {
        alignSelf: "stretch",
        height: theme.spacing["32"],
        borderRadius: theme.radii.panel,
        backgroundColor: theme.colors["surface.card"],
        overflow: "hidden",
      },
    },
    createElement(GrainLayer, props),
  );
}

/** The gradient fills its parent, so the gallery gives it a pill-sized box on the primary fill. */
function TokenGradientPreview(props: TokenGradientProps) {
  const theme = useTheme();
  return createElement(
    View,
    {
      style: {
        alignSelf: "flex-start",
        width: theme.sizes["control.lg"] * 3,
        height: theme.sizes["control.lg"],
        borderRadius: props.borderRadius,
        backgroundColor: theme.colors["primary.solid"],
      },
    },
    createElement(TokenGradient, props),
  );
}

/** The orbs sit absolutely in a box the size of web's phone group, so the gallery shows them. */
function OrbGroupPreview(props: OrbGroupProps) {
  const theme = useTheme();
  return createElement(
    View,
    {
      style: {
        width: ORB_GROUP_BOX.width,
        height: ORB_GROUP_BOX.height,
        margin: theme.spacing["2"],
      },
    },
    createElement(OrbGroup, props),
  );
}

/** Every component in `src/components`, with every named state from its `X.states.ts`. */
export const GALLERY: ReadonlyArray<GalleryEntry> = [
  entry("Text", Text, textStates),
  entry("Pressable", Pressable, pressableStates),
  entry("Button", Button, buttonStates),
  entry("Card", Card, cardStates),
  entry("Screen", Screen, screenStates),
  entry("FlumpLogo", FlumpLogo, flumpLogoStates),
  entry("InlineAlert", InlineAlert, inlineAlertStates),
  entry("SavedFiguresFrame", SavedFiguresFrame, savedFiguresFrameStates),
  entry("ErrorState", ErrorState, errorStateStates),
  entry("ConfirmDialog", ConfirmDialogPreview, confirmDialogStates),
  entry("Money", Money, moneyStates),
  entry("StatusBadge", StatusBadge, statusBadgeStates),
  entry("Skeleton", Skeleton, skeletonStates),
  entry("GrainLayer", GrainLayerPreview, grainLayerStates),
  entry("TokenGradient", TokenGradientPreview, tokenGradientStates),
  entry("HeroFigure", HeroFigure, heroFigureStates),
  entry("NetWorthTrendBars", NetWorthTrendBars, netWorthTrendBarsStates),
  entry("NetWorthBasisLine", NetWorthBasisLine, netWorthBasisLineStates),
  entry("KpiStrip", KpiStrip, kpiStripStates),
  entry("TaxRatesStatusBanner", TaxRatesStatusBanner, taxRatesStatusBannerStates),
  entry("CurrencyInput", CurrencyInput, currencyInputStates),
  entry("FormField", FormField, formFieldStates),
  entry("Toast", Toast, toastStates),
  entry("Icon", Icon, iconStates),
  entry("InfoTip", InfoTip, infoTipStates),
  entry("FigureWorking", FigureWorking, figureWorkingStates),
  entry("TabBar", TabBar, tabBarStates),
  entry("AppHeader", AppHeader, appHeaderStates),
  entry("OrbGroup", OrbGroupPreview, orbGroupStates),
  entry("ListRow", ListRow, listRowStates),
  entry("IconTile", IconTile, iconTileStates),
  entry("EmptyState", EmptyState, emptyStateStates),
  entry("DocumentPicture", DocumentPicture, documentPictureStates),
  entry("PictureScene", PictureScene, pictureSceneStates),
  entry("AccountRow", AccountRow, accountRowStates),
  entry("AccountGroup", AccountGroup, accountGroupStates),
  entry("SectionHeader", SectionHeader, sectionHeaderStates),
  entry("DataList", DataList, dataListStates),
  entry("ChartFigure", ChartFigure, chartFigureStates),
  entry("CollapsibleDrawer", CollapsibleDrawer, collapsibleDrawerStates),
  entry("Switch", Switch, switchStates),
  entry("OptionList", OptionList as ComponentType<OptionListProps<string>>, optionListStates),
  entry("TextField", TextField, textFieldStates),
  entry("ThemeCycleButton", ThemeCycleButton, themeCycleButtonStates),
  entry("PauseMotionButton", PauseMotionButton, pauseMotionButtonStates),
  entry("ExportDataSection", ExportDataSection, exportDataSectionStates),
  entry("PhraseConfirm", PhraseConfirm, phraseConfirmStates),
  entry("AppLockSetting", AppLockSetting, appLockSettingStates),
  entry("HideAmountsSetting", HideAmountsSetting, hideAmountsSettingStates),
  entry("PercentInput", PercentInput, percentInputStates),
  entry("WholeNumberInput", WholeNumberInput, wholeNumberInputStates),
  entry("DateField", DateField, dateFieldStates),
  entry("SelectField", SelectField as ComponentType<SelectFieldProps<string>>, selectFieldStates),
  entry("QuickBalanceUpdate", QuickBalanceUpdate, quickBalanceUpdateStates),
  entry("ProjectionNotice", ProjectionNotice, projectionNoticeStates),
  entry("ScenarioZone", ScenarioZone, scenarioZoneStates),
  entry("DebtHelpLink", DebtHelpLink, debtHelpLinkStates),
  entry("BudgetCategoryList", BudgetCategoryList, budgetCategoryListStates),
  entry("BreathingRoom", BreathingRoom, breathingRoomStates),
  entry("BudgetEntryForm", BudgetEntryForm, budgetEntryFormStates),
  entry("BudgetEditor", BudgetEditor, budgetEditorStates),
  entry("DebtList", DebtList, debtListStates),
  entry("PayExtraTool", PayExtraTool, payExtraToolStates),
  entry("MortgageDetails", MortgageDetails, mortgageDetailsStates),
  entry("BtlOverview", BtlOverview, btlOverviewStates),
  entry("MortgageWhatIf", MortgageWhatIf, mortgageWhatIfStates),
  entry("HousingRoomDetails", HousingRoomDetails, housingRoomDetailsStates),
  entry("MortgageEstimateTools", MortgageEstimateTools, mortgageEstimateToolsStates),
  entry("RateChangeTool", RateChangeTool, rateChangeToolStates),
  entry("StampDutyEstimate", StampDutyEstimate, stampDutyEstimateStates),
  entry("PayRiseTool", PayRiseTool, payRiseToolStates),
  entry("PayDetailsForm", PayDetailsForm, payDetailsFormStates),
  entry("SavingsList", SavingsList, savingsListStates),
  entry("RecordedReturns", RecordedReturns, recordedReturnsStates),
  entry("SavingsWhatIf", SavingsWhatIf, savingsWhatIfStates),
  entry("PotList", PotList, potListStates),
  entry("PensionDetails", PensionDetails, pensionDetailsStates),
  entry("PensionRules", PensionRules, pensionRulesStates),
  entry("ContributionWhatIf", ContributionWhatIf, contributionWhatIfStates),
  entry("RetirementWhatIf", RetirementWhatIf, retirementWhatIfStates),
  entry("RetirementPlanForm", RetirementPlanForm, retirementPlanFormStates),
  entry("RetirementPotChart", RetirementPotChart, retirementPotChartStates),
  entry("RetirementYearList", RetirementYearList, retirementYearListStates),
  entry("RulesDrawer", RulesDrawer, rulesDrawerStates),
  entry("MoneyHelperGuidance", MoneyHelperGuidance, moneyHelperGuidanceStates),
  entry("TaxWorkings", TaxWorkings, taxWorkingsStates),
  entry("PaymentDates", PaymentDates, paymentDatesStates),
  entry("MtdNotice", MtdNotice, mtdNoticeStates),
  entry("TaxRecordList", TaxRecordList, taxRecordListStates),
  entry("TaxRecordForm", TaxRecordForm, taxRecordFormStates),
  entry("ToolList", ToolList, toolListStates),
  entry("ToolOutcome", ToolOutcome, toolOutcomeStates),
  entry("ToolInputs", ToolInputs, toolInputsStates),
  entry("DebtRowsEditor", DebtRowsEditor, debtRowsEditorStates),
  entry("SignedOutAccountPrompt", SignedOutAccountPrompt, signedOutAccountPromptStates),
  entry("McpTokenBanner", McpTokenBanner, mcpTokenBannerStates),
  entry("McpTokenForm", McpTokenForm, mcpTokenFormStates),
  entry("McpTokenList", McpTokenList, mcpTokenListStates),
  entry("McpSetupSteps", McpSetupSteps, mcpSetupStepsStates),
  entry("ProgressRing", ProgressRing, progressRingStates),
  entry("HomeEquityLine", HomeEquityLine, homeEquityLineStates),
  entry("OnboardingLiveSummary", OnboardingLiveSummary, onboardingLiveSummaryStates),
  entry("OnboardingStepper", OnboardingStepper, onboardingStepperStates),
  entry("SetupChecklist", SetupChecklist, setupChecklistStates),
  entry("SheetModal", SheetModalPreview, sheetModalStates),
  entry("BudgetSetupWizard", BudgetSetupWizard, budgetSetupWizardStates),
];
