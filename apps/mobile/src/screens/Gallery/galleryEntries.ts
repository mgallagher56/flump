import { createElement, Fragment, useState } from "react";
import type { ComponentType, ReactElement } from "react";
import { ScrollView, View } from "react-native";
import { AccountGroup } from "../../components/AccountGroup/AccountGroup";
import { accountGroupStates } from "../../components/AccountGroup/AccountGroup.states";
import { AccountLineChart } from "../../components/AccountLineChart/AccountLineChart";
import { accountLineChartStates } from "../../components/AccountLineChart/AccountLineChart.states";
import { AccountLinkNotice } from "../../components/AccountLinkNotice/AccountLinkNotice";
import { accountLinkNoticeStates } from "../../components/AccountLinkNotice/AccountLinkNotice.states";
import { AccountRow } from "../../components/AccountRow/AccountRow";
import { accountRowStates } from "../../components/AccountRow/AccountRow.states";
import { AddCardList } from "../../components/AddCardList/AddCardList";
import { addCardListStates } from "../../components/AddCardList/AddCardList.states";
import { AddCategoryForm } from "../../components/AddCategoryForm/AddCategoryForm";
import { addCategoryFormStates } from "../../components/AddCategoryForm/AddCategoryForm.states";
import { AddChartList } from "../../components/AddChartList/AddChartList";
import { addChartListStates } from "../../components/AddChartList/AddChartList.states";
import { AiAnswersSetting } from "../../components/AiAnswersSetting/AiAnswersSetting";
import { aiAnswersSettingStates } from "../../components/AiAnswersSetting/AiAnswersSetting.states";
import { AiAppList } from "../../components/AiAppList/AiAppList";
import { aiAppListStates } from "../../components/AiAppList/AiAppList.states";
import { AiAppSetup } from "../../components/AiAppSetup/AiAppSetup";
import { aiAppSetupStates } from "../../components/AiAppSetup/AiAppSetup.states";
import { AiConnectSteps } from "../../components/AiConnectSteps/AiConnectSteps";
import { aiConnectStepsStates } from "../../components/AiConnectSteps/AiConnectSteps.states";
import { AiDataAccessSection } from "../../components/AiDataAccessSection/AiDataAccessSection";
import { aiDataAccessSectionStates } from "../../components/AiDataAccessSection/AiDataAccessSection.states";
import { AiDataTiles } from "../../components/AiDataTiles/AiDataTiles";
import { aiDataTilesStates } from "../../components/AiDataTiles/AiDataTiles.states";
import { AiMessageCard } from "../../components/AiMessageCard/AiMessageCard";
import { aiMessageCardStates } from "../../components/AiMessageCard/AiMessageCard.states";
import { AiRoutePicture } from "../../components/AiRoutePicture/AiRoutePicture";
import { aiRoutePictureStates } from "../../components/AiRoutePicture/AiRoutePicture.states";
import { AiSetUpOffer } from "../../components/AiSetUpOffer/AiSetUpOffer";
import { aiSetUpOfferStates } from "../../components/AiSetUpOffer/AiSetUpOffer.states";
import { AllowanceComparison } from "../../components/AllowanceComparison/AllowanceComparison";
import { allowanceComparisonStates } from "../../components/AllowanceComparison/AllowanceComparison.states";
import { AppColourSetting } from "../../components/AppColourSetting/AppColourSetting";
import { appColourSettingStates } from "../../components/AppColourSetting/AppColourSetting.states";
import { AppHeader } from "../../components/AppHeader/AppHeader";
import { appHeaderStates } from "../../components/AppHeader/AppHeader.states";
import { AppLockSetting } from "../../components/AppLockSetting/AppLockSetting";
import { appLockSettingStates } from "../../components/AppLockSetting/AppLockSetting.states";
import { ApproveAppSheet } from "../../components/ApproveAppSheet/ApproveAppSheet";
import { approveAppSheetStates } from "../../components/ApproveAppSheet/ApproveAppSheet.states";
import { AreaTabs } from "../../components/AreaTabs/AreaTabs";
import { areaTabsStates } from "../../components/AreaTabs/AreaTabs.states";
import { ArrangeList } from "../../components/ArrangeList/ArrangeList";
import { arrangeListStates } from "../../components/ArrangeList/ArrangeList.states";
import { ArrivingPicture } from "../../components/ArrivingPicture/ArrivingPicture";
import { arrivingPictureStates } from "../../components/ArrivingPicture/ArrivingPicture.states";
import { AskAnswer } from "../../components/AskAnswer/AskAnswer";
import { askAnswerStates } from "../../components/AskAnswer/AskAnswer.states";
import { AskSection } from "../../components/AskSection/AskSection";
import { askSectionStates } from "../../components/AskSection/AskSection.states";
import { BottomSheet } from "../../components/BottomSheet/BottomSheet";
import type { BottomSheetProps } from "../../components/BottomSheet/BottomSheet";
import { bottomSheetStates } from "../../components/BottomSheet/BottomSheet.states";
import { BreathingRoom } from "../../components/BreathingRoom/BreathingRoom";
import { breathingRoomStates } from "../../components/BreathingRoom/BreathingRoom.states";
import { BreathingRoomChoices } from "../../components/BreathingRoomChoices/BreathingRoomChoices";
import { breathingRoomChoicesStates } from "../../components/BreathingRoomChoices/BreathingRoomChoices.states";
import { BreathingRoomLine } from "../../components/BreathingRoomLine/BreathingRoomLine";
import { breathingRoomLineStates } from "../../components/BreathingRoomLine/BreathingRoomLine.states";
import { BreathingRoomTarget } from "../../components/BreathingRoomTarget/BreathingRoomTarget";
import { breathingRoomTargetStates } from "../../components/BreathingRoomTarget/BreathingRoomTarget.states";
import { BtlOverview } from "../../components/BtlOverview/BtlOverview";
import { btlOverviewStates } from "../../components/BtlOverview/BtlOverview.states";
import { BudgetCategoryList } from "../../components/BudgetCategoryList/BudgetCategoryList";
import { budgetCategoryListStates } from "../../components/BudgetCategoryList/BudgetCategoryList.states";
import { BudgetDatesForm } from "../../components/BudgetDatesForm/BudgetDatesForm";
import { budgetDatesFormStates } from "../../components/BudgetDatesForm/BudgetDatesForm.states";
import { BudgetEditor } from "../../components/BudgetEditor/BudgetEditor";
import { budgetEditorStates } from "../../components/BudgetEditor/BudgetEditor.states";
import { BudgetEntryForm } from "../../components/BudgetEntryForm/BudgetEntryForm";
import { budgetEntryFormStates } from "../../components/BudgetEntryForm/BudgetEntryForm.states";
import { BudgetLinkNotice } from "../../components/BudgetLinkNotice/BudgetLinkNotice";
import { budgetLinkNoticeStates } from "../../components/BudgetLinkNotice/BudgetLinkNotice.states";
import { BudgetMonthField } from "../../components/BudgetMonthField/BudgetMonthField";
import { budgetMonthFieldStates } from "../../components/BudgetMonthField/BudgetMonthField.states";
import { BudgetPayments } from "../../components/BudgetPayments/BudgetPayments";
import { budgetPaymentsStates } from "../../components/BudgetPayments/BudgetPayments.states";
import { BudgetPickList } from "../../components/BudgetPickList/BudgetPickList";
import { budgetPickListStates } from "../../components/BudgetPickList/BudgetPickList.states";
import { BudgetRing } from "../../components/BudgetRing/BudgetRing";
import { budgetRingStates } from "../../components/BudgetRing/BudgetRing.states";
import { BudgetSetupWizard } from "../../components/BudgetSetupWizard/BudgetSetupWizard";
import { budgetSetupWizardStates } from "../../components/BudgetSetupWizard/BudgetSetupWizard.states";
import { BusinessBalanceForm } from "../../components/BusinessBalanceForm/BusinessBalanceForm";
import { businessBalanceFormStates } from "../../components/BusinessBalanceForm/BusinessBalanceForm.states";
import { BusinessConfirm } from "../../components/BusinessConfirm/BusinessConfirm";
import { businessConfirmStates } from "../../components/BusinessConfirm/BusinessConfirm.states";
import { BusinessCostForm } from "../../components/BusinessCostForm/BusinessCostForm";
import { businessCostFormStates } from "../../components/BusinessCostForm/BusinessCostForm.states";
import { BusinessDateForm } from "../../components/BusinessDateForm/BusinessDateForm";
import { businessDateFormStates } from "../../components/BusinessDateForm/BusinessDateForm.states";
import { BusinessDetailsSheet } from "../../components/BusinessDetailsSheet/BusinessDetailsSheet";
import type { BusinessDetailsSheetProps } from "../../components/BusinessDetailsSheet/BusinessDetailsSheet";
import { businessDetailsSheetStates } from "../../components/BusinessDetailsSheet/BusinessDetailsSheet.states";
import { BusinessDoneForm } from "../../components/BusinessDoneForm/BusinessDoneForm";
import { businessDoneFormStates } from "../../components/BusinessDoneForm/BusinessDoneForm.states";
import { BusinessInvite } from "../../components/BusinessInvite/BusinessInvite";
import { businessInviteStates } from "../../components/BusinessInvite/BusinessInvite.states";
import { BusinessJoin } from "../../components/BusinessJoin/BusinessJoin";
import { businessJoinStates } from "../../components/BusinessJoin/BusinessJoin.states";
import { BusinessMoneyInForm } from "../../components/BusinessMoneyInForm/BusinessMoneyInForm";
import { businessMoneyInFormStates } from "../../components/BusinessMoneyInForm/BusinessMoneyInForm.states";
import { BusinessNameForm } from "../../components/BusinessNameForm/BusinessNameForm";
import { businessNameFormStates } from "../../components/BusinessNameForm/BusinessNameForm.states";
import { BusinessPaymentForm } from "../../components/BusinessPaymentForm/BusinessPaymentForm";
import { businessPaymentFormStates } from "../../components/BusinessPaymentForm/BusinessPaymentForm.states";
import { BusinessPersonForm } from "../../components/BusinessPersonForm/BusinessPersonForm";
import { businessPersonFormStates } from "../../components/BusinessPersonForm/BusinessPersonForm.states";
import { BusinessRepayForm } from "../../components/BusinessRepayForm/BusinessRepayForm";
import { businessRepayFormStates } from "../../components/BusinessRepayForm/BusinessRepayForm.states";
import { BusinessYearForm } from "../../components/BusinessYearForm/BusinessYearForm";
import { businessYearFormStates } from "../../components/BusinessYearForm/BusinessYearForm.states";
import { Button } from "../../components/Button/Button";
import { buttonStates } from "../../components/Button/Button.states";
import { CalculatedFigures } from "../../components/CalculatedFigures/CalculatedFigures";
import { calculatedFiguresStates } from "../../components/CalculatedFigures/CalculatedFigures.states";
import { Card } from "../../components/Card/Card";
import { cardStates } from "../../components/Card/Card.states";
import { ChangeGroupRow } from "../../components/ChangeGroupRow/ChangeGroupRow";
import { changeGroupRowStates } from "../../components/ChangeGroupRow/ChangeGroupRow.states";
import { ChangeReviewRow } from "../../components/ChangeReviewRow/ChangeReviewRow";
import { changeReviewRowStates } from "../../components/ChangeReviewRow/ChangeReviewRow.states";
import { ChangesToCheck } from "../../components/ChangesToCheck/ChangesToCheck";
import { changesToCheckStates } from "../../components/ChangesToCheck/ChangesToCheck.states";
import { ChartEditor } from "../../components/ChartEditor/ChartEditor";
import { chartEditorStates } from "../../components/ChartEditor/ChartEditor.states";
import { ChartFigure } from "../../components/ChartFigure/ChartFigure";
import { chartFigureStates } from "../../components/ChartFigure/ChartFigure.states";
import { ChartScale } from "../../components/ChartScale/ChartScale";
import { chartScaleStates } from "../../components/ChartScale/ChartScale.states";
import { CheckInEmailReminder } from "../../components/CheckInEmailReminder/CheckInEmailReminder";
import { checkInEmailReminderStates } from "../../components/CheckInEmailReminder/CheckInEmailReminder.states";
import { ChildBenefit } from "../../components/ChildBenefit/ChildBenefit";
import { childBenefitStates } from "../../components/ChildBenefit/ChildBenefit.states";
import { ChildCosts } from "../../components/ChildCosts/ChildCosts";
import { childCostsStates } from "../../components/ChildCosts/ChildCosts.states";
import { CloseAccount } from "../../components/CloseAccount/CloseAccount";
import { closeAccountStates } from "../../components/CloseAccount/CloseAccount.states";
import { ClosedAccounts } from "../../components/ClosedAccounts/ClosedAccounts";
import { closedAccountsStates } from "../../components/ClosedAccounts/ClosedAccounts.states";
import { CollapsibleDrawer } from "../../components/CollapsibleDrawer/CollapsibleDrawer";
import { collapsibleDrawerStates } from "../../components/CollapsibleDrawer/CollapsibleDrawer.states";
import { CollapsibleSection } from "../../components/CollapsibleSection/CollapsibleSection";
import { collapsibleSectionStates } from "../../components/CollapsibleSection/CollapsibleSection.states";
import { ColourSlider } from "../../components/ColourSlider/ColourSlider";
import { colourSliderStates } from "../../components/ColourSlider/ColourSlider.states";
import { ColourWheel } from "../../components/ColourWheel/ColourWheel";
import { colourWheelStates } from "../../components/ColourWheel/ColourWheel.states";
import { CommitBar } from "../../components/CommitBar/CommitBar";
import { commitBarStates } from "../../components/CommitBar/CommitBar.states";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import type { ConfirmDialogProps } from "../../components/ConfirmDialog/ConfirmDialog";
import { confirmDialogStates } from "../../components/ConfirmDialog/ConfirmDialog.states";
import { ContributionWhatIf } from "../../components/ContributionWhatIf/ContributionWhatIf";
import { contributionWhatIfStates } from "../../components/ContributionWhatIf/ContributionWhatIf.states";
import { CopyTaxYearForm } from "../../components/CopyTaxYearForm/CopyTaxYearForm";
import { copyTaxYearFormStates } from "../../components/CopyTaxYearForm/CopyTaxYearForm.states";
import { CurrencyFields } from "../../components/CurrencyFields/CurrencyFields";
import { currencyFieldsStates } from "../../components/CurrencyFields/CurrencyFields.states";
import { usePrice } from "../../components/CurrencyFields/usePrice";
import type { PriceOptions } from "../../components/CurrencyFields/usePrice";
import { CurrencyInput } from "../../components/CurrencyInput/CurrencyInput";
import { currencyInputStates } from "../../components/CurrencyInput/CurrencyInput.states";
import { DashRule } from "../../components/DashRule/DashRule";
import { dashRuleStates } from "../../components/DashRule/DashRule.states";
import { DataList } from "../../components/DataList/DataList";
import { dataListStates } from "../../components/DataList/DataList.states";
import { DatedBudgetLines } from "../../components/DatedBudgetLines/DatedBudgetLines";
import { datedBudgetLinesStates } from "../../components/DatedBudgetLines/DatedBudgetLines.states";
import { DateField } from "../../components/DateField/DateField";
import { dateFieldStates } from "../../components/DateField/DateField.states";
import { DateReminderRow } from "../../components/DateReminderRow/DateReminderRow";
import { dateReminderRowStates } from "../../components/DateReminderRow/DateReminderRow.states";
import { DebtHelpLink } from "../../components/DebtHelpLink/DebtHelpLink";
import { debtHelpLinkStates } from "../../components/DebtHelpLink/DebtHelpLink.states";
import { DebtList } from "../../components/DebtList/DebtList";
import { debtListStates } from "../../components/DebtList/DebtList.states";
import { DebtRowsEditor } from "../../components/DebtRowsEditor/DebtRowsEditor";
import { debtRowsEditorStates } from "../../components/DebtRowsEditor/DebtRowsEditor.states";
import { DeleteChangesSheet } from "../../components/DeleteChangesSheet/DeleteChangesSheet";
import type { DeleteChangesSheetProps } from "../../components/DeleteChangesSheet/DeleteChangesSheet";
import { deleteChangesSheetStates } from "../../components/DeleteChangesSheet/DeleteChangesSheet.states";
import { DiscardImport } from "../../components/DiscardImport/DiscardImport";
import { discardImportStates } from "../../components/DiscardImport/DiscardImport.states";
import { DisclosurePill } from "../../components/DisclosurePill/DisclosurePill";
import { disclosurePillStates } from "../../components/DisclosurePill/DisclosurePill.states";
import { DocumentPicture } from "../../components/DocumentPicture/DocumentPicture";
import { documentPictureStates } from "../../components/DocumentPicture/DocumentPicture.states";
import { DownloadDataSheet } from "../../components/DownloadDataSheet/DownloadDataSheet";
import type { DownloadDataSheetProps } from "../../components/DownloadDataSheet/DownloadDataSheet";
import { downloadDataSheetStates } from "../../components/DownloadDataSheet/DownloadDataSheet.states";
import { DraftInvoiceForm } from "../../components/DraftInvoiceForm/DraftInvoiceForm";
import { draftInvoiceFormStates } from "../../components/DraftInvoiceForm/DraftInvoiceForm.states";
import { DrawIn } from "../../components/DrawIn/DrawIn";
import type { DrawInProps } from "../../components/DrawIn/DrawIn";
import { drawInStates } from "../../components/DrawIn/DrawIn.states";
import { DueMonthsField } from "../../components/DueMonthsField/DueMonthsField";
import { dueMonthsFieldStates } from "../../components/DueMonthsField/DueMonthsField.states";
import { EarlierMonthForm } from "../../components/EarlierMonthForm/EarlierMonthForm";
import { earlierMonthFormStates } from "../../components/EarlierMonthForm/EarlierMonthForm.states";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { emptyStateStates } from "../../components/EmptyState/EmptyState.states";
import { EntryOwnershipField } from "../../components/EntryOwnershipField/EntryOwnershipField";
import { entryOwnershipFieldStates } from "../../components/EntryOwnershipField/EntryOwnershipField.states";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { errorStateStates } from "../../components/ErrorState/ErrorState.states";
import { ExampleBar } from "../../components/ExampleBar/ExampleBar";
import { exampleBarStates } from "../../components/ExampleBar/ExampleBar.states";
import { ExampleSwitch } from "../../components/ExampleSwitch/ExampleSwitch";
import { exampleSwitchStates } from "../../components/ExampleSwitch/ExampleSwitch.states";
import { ExportDataSection } from "../../components/ExportDataSection/ExportDataSection";
import { exportDataSectionStates } from "../../components/ExportDataSection/ExportDataSection.states";
import { FigureWorking } from "../../components/FigureWorking/FigureWorking";
import { figureWorkingStates } from "../../components/FigureWorking/FigureWorking.states";
import { FillBar } from "../../components/FillBar/FillBar";
import { fillBarStates } from "../../components/FillBar/FillBar.states";
import { FittedSheet } from "../../components/FittedSheet/FittedSheet";
import type { FittedSheetProps } from "../../components/FittedSheet/FittedSheet";
import { fittedSheetStates } from "../../components/FittedSheet/FittedSheet.states";
import { FlumpLogo } from "../../components/FlumpLogo/FlumpLogo";
import { flumpLogoStates } from "../../components/FlumpLogo/FlumpLogo.states";
import { ForecastChart } from "../../components/ForecastChart/ForecastChart";
import { forecastChartStates } from "../../components/ForecastChart/ForecastChart.states";
import { ForecastComparison } from "../../components/ForecastComparison/ForecastComparison";
import { forecastComparisonStates } from "../../components/ForecastComparison/ForecastComparison.states";
import { FormField } from "../../components/FormField/FormField";
import { formFieldStates } from "../../components/FormField/FormField.states";
import { GoalCard } from "../../components/GoalCard/GoalCard";
import { goalCardStates } from "../../components/GoalCard/GoalCard.states";
import { GoalForm } from "../../components/GoalForm/GoalForm";
import { goalFormStates } from "../../components/GoalForm/GoalForm.states";
import { GoalsInOrder } from "../../components/GoalsInOrder/GoalsInOrder";
import { goalsInOrderStates } from "../../components/GoalsInOrder/GoalsInOrder.states";
import { GoalsInOrderLink } from "../../components/GoalsInOrderLink/GoalsInOrderLink";
import { goalsInOrderLinkStates } from "../../components/GoalsInOrderLink/GoalsInOrderLink.states";
import { GrainLayer } from "../../components/GrainLayer/GrainLayer";
import type { GrainLayerProps } from "../../components/GrainLayer/GrainLayer";
import { grainLayerStates } from "../../components/GrainLayer/GrainLayer.states";
import { HelpSteps } from "../../components/HelpSteps/HelpSteps";
import { helpStepsStates } from "../../components/HelpSteps/HelpSteps.states";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import {
  heroFigureStates,
  heroFigureWideStates,
} from "../../components/HeroFigure/HeroFigure.states";
import { HideAmountsSetting } from "../../components/HideAmountsSetting/HideAmountsSetting";
import { hideAmountsSettingStates } from "../../components/HideAmountsSetting/HideAmountsSetting.states";
import { HintRow } from "../../components/HintRow/HintRow";
import { hintRowStates } from "../../components/HintRow/HintRow.states";
import { HistoryBars } from "../../components/HistoryBars/HistoryBars";
import { historyBarsStates } from "../../components/HistoryBars/HistoryBars.states";
import { HomeCard } from "../../components/HomeCard/HomeCard";
import { homeCardStates } from "../../components/HomeCard/HomeCard.states";
import { HomeChartCard } from "../../components/HomeChartCard/HomeChartCard";
import { homeChartCardStates } from "../../components/HomeChartCard/HomeChartCard.states";
import { HomeChartDrawing } from "../../components/HomeChartDrawing/HomeChartDrawing";
import { homeChartDrawingStates } from "../../components/HomeChartDrawing/HomeChartDrawing.states";
import { HomeChartFigure } from "../../components/HomeChartFigure/HomeChartFigure";
import { homeChartFigureStates } from "../../components/HomeChartFigure/HomeChartFigure.states";
import { HomeEquityLine } from "../../components/HomeEquityLine/HomeEquityLine";
import { homeEquityLineStates } from "../../components/HomeEquityLine/HomeEquityLine.states";
import { HomeExtraCard } from "../../components/HomeExtraCard/HomeExtraCard";
import { homeExtraCardStates } from "../../components/HomeExtraCard/HomeExtraCard.states";
import { HomeGrid } from "../../components/HomeGrid/HomeGrid";
import { homeGridStates } from "../../components/HomeGrid/HomeGrid.states";
import { HomeLineGraph } from "../../components/HomeLineGraph/HomeLineGraph";
import { homeLineGraphStates } from "../../components/HomeLineGraph/HomeLineGraph.states";
import { HoursLog } from "../../components/HoursLog/HoursLog";
import { hoursLogStates } from "../../components/HoursLog/HoursLog.states";
import { HouseholdBudget } from "../../components/HouseholdBudget/HouseholdBudget";
import { householdBudgetStates } from "../../components/HouseholdBudget/HouseholdBudget.states";
import { HouseholdMatch } from "../../components/HouseholdMatch/HouseholdMatch";
import { householdMatchStates } from "../../components/HouseholdMatch/HouseholdMatch.states";
import { HouseholdRetirement } from "../../components/HouseholdRetirement/HouseholdRetirement";
import { householdRetirementStates } from "../../components/HouseholdRetirement/HouseholdRetirement.states";
import { HousingRoomDetails } from "../../components/HousingRoomDetails/HousingRoomDetails";
import { housingRoomDetailsStates } from "../../components/HousingRoomDetails/HousingRoomDetails.states";
import { Icon } from "../../components/Icon/Icon";
import { iconStates } from "../../components/Icon/Icon.states";
import { IconTile } from "../../components/IconTile/IconTile";
import { iconTileStates } from "../../components/IconTile/IconTile.states";
import { ImportAccountRow } from "../../components/ImportAccountRow/ImportAccountRow";
import { importAccountRowStates } from "../../components/ImportAccountRow/ImportAccountRow.states";
import { ImportListRow } from "../../components/ImportListRow/ImportListRow";
import { importListRowStates } from "../../components/ImportListRow/ImportListRow.states";
import { ImportMatchCard } from "../../components/ImportMatchCard/ImportMatchCard";
import { importMatchCardStates } from "../../components/ImportMatchCard/ImportMatchCard.states";
import { ImportMonthRow } from "../../components/ImportMonthRow/ImportMonthRow";
import { importMonthRowStates } from "../../components/ImportMonthRow/ImportMonthRow.states";
import { IncomeComparisonSharing } from "../../components/IncomeComparisonSharing/IncomeComparisonSharing";
import { incomeComparisonSharingStates } from "../../components/IncomeComparisonSharing/IncomeComparisonSharing.states";
import { InfoTip } from "../../components/InfoTip/InfoTip";
import { infoTipStates } from "../../components/InfoTip/InfoTip.states";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { inlineAlertStates } from "../../components/InlineAlert/InlineAlert.states";
import { IntroPicture } from "../../components/IntroPicture/IntroPicture";
import { introPictureStates } from "../../components/IntroPicture/IntroPicture.states";
import { IntroPoints } from "../../components/IntroPoints/IntroPoints";
import { introPointsStates } from "../../components/IntroPoints/IntroPoints.states";
import { IntroTour } from "../../components/IntroTour/IntroTour";
import { introTourStates } from "../../components/IntroTour/IntroTour.states";
import { InvoiceCard } from "../../components/InvoiceCard/InvoiceCard";
import type { InvoiceCardProps } from "../../components/InvoiceCard/InvoiceCard";
import { invoiceCardStates } from "../../components/InvoiceCard/InvoiceCard.states";
import { InvoiceEditForm } from "../../components/InvoiceEditForm/InvoiceEditForm";
import { invoiceEditFormStates } from "../../components/InvoiceEditForm/InvoiceEditForm.states";
import { InvoicePreview } from "../../components/InvoicePreview/InvoicePreview";
import { invoicePreviewStates } from "../../components/InvoicePreview/InvoicePreview.states";
import { InvoiceStatusSheet } from "../../components/InvoiceStatusSheet/InvoiceStatusSheet";
import type { InvoiceStatusSheetProps } from "../../components/InvoiceStatusSheet/InvoiceStatusSheet";
import { invoiceStatusSheetStates } from "../../components/InvoiceStatusSheet/InvoiceStatusSheet.states";
import { InvoiceWorkPicker } from "../../components/InvoiceWorkPicker/InvoiceWorkPicker";
import { invoiceWorkPickerStates } from "../../components/InvoiceWorkPicker/InvoiceWorkPicker.states";
import { InvoicingSettingsForm } from "../../components/InvoicingSettingsForm/InvoicingSettingsForm";
import { invoicingSettingsFormStates } from "../../components/InvoicingSettingsForm/InvoicingSettingsForm.states";
import { KpiStrip } from "../../components/KpiStrip/KpiStrip";
import {
  KPI_STRIP_FOUR_ACROSS_TEXT_SCALE,
  kpiStripStates,
  kpiStripWideStates,
} from "../../components/KpiStrip/KpiStrip.states";
import { LegalLinks } from "../../components/LegalLinks/LegalLinks";
import { legalLinksStates } from "../../components/LegalLinks/LegalLinks.states";
import { LegalReaderSheet } from "../../components/LegalReaderSheet/LegalReaderSheet";
import type { LegalReaderSheetProps } from "../../components/LegalReaderSheet/LegalReaderSheet";
import { legalReaderSheetStates } from "../../components/LegalReaderSheet/LegalReaderSheet.states";
import { LinkedEntryForm } from "../../components/LinkedEntryForm/LinkedEntryForm";
import { linkedEntryFormStates } from "../../components/LinkedEntryForm/LinkedEntryForm.states";
import { ListDetailLayout } from "../../components/ListDetailLayout/ListDetailLayout";
import { listDetailLayoutStates } from "../../components/ListDetailLayout/ListDetailLayout.states";
import { ListRow } from "../../components/ListRow/ListRow";
import { listRowStates } from "../../components/ListRow/ListRow.states";
import { LivingCostsHelp } from "../../components/LivingCostsHelp/LivingCostsHelp";
import { livingCostsHelpStates } from "../../components/LivingCostsHelp/LivingCostsHelp.states";
import { MarkPaidForm } from "../../components/MarkPaidForm/MarkPaidForm";
import { markPaidFormStates } from "../../components/MarkPaidForm/MarkPaidForm.states";
import { McpConnectedApps } from "../../components/McpConnectedApps/McpConnectedApps";
import { mcpConnectedAppsStates } from "../../components/McpConnectedApps/McpConnectedApps.states";
import { McpTokenList } from "../../components/McpTokenList/McpTokenList";
import { mcpTokenListStates } from "../../components/McpTokenList/McpTokenList.states";
import { Money } from "../../components/Money/Money";
import { moneyStates } from "../../components/Money/Money.states";
import { MoneyHelperGuidance } from "../../components/MoneyHelperGuidance/MoneyHelperGuidance";
import { moneyHelperGuidanceStates } from "../../components/MoneyHelperGuidance/MoneyHelperGuidance.states";
import { MoneyInOut } from "../../components/MoneyInOut/MoneyInOut";
import { moneyInOutStates } from "../../components/MoneyInOut/MoneyInOut.states";
import { MonthPanels } from "../../components/MonthPanels/MonthPanels";
import { monthPanelsStates } from "../../components/MonthPanels/MonthPanels.states";
import { MonthYearField } from "../../components/MonthYearField/MonthYearField";
import { monthYearFieldStates } from "../../components/MonthYearField/MonthYearField.states";
import { MortgageBesidePension } from "../../components/MortgageBesidePension/MortgageBesidePension";
import { mortgageBesidePensionStates } from "../../components/MortgageBesidePension/MortgageBesidePension.states";
import { MortgageDetails } from "../../components/MortgageDetails/MortgageDetails";
import { mortgageDetailsStates } from "../../components/MortgageDetails/MortgageDetails.states";
import { MortgageEditForm } from "../../components/MortgageEditForm/MortgageEditForm";
import { mortgageEditFormStates } from "../../components/MortgageEditForm/MortgageEditForm.states";
import { MortgageEquityBar } from "../../components/MortgageEquityBar/MortgageEquityBar";
import { mortgageEquityBarStates } from "../../components/MortgageEquityBar/MortgageEquityBar.states";
import { MortgageEstimateTools } from "../../components/MortgageEstimateTools/MortgageEstimateTools";
import { mortgageEstimateToolsStates } from "../../components/MortgageEstimateTools/MortgageEstimateTools.states";
import { MortgageRecordedHistory } from "../../components/MortgageRecordedHistory/MortgageRecordedHistory";
import { mortgageRecordedHistoryStates } from "../../components/MortgageRecordedHistory/MortgageRecordedHistory.states";
import { MortgageWhatIf } from "../../components/MortgageWhatIf/MortgageWhatIf";
import { mortgageWhatIfStates } from "../../components/MortgageWhatIf/MortgageWhatIf.states";
import { MtdNotice } from "../../components/MtdNotice/MtdNotice";
import { mtdNoticeStates } from "../../components/MtdNotice/MtdNotice.states";
import { NamedTextInput } from "../../components/NamedTextInput/NamedTextInput";
import { namedTextInputStates } from "../../components/NamedTextInput/NamedTextInput.states";
import { NetWorthBasisLine } from "../../components/NetWorthBasisLine/NetWorthBasisLine";
import { netWorthBasisLineStates } from "../../components/NetWorthBasisLine/NetWorthBasisLine.states";
import { NetWorthChange } from "../../components/NetWorthChange/NetWorthChange";
import { netWorthChangeStates } from "../../components/NetWorthChange/NetWorthChange.states";
import { NetWorthSwitches } from "../../components/NetWorthSwitches/NetWorthSwitches";
import { netWorthSwitchesStates } from "../../components/NetWorthSwitches/NetWorthSwitches.states";
import { NetWorthTrendBars } from "../../components/NetWorthTrendBars/NetWorthTrendBars";
import { netWorthTrendBarsStates } from "../../components/NetWorthTrendBars/NetWorthTrendBars.states";
import { NewPin } from "../../components/NewPin/NewPin";
import { newPinStates } from "../../components/NewPin/NewPin.states";
import { NextFewYears } from "../../components/NextFewYears/NextFewYears";
import { nextFewYearsStates } from "../../components/NextFewYears/NextFewYears.states";
import { OnboardingHeading } from "../../components/OnboardingHeading/OnboardingHeading";
import { onboardingHeadingStates } from "../../components/OnboardingHeading/OnboardingHeading.states";
import { OnboardingStepper } from "../../components/OnboardingStepper/OnboardingStepper";
import { onboardingStepperStates } from "../../components/OnboardingStepper/OnboardingStepper.states";
import { OnboardingTotal } from "../../components/OnboardingTotal/OnboardingTotal";
import { onboardingTotalStates } from "../../components/OnboardingTotal/OnboardingTotal.states";
import { OptionList } from "../../components/OptionList/OptionList";
import type { OptionListProps } from "../../components/OptionList/OptionList";
import { optionListStates } from "../../components/OptionList/OptionList.states";
import { OrbBand } from "../../components/OrbBand/OrbBand";
import { orbBandStates } from "../../components/OrbBand/OrbBand.states";
import { OrbCluster } from "../../components/OrbCluster/OrbCluster";
import type { OrbClusterProps } from "../../components/OrbCluster/OrbCluster";
import { orbClusterStates } from "../../components/OrbCluster/OrbCluster.states";
import { OrbGroup } from "../../components/OrbGroup/OrbGroup";
import type { OrbGroupProps } from "../../components/OrbGroup/OrbGroup";
import { orbGroupStates } from "../../components/OrbGroup/OrbGroup.states";
import { ORB_GROUP_BOX } from "../../components/OrbGroup/OrbGroup.styles";
import { OverTimeSection } from "../../components/OverTimeSection/OverTimeSection";
import { overTimeSectionStates } from "../../components/OverTimeSection/OverTimeSection.states";
import { OwnColourPicker } from "../../components/OwnColourPicker/OwnColourPicker";
import { ownColourPickerStates } from "../../components/OwnColourPicker/OwnColourPicker.states";
import { OwnPensionDetails } from "../../components/OwnPensionDetails/OwnPensionDetails";
import { ownPensionDetailsStates } from "../../components/OwnPensionDetails/OwnPensionDetails.states";
import { PageGrid } from "../../components/PageGrid/PageGrid";
import { pageGridStates } from "../../components/PageGrid/PageGrid.states";
import { PageHelp } from "../../components/PageHelp/PageHelp";
import { pageHelpStates } from "../../components/PageHelp/PageHelp.states";
import { PageTitle } from "../../components/PageTitle/PageTitle";
import { pageTitleStates } from "../../components/PageTitle/PageTitle.states";
import { PageWash } from "../../components/PageWash/PageWash";
import { pageWashStates } from "../../components/PageWash/PageWash.states";
import { ParentalLeavePlanner } from "../../components/ParentalLeavePlanner/ParentalLeavePlanner";
import { parentalLeavePlannerStates } from "../../components/ParentalLeavePlanner/ParentalLeavePlanner.states";
import { PauseMotionButton } from "../../components/PauseMotionButton/PauseMotionButton";
import { pauseMotionButtonStates } from "../../components/PauseMotionButton/PauseMotionButton.states";
import { PayBar } from "../../components/PayBar/PayBar";
import { payBarStates } from "../../components/PayBar/PayBar.states";
import { PayChangeTool } from "../../components/PayChangeTool/PayChangeTool";
import { payChangeToolStates } from "../../components/PayChangeTool/PayChangeTool.states";
import { PayDetailsForm } from "../../components/PayDetailsForm/PayDetailsForm";
import { payDetailsFormStates } from "../../components/PayDetailsForm/PayDetailsForm.states";
import { PayExtraTool } from "../../components/PayExtraTool/PayExtraTool";
import { payExtraToolStates } from "../../components/PayExtraTool/PayExtraTool.states";
import { PayHistoryForm } from "../../components/PayHistoryForm/PayHistoryForm";
import { payHistoryFormStates } from "../../components/PayHistoryForm/PayHistoryForm.states";
import { PayLineChart } from "../../components/PayLineChart/PayLineChart";
import { payLineChartStates } from "../../components/PayLineChart/PayLineChart.states";
import { PaymentDates } from "../../components/PaymentDates/PaymentDates";
import { paymentDatesStates } from "../../components/PaymentDates/PaymentDates.states";
import { PaymentDayField } from "../../components/PaymentDayField/PaymentDayField";
import { paymentDayFieldStates } from "../../components/PaymentDayField/PaymentDayField.states";
import { PayoffGoal } from "../../components/PayoffGoal/PayoffGoal";
import { payoffGoalStates } from "../../components/PayoffGoal/PayoffGoal.states";
import { PayOverTime } from "../../components/PayOverTime/PayOverTime";
import { payOverTimeStates } from "../../components/PayOverTime/PayOverTime.states";
import { PensionDetails } from "../../components/PensionDetails/PensionDetails";
import { pensionDetailsStates } from "../../components/PensionDetails/PensionDetails.states";
import { PensionPaymentForm } from "../../components/PensionPaymentForm/PensionPaymentForm";
import { pensionPaymentFormStates } from "../../components/PensionPaymentForm/PensionPaymentForm.states";
import { PensionPaymentsCard } from "../../components/PensionPaymentsCard/PensionPaymentsCard";
import { pensionPaymentsCardStates } from "../../components/PensionPaymentsCard/PensionPaymentsCard.states";
import { PensionRules } from "../../components/PensionRules/PensionRules";
import { pensionRulesStates } from "../../components/PensionRules/PensionRules.states";
import { PercentInput } from "../../components/PercentInput/PercentInput";
import { percentInputStates } from "../../components/PercentInput/PercentInput.states";
import { PhoneTabsSetting } from "../../components/PhoneTabsSetting/PhoneTabsSetting";
import { phoneTabsSettingStates } from "../../components/PhoneTabsSetting/PhoneTabsSetting.states";
import { PhraseConfirm } from "../../components/PhraseConfirm/PhraseConfirm";
import { phraseConfirmStates } from "../../components/PhraseConfirm/PhraseConfirm.states";
import { PictureScene } from "../../components/PictureScene/PictureScene";
import { pictureSceneStates } from "../../components/PictureScene/PictureScene.states";
import { PinField } from "../../components/PinField/PinField";
import { pinFieldStates } from "../../components/PinField/PinField.states";
import { PlanAction } from "../../components/PlanAction/PlanAction";
import { planActionStates } from "../../components/PlanAction/PlanAction.states";
import { PlanChangeForm } from "../../components/PlanChangeForm/PlanChangeForm";
import { planChangeFormStates } from "../../components/PlanChangeForm/PlanChangeForm.states";
import { PlanChangeRow } from "../../components/PlanChangeRow/PlanChangeRow";
import { planChangeRowStates } from "../../components/PlanChangeRow/PlanChangeRow.states";
import { PlanChildPay } from "../../components/PlanChildPay/PlanChildPay";
import { planChildPayStates } from "../../components/PlanChildPay/PlanChildPay.states";
import { PlanChoice } from "../../components/PlanChoice/PlanChoice";
import { planChoiceStates } from "../../components/PlanChoice/PlanChoice.states";
import { PlanComparison } from "../../components/PlanComparison/PlanComparison";
import { planComparisonStates } from "../../components/PlanComparison/PlanComparison.states";
import { PlanHaveChild } from "../../components/PlanHaveChild/PlanHaveChild";
import { planHaveChildStates } from "../../components/PlanHaveChild/PlanHaveChild.states";
import { PlanLine } from "../../components/PlanLine/PlanLine";
import { planLineStates } from "../../components/PlanLine/PlanLine.states";
import { PlanLineChoices } from "../../components/PlanLineChoices/PlanLineChoices";
import { planLineChoicesStates } from "../../components/PlanLineChoices/PlanLineChoices.states";
import { PlanMoneyField } from "../../components/PlanMoneyField/PlanMoneyField";
import { planMoneyFieldStates } from "../../components/PlanMoneyField/PlanMoneyField.states";
import { PlanMoveHome } from "../../components/PlanMoveHome/PlanMoveHome";
import { planMoveHomeStates } from "../../components/PlanMoveHome/PlanMoveHome.states";
import { PlanNameForm } from "../../components/PlanNameForm/PlanNameForm";
import { planNameFormStates } from "../../components/PlanNameForm/PlanNameForm.states";
import { PlanNewPay } from "../../components/PlanNewPay/PlanNewPay";
import { planNewPayStates } from "../../components/PlanNewPay/PlanNewPay.states";
import { PlanNextYear } from "../../components/PlanNextYear/PlanNextYear";
import { planNextYearStates } from "../../components/PlanNextYear/PlanNextYear.states";
import { PlanSection } from "../../components/PlanSection/PlanSection";
import { planSectionStates } from "../../components/PlanSection/PlanSection.states";
import { PlanSelfEmployed } from "../../components/PlanSelfEmployed/PlanSelfEmployed";
import { planSelfEmployedStates } from "../../components/PlanSelfEmployed/PlanSelfEmployed.states";
import { PlanTryResult } from "../../components/PlanTryResult/PlanTryResult";
import { planTryResultStates } from "../../components/PlanTryResult/PlanTryResult.states";
import { PlusBenefits } from "../../components/PlusBenefits/PlusBenefits";
import { plusBenefitsStates } from "../../components/PlusBenefits/PlusBenefits.states";
import { PlusCompare } from "../../components/PlusCompare/PlusCompare";
import { plusCompareStates } from "../../components/PlusCompare/PlusCompare.states";
import { PlusExampleChart } from "../../components/PlusExampleChart/PlusExampleChart";
import { plusExampleChartStates } from "../../components/PlusExampleChart/PlusExampleChart.states";
import { PlusForTwoSection } from "../../components/PlusForTwoSection/PlusForTwoSection";
import { plusForTwoSectionStates } from "../../components/PlusForTwoSection/PlusForTwoSection.states";
import { PlusHero } from "../../components/PlusHero/PlusHero";
import { plusHeroStates } from "../../components/PlusHero/PlusHero.states";
import { PlusPicture } from "../../components/PlusPicture/PlusPicture";
import { plusPictureStates } from "../../components/PlusPicture/PlusPicture.states";
import { PlusPlans } from "../../components/PlusPlans/PlusPlans";
import { plusPlansStates } from "../../components/PlusPlans/PlusPlans.states";
import { PlusTag } from "../../components/PlusTag/PlusTag";
import { plusTagStates } from "../../components/PlusTag/PlusTag.states";
import { PotList } from "../../components/PotList/PotList";
import { potListStates } from "../../components/PotList/PotList.states";
import { Pressable } from "../../components/Pressable/Pressable";
import { pressableStates } from "../../components/Pressable/Pressable.states";
import { ProfilePicture } from "../../components/ProfilePicture/ProfilePicture";
import { profilePictureStates } from "../../components/ProfilePicture/ProfilePicture.states";
import { ProgressRing } from "../../components/ProgressRing/ProgressRing";
import { progressRingStates } from "../../components/ProgressRing/ProgressRing.states";
import { ProjectionNotice } from "../../components/ProjectionNotice/ProjectionNotice";
import { projectionNoticeStates } from "../../components/ProjectionNotice/ProjectionNotice.states";
import { ProviderMark } from "../../components/ProviderMark/ProviderMark";
import { providerMarkStates } from "../../components/ProviderMark/ProviderMark.states";
import { QuickActionsButton } from "../../components/QuickActionsButton/QuickActionsButton";
import type { QuickActionsButtonProps } from "../../components/QuickActionsButton/QuickActionsButton";
import { quickActionsButtonStates } from "../../components/QuickActionsButton/QuickActionsButton.states";
import { QuickActionsMenu } from "../../components/QuickActionsMenu/QuickActionsMenu";
import { quickActionsMenuStates } from "../../components/QuickActionsMenu/QuickActionsMenu.states";
import { QuickActionsSetting } from "../../components/QuickActionsSetting/QuickActionsSetting";
import { quickActionsSettingStates } from "../../components/QuickActionsSetting/QuickActionsSetting.states";
import { QuickBalanceUpdate } from "../../components/QuickBalanceUpdate/QuickBalanceUpdate";
import { quickBalanceUpdateStates } from "../../components/QuickBalanceUpdate/QuickBalanceUpdate.states";
import { RateChangeTool } from "../../components/RateChangeTool/RateChangeTool";
import { rateChangeToolStates } from "../../components/RateChangeTool/RateChangeTool.states";
import { RateDatesForm } from "../../components/RateDatesForm/RateDatesForm";
import { rateDatesFormStates } from "../../components/RateDatesForm/RateDatesForm.states";
import { ReceiptField } from "../../components/ReceiptField/ReceiptField";
import { receiptFieldStates } from "../../components/ReceiptField/ReceiptField.states";
import { ReceiptReader } from "../../components/ReceiptReader/ReceiptReader";
import { receiptReaderStates } from "../../components/ReceiptReader/ReceiptReader.states";
import { ReceiptReadingSetting } from "../../components/ReceiptReadingSetting/ReceiptReadingSetting";
import { receiptReadingSettingStates } from "../../components/ReceiptReadingSetting/ReceiptReadingSetting.states";
import { ReceiptSourceSheet } from "../../components/ReceiptSourceSheet/ReceiptSourceSheet";
import type { ReceiptSourceSheetProps } from "../../components/ReceiptSourceSheet/ReceiptSourceSheet";
import { receiptSourceSheetStates } from "../../components/ReceiptSourceSheet/ReceiptSourceSheet.states";
import { ReceiptViewerSheet } from "../../components/ReceiptViewerSheet/ReceiptViewerSheet";
import { receiptViewerSheetStates } from "../../components/ReceiptViewerSheet/ReceiptViewerSheet.states";
import { RecordedReturn } from "../../components/RecordedReturn/RecordedReturn";
import { recordedReturnStates } from "../../components/RecordedReturn/RecordedReturn.states";
import { RetirementPlanForm } from "../../components/RetirementPlanForm/RetirementPlanForm";
import { retirementPlanFormStates } from "../../components/RetirementPlanForm/RetirementPlanForm.states";
import { RetirementPotChart } from "../../components/RetirementPotChart/RetirementPotChart";
import { retirementPotChartStates } from "../../components/RetirementPotChart/RetirementPotChart.states";
import { retirementWhatIfParts } from "../../components/RetirementWhatIf/RetirementWhatIf";
import type { RetirementWhatIfProps } from "../../components/RetirementWhatIf/RetirementWhatIf";
import {
  retirementWhatIfStates,
  retirementWhatIfWideStates,
} from "../../components/RetirementWhatIf/RetirementWhatIf.states";
import { RetirementYearList } from "../../components/RetirementYearList/RetirementYearList";
import { retirementYearListStates } from "../../components/RetirementYearList/RetirementYearList.states";
import { ReviewFieldRow } from "../../components/ReviewFieldRow/ReviewFieldRow";
import { reviewFieldRowStates } from "../../components/ReviewFieldRow/ReviewFieldRow.states";
import { RulesDrawer } from "../../components/RulesDrawer/RulesDrawer";
import { rulesDrawerStates } from "../../components/RulesDrawer/RulesDrawer.states";
import { SavedFiguresFrame } from "../../components/SavedFiguresFrame/SavedFiguresFrame";
import { savedFiguresFrameStates } from "../../components/SavedFiguresFrame/SavedFiguresFrame.states";
import { SaveFailure } from "../../components/SaveFailure/SaveFailure";
import { saveFailureStates } from "../../components/SaveFailure/SaveFailure.states";
import { SavingsGoals } from "../../components/SavingsGoals/SavingsGoals";
import { savingsGoalsStates } from "../../components/SavingsGoals/SavingsGoals.states";
import { SavingsList } from "../../components/SavingsList/SavingsList";
import { savingsListStates } from "../../components/SavingsList/SavingsList.states";
import { SavingsWhatIf } from "../../components/SavingsWhatIf/SavingsWhatIf";
import { savingsWhatIfStates } from "../../components/SavingsWhatIf/SavingsWhatIf.states";
import { ScenarioZone } from "../../components/ScenarioZone/ScenarioZone";
import { scenarioZoneStates } from "../../components/ScenarioZone/ScenarioZone.states";
import { Screen } from "../../components/Screen/Screen";
import { screenStates } from "../../components/Screen/Screen.states";
import { SearchField } from "../../components/SearchField/SearchField";
import { searchFieldStates } from "../../components/SearchField/SearchField.states";
import { SearchLink } from "../../components/SearchLink/SearchLink";
import { searchLinkStates } from "../../components/SearchLink/SearchLink.states";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { sectionHeaderStates } from "../../components/SectionHeader/SectionHeader.states";
import { SectionIntro } from "../../components/SectionIntro/SectionIntro";
import { sectionIntroStates } from "../../components/SectionIntro/SectionIntro.states";
import { SectionSwitchList } from "../../components/SectionSwitchList/SectionSwitchList";
import { sectionSwitchListStates } from "../../components/SectionSwitchList/SectionSwitchList.states";
import { SelectField } from "../../components/SelectField/SelectField";
import type { SelectFieldProps } from "../../components/SelectField/SelectField";
import { selectFieldStates } from "../../components/SelectField/SelectField.states";
import { SendFeedbackForm } from "../../components/SendFeedbackForm/SendFeedbackForm";
import { sendFeedbackFormStates } from "../../components/SendFeedbackForm/SendFeedbackForm.states";
import { SetupChecklist } from "../../components/SetupChecklist/SetupChecklist";
import { setupChecklistStates } from "../../components/SetupChecklist/SetupChecklist.states";
import { SetUpChoiceCard } from "../../components/SetUpChoiceCard/SetUpChoiceCard";
import { setUpChoiceCardStates } from "../../components/SetUpChoiceCard/SetUpChoiceCard.states";
import { SetUpPaper } from "../../components/SetUpPaper/SetUpPaper";
import { setUpPaperStates } from "../../components/SetUpPaper/SetUpPaper.states";
import { SetupSheet } from "../../components/SetupSheet/SetupSheet";
import { setupSheetStates } from "../../components/SetupSheet/SetupSheet.states";
import { SetupStub } from "../../components/SetupStub/SetupStub";
import { setupStubStates } from "../../components/SetupStub/SetupStub.states";
import { SharedGroupDetails } from "../../components/SharedGroupDetails/SharedGroupDetails";
import { sharedGroupDetailsStates } from "../../components/SharedGroupDetails/SharedGroupDetails.states";
import { SharedGroupOffer } from "../../components/SharedGroupOffer/SharedGroupOffer";
import { sharedGroupOfferStates } from "../../components/SharedGroupOffer/SharedGroupOffer.states";
import { SharingFailureNote } from "../../components/SharingFailureNote/SharingFailureNote";
import { sharingFailureNoteStates } from "../../components/SharingFailureNote/SharingFailureNote.states";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import type { SheetModalProps } from "../../components/SheetModal/SheetModal";
import { sheetModalStates } from "../../components/SheetModal/SheetModal.states";
import { ShownSection } from "../../components/ShownSection/ShownSection";
import { shownSectionStates } from "../../components/ShownSection/ShownSection.states";
import { Sidebar } from "../../components/Sidebar/Sidebar";
import type { SidebarProps } from "../../components/Sidebar/Sidebar";
import { sidebarStates } from "../../components/Sidebar/Sidebar.states";
import { SignedOutAccountPrompt } from "../../components/SignedOutAccountPrompt/SignedOutAccountPrompt";
import { signedOutAccountPromptStates } from "../../components/SignedOutAccountPrompt/SignedOutAccountPrompt.states";
import { SimulatorSplitLayout } from "../../components/SimulatorSplitLayout/SimulatorSplitLayout";
import { simulatorSplitLayoutStates } from "../../components/SimulatorSplitLayout/SimulatorSplitLayout.states";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { skeletonStates } from "../../components/Skeleton/Skeleton.states";
import { SpaceSwitch } from "../../components/SpaceSwitch/SpaceSwitch";
import { spaceSwitchStates } from "../../components/SpaceSwitch/SpaceSwitch.states";
import { SplitCostForm } from "../../components/SplitCostForm/SplitCostForm";
import { splitCostFormStates } from "../../components/SplitCostForm/SplitCostForm.states";
import { SplitEditGroupForm } from "../../components/SplitEditGroupForm/SplitEditGroupForm";
import { splitEditGroupFormStates } from "../../components/SplitEditGroupForm/SplitEditGroupForm.states";
import { SplitNewGroupForm } from "../../components/SplitNewGroupForm/SplitNewGroupForm";
import { splitNewGroupFormStates } from "../../components/SplitNewGroupForm/SplitNewGroupForm.states";
import { SplitPaymentForm } from "../../components/SplitPaymentForm/SplitPaymentForm";
import { splitPaymentFormStates } from "../../components/SplitPaymentForm/SplitPaymentForm.states";
import { SplitPersonForm } from "../../components/SplitPersonForm/SplitPersonForm";
import { splitPersonFormStates } from "../../components/SplitPersonForm/SplitPersonForm.states";
import { SplitRow } from "../../components/SplitRow/SplitRow";
import { splitRowStates } from "../../components/SplitRow/SplitRow.states";
import { SplitShareForm } from "../../components/SplitShareForm/SplitShareForm";
import { splitShareFormStates } from "../../components/SplitShareForm/SplitShareForm.states";
import { StampDutyEstimate } from "../../components/StampDutyEstimate/StampDutyEstimate";
import { stampDutyEstimateStates } from "../../components/StampDutyEstimate/StampDutyEstimate.states";
import { StatusBadge } from "../../components/StatusBadge/StatusBadge";
import { statusBadgeStates } from "../../components/StatusBadge/StatusBadge.states";
import { StillArriving } from "../../components/StillArriving/StillArriving";
import { stillArrivingStates } from "../../components/StillArriving/StillArriving.states";
import { SwipeRow } from "../../components/SwipeRow/SwipeRow";
import { swipeRowStates } from "../../components/SwipeRow/SwipeRow.states";
import { Switch } from "../../components/Switch/Switch";
import { switchStates } from "../../components/Switch/Switch.states";
import { TabBar } from "../../components/TabBar/TabBar";
import { tabBarStates } from "../../components/TabBar/TabBar.states";
import { TaxAllowances } from "../../components/TaxAllowances/TaxAllowances";
import { taxAllowancesStates } from "../../components/TaxAllowances/TaxAllowances.states";
import { TaxPotCard } from "../../components/TaxPotCard/TaxPotCard";
import { taxPotCardStates } from "../../components/TaxPotCard/TaxPotCard.states";
import { TaxRatesStatusBanner } from "../../components/TaxRatesStatusBanner/TaxRatesStatusBanner";
import { taxRatesStatusBannerStates } from "../../components/TaxRatesStatusBanner/TaxRatesStatusBanner.states";
import { TaxReceiptViewer } from "../../components/TaxReceiptViewer/TaxReceiptViewer";
import { taxReceiptViewerStates } from "../../components/TaxReceiptViewer/TaxReceiptViewer.states";
import { TaxRecordForm } from "../../components/TaxRecordForm/TaxRecordForm";
import { taxRecordFormStates } from "../../components/TaxRecordForm/TaxRecordForm.states";
import { TaxRecordList } from "../../components/TaxRecordList/TaxRecordList";
import { taxRecordListStates } from "../../components/TaxRecordList/TaxRecordList.states";
import { TaxWorkings } from "../../components/TaxWorkings/TaxWorkings";
import { taxWorkingsStates } from "../../components/TaxWorkings/TaxWorkings.states";
import { Text } from "../../components/Text/Text";
import { textStates } from "../../components/Text/Text.states";
import { TextField } from "../../components/TextField/TextField";
import { textFieldStates } from "../../components/TextField/TextField.states";
import { ThemeSwitch } from "../../components/ThemeSwitch/ThemeSwitch";
import { themeSwitchStates } from "../../components/ThemeSwitch/ThemeSwitch.states";
import { ThingsToTry } from "../../components/ThingsToTry/ThingsToTry";
import { thingsToTryStates } from "../../components/ThingsToTry/ThingsToTry.states";
import { TickBox } from "../../components/TickBox/TickBox";
import { tickBoxStates } from "../../components/TickBox/TickBox.states";
import { TintPanel } from "../../components/TintPanel/TintPanel";
import { tintPanelStates } from "../../components/TintPanel/TintPanel.states";
import { Toast } from "../../components/Toast/Toast";
import { toastStates } from "../../components/Toast/Toast.states";
import { TokenGradient } from "../../components/TokenGradient/TokenGradient";
import type { TokenGradientProps } from "../../components/TokenGradient/TokenGradient";
import { tokenGradientStates } from "../../components/TokenGradient/TokenGradient.states";
import { ToolInputs } from "../../components/ToolInputs/ToolInputs";
import { toolInputsStates } from "../../components/ToolInputs/ToolInputs.states";
import { ToolLeadCard } from "../../components/ToolLeadCard/ToolLeadCard";
import { toolLeadCardStates } from "../../components/ToolLeadCard/ToolLeadCard.states";
import { ToolList } from "../../components/ToolList/ToolList";
import { toolListStates } from "../../components/ToolList/ToolList.states";
import { ToolOutcome } from "../../components/ToolOutcome/ToolOutcome";
import { toolOutcomeStates } from "../../components/ToolOutcome/ToolOutcome.states";
import { ValueBars } from "../../components/ValueBars/ValueBars";
import { valueBarsStates } from "../../components/ValueBars/ValueBars.states";
import { ViewAccessSection } from "../../components/ViewAccessSection/ViewAccessSection";
import { viewAccessSectionStates } from "../../components/ViewAccessSection/ViewAccessSection.states";
import { VisitCountSetting } from "../../components/VisitCountSetting/VisitCountSetting";
import { visitCountSettingStates } from "../../components/VisitCountSetting/VisitCountSetting.states";
import { WaitingAppCard } from "../../components/WaitingAppCard/WaitingAppCard";
import { waitingAppCardStates } from "../../components/WaitingAppCard/WaitingAppCard.states";
import { WaitingAppRequest } from "../../components/WaitingAppRequest/WaitingAppRequest";
import { waitingAppRequestStates } from "../../components/WaitingAppRequest/WaitingAppRequest.states";
import { WaitingLine } from "../../components/WaitingLine/WaitingLine";
import { waitingLineStates } from "../../components/WaitingLine/WaitingLine.states";
import { WarningSheet } from "../../components/WarningSheet/WarningSheet";
import type { WarningSheetProps } from "../../components/WarningSheet/WarningSheet";
import { warningSheetStates } from "../../components/WarningSheet/WarningSheet.states";
import { WholeNumberInput } from "../../components/WholeNumberInput/WholeNumberInput";
import { wholeNumberInputStates } from "../../components/WholeNumberInput/WholeNumberInput.states";
import { WidgetPreview } from "../../components/WidgetPreview/WidgetPreview";
import { widgetPreviewStates } from "../../components/WidgetPreview/WidgetPreview.states";
import { WorkLogEntryForm } from "../../components/WorkLogEntryForm/WorkLogEntryForm";
import { workLogEntryFormStates } from "../../components/WorkLogEntryForm/WorkLogEntryForm.states";
import { WorkLogFilters } from "../../components/WorkLogFilters/WorkLogFilters";
import { workLogFiltersStates } from "../../components/WorkLogFilters/WorkLogFilters.states";
import { WorkLogList } from "../../components/WorkLogList/WorkLogList";
import type { WorkLogListProps } from "../../components/WorkLogList/WorkLogList";
import { workLogListStates } from "../../components/WorkLogList/WorkLogList.states";
import { WorkTimerCard } from "../../components/WorkTimerCard/WorkTimerCard";
import { workTimerCardStates } from "../../components/WorkTimerCard/WorkTimerCard.states";
import { YearBars } from "../../components/YearBars/YearBars";
import { yearBarsStates } from "../../components/YearBars/YearBars.states";
import { YearByYear } from "../../components/YearByYear/YearByYear";
import { yearByYearStates } from "../../components/YearByYear/YearByYear.states";
import { YearlyBills } from "../../components/YearlyBills/YearlyBills";
import { yearlyBillsStates } from "../../components/YearlyBills/YearlyBills.states";
import { YearPartsChooser } from "../../components/YearPartsChooser/YearPartsChooser";
import { yearPartsChooserStates } from "../../components/YearPartsChooser/YearPartsChooser.states";
import { YearPlanMonths } from "../../components/YearPlanMonths/YearPlanMonths";
import { yearPlanMonthsStates } from "../../components/YearPlanMonths/YearPlanMonths.states";
import {
  PAGE_GRID_THREE_FROM,
  pageLayoutFor,
  PageLayoutContext,
  usePageLayout,
} from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";

interface GalleryState {
  readonly name: string;
  readonly render: () => ReactElement;
  /** Drawn at this text size in every panel, in the panel's colours: a size between the panels'. */
  readonly textScale?: number;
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

/** A wide page's layout at 1024 points, where a grid takes up to three columns. */
const WIDE_PAGE = pageLayoutFor("wide", PAGE_GRID_THREE_FROM, 0);

/**
 * A layout that spreads out only on a wide page (tablet plan, piece 3), shown as on one, whatever
 * the gallery's own width.
 */
function wideEntry<P extends object>(
  component: string,
  Component: ComponentType<P>,
  states: Record<string, P>,
): GalleryEntry {
  return {
    component,
    states: Object.entries(states).map(([name, props]) => ({
      name,
      render: () =>
        createElement(
          PageLayoutContext.Provider,
          { value: WIDE_PAGE },
          createElement(Component, props),
        ),
    })),
  };
}

/**
 * A component's phone states, then the states it draws differently on a wide page (tablet plan,
 * piece 3), shown as on one: one gallery entry per component folder.
 */
function entryWithWide<P extends object>(
  component: string,
  Component: ComponentType<P>,
  states: Record<string, P>,
  wideStates: Record<string, P>,
): GalleryEntry {
  return {
    component,
    states: [
      ...entry(component, Component, states).states,
      ...wideEntry(component, Component, wideStates).states,
    ],
  };
}

/** The strip's four figures on a wide page at 130% text: still one row, under the stacking step. */
const kpiStripFourAcrossLargerText: GalleryState = {
  name: "fourAcrossAt130",
  textScale: KPI_STRIP_FOUR_ACROSS_TEXT_SCALE,
  render: () =>
    createElement(
      PageLayoutContext.Provider,
      { value: WIDE_PAGE },
      createElement(KpiStrip, kpiStripWideStates.fourAcross),
    ),
};

/**
 * The Retirement what-if's two parts as the Retirement screen's `ScenarioZone` lays them out, in
 * its `SimulatorSplitLayout`: one column on a phone, the inputs beside the outcome on a wide page.
 */
function RetirementWhatIfPreview(props: RetirementWhatIfProps) {
  const { wide } = usePageLayout();
  const { inputs, outcome } = retirementWhatIfParts({ ...props, wide });
  return createElement(SimulatorSplitLayout, { controls: inputs, results: outcome });
}

/** The fields with the price they are drawn from, so the gallery can change it. */
function CurrencyFieldsPreview(options: PriceOptions) {
  return createElement(CurrencyFields, {
    price: usePrice(options),
    shown: (line) => line,
    chargedHint: "The figure on the bank statement.",
    testID: "currency-fields",
  });
}

/**
 * The dialog opens over the page (iOS's own alert, ours on Android), so the gallery shows a button that opens it rather than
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

/** The charts are what draws in; here a line of words stands for the drawing, in a chart's box. */
function DrawInPreview(props: DrawInProps) {
  return createElement(
    View,
    { style: { height: 48 } },
    createElement(DrawIn, props, createElement(Text, null, "The finished drawing")),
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

/** The warning sheets cover the screen, so the gallery shows a button that opens each one. */
function WarningSheetPreview(props: WarningSheetProps) {
  const [open, setOpen] = useState(false);
  return createElement(
    Fragment,
    null,
    createElement(Button, {
      label: `Open: ${props.title}`,
      variant: "secondary",
      onPress: () => setOpen(true),
    }),
    createElement(WarningSheet, {
      ...props,
      visible: open,
      onConfirm: () => setOpen(false),
      onCancel: () => setOpen(false),
    }),
  );
}

function DownloadDataSheetPreview(props: DownloadDataSheetProps) {
  const [open, setOpen] = useState(false);
  return createElement(
    Fragment,
    null,
    createElement(Button, {
      label: "Open the downloads",
      variant: "secondary",
      onPress: () => setOpen(true),
    }),
    createElement(DownloadDataSheet, {
      ...props,
      visible: open,
      onClose: () => setOpen(false),
    }),
  );
}

function LegalReaderSheetPreview(props: LegalReaderSheetProps) {
  const [open, setOpen] = useState(false);
  return createElement(
    Fragment,
    null,
    createElement(Button, {
      label: "Open the document",
      variant: "secondary",
      onPress: () => setOpen(true),
    }),
    createElement(LegalReaderSheet, {
      ...props,
      document: open ? props.document : null,
      onClose: () => setOpen(false),
    }),
  );
}

function BottomSheetPreview(props: BottomSheetProps) {
  const [open, setOpen] = useState(false);
  return createElement(
    Fragment,
    null,
    createElement(Button, {
      label: `Open: ${props.title}`,
      variant: "secondary",
      onPress: () => setOpen(true),
    }),
    createElement(BottomSheet, { ...props, visible: open, onClose: () => setOpen(false) }),
  );
}

function FittedSheetPreview(props: FittedSheetProps) {
  const [open, setOpen] = useState(false);
  return createElement(
    Fragment,
    null,
    createElement(Button, {
      label: "Open the sheet",
      variant: "secondary",
      onPress: () => setOpen(true),
    }),
    createElement(FittedSheet, { ...props, visible: open, onRequestClose: () => setOpen(false) }),
  );
}

function ReceiptSourceSheetPreview(props: ReceiptSourceSheetProps) {
  const [open, setOpen] = useState(false);
  return createElement(
    Fragment,
    null,
    createElement(Button, {
      label: "Open: where a receipt comes from",
      variant: "secondary",
      onPress: () => setOpen(true),
    }),
    createElement(ReceiptSourceSheet, {
      ...props,
      visible: open,
      onClose: () => setOpen(false),
    }),
  );
}

function DeleteChangesSheetPreview(props: DeleteChangesSheetProps) {
  const [open, setOpen] = useState(false);
  return createElement(
    Fragment,
    null,
    createElement(Button, {
      label: "Open the delete warning",
      variant: "secondary",
      onPress: () => setOpen(true),
    }),
    createElement(DeleteChangesSheet, {
      ...props,
      visible: open,
      onConfirm: () => setOpen(false),
      onCancel: () => setOpen(false),
    }),
  );
}

function BusinessDetailsSheetPreview(props: BusinessDetailsSheetProps) {
  const [open, setOpen] = useState(false);
  return createElement(
    Fragment,
    null,
    createElement(Button, {
      label: "Open the business details warning",
      variant: "secondary",
      onPress: () => setOpen(true),
    }),
    createElement(BusinessDetailsSheet, {
      ...props,
      visible: open,
      onConfirm: () => setOpen(false),
      onCancel: () => setOpen(false),
    }),
  );
}

function InvoiceStatusSheetPreview(props: InvoiceStatusSheetProps) {
  const [open, setOpen] = useState(false);
  return createElement(
    Fragment,
    null,
    createElement(Button, {
      label: "Open the invoice warning",
      variant: "secondary",
      onPress: () => setOpen(true),
    }),
    createElement(InvoiceStatusSheet, {
      ...props,
      visible: open,
      onConfirm: () => setOpen(false),
      onCancel: () => setOpen(false),
    }),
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

/** The orbs take the room they are given, so the gallery gives them some. */
function OrbClusterPreview(props: OrbClusterProps) {
  return createElement(View, { style: { height: 260 } }, createElement(OrbCluster, props));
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

/**
 * The plus floats over the page in a layer the size of its parent, so the gallery gives it a
 * phone-page-sized box on the canvas to float in, with its menu open where the state says so.
 */
function QuickActionsButtonPreview(props: QuickActionsButtonProps) {
  const theme = useTheme();
  return createElement(
    View,
    {
      style: {
        alignSelf: "stretch",
        height: theme.spacing["32"] * 4,
        borderRadius: theme.radii.panel,
        backgroundColor: theme.colors["surface.canvas"],
        overflow: "hidden",
      },
    },
    createElement(QuickActionsButton, props),
  );
}

/**
 * The sidebar runs the height of a tablet window; here it gets a tall panel of its own, scrolling
 * sideways where the sidebar is wider than the screen (at the 200% text preview it is 528 wide).
 */
function SidebarPreview(props: SidebarProps) {
  const theme = useTheme();
  return createElement(
    View,
    {
      style: {
        alignSelf: "stretch",
        height: theme.spacing["32"] * 6,
        borderRadius: theme.radii.panel,
        backgroundColor: theme.colors["surface.canvas"],
        overflow: "hidden",
      },
    },
    createElement(
      ScrollView,
      { horizontal: true, contentContainerStyle: { flexGrow: 1 } },
      createElement(Sidebar, props),
    ),
  );
}

/** Every component in `src/components`, with every named state from its `X.states.ts`. */
export const GALLERY: ReadonlyArray<GalleryEntry> = [
  entry("Text", Text, textStates),
  entry("Pressable", Pressable, pressableStates),
  entry("Button", Button, buttonStates),
  entry("Card", Card, cardStates),
  entry("Screen", Screen, screenStates),
  entry("SetupSheet", SetupSheet, setupSheetStates),
  entry("SetupStub", SetupStub, setupStubStates),
  entry("PageWash", PageWash, pageWashStates),
  entry("SetUpPaper", SetUpPaper, setUpPaperStates),
  entry("TintPanel", TintPanel, tintPanelStates),
  entry("SetUpChoiceCard", SetUpChoiceCard, setUpChoiceCardStates),
  entry("HintRow", HintRow, hintRowStates),
  entry("WaitingLine", WaitingLine, waitingLineStates),
  entry("AiAppList", AiAppList, aiAppListStates),
  entry("AiRoutePicture", AiRoutePicture, aiRoutePictureStates),
  entry("AiDataTiles", AiDataTiles, aiDataTilesStates),
  entry("AiConnectSteps", AiConnectSteps, aiConnectStepsStates),
  entry("ApproveAppSheet", ApproveAppSheet, approveAppSheetStates),
  entry("AiMessageCard", AiMessageCard, aiMessageCardStates),
  entry("ArrivingPicture", ArrivingPicture, arrivingPictureStates),
  entry("AiSetUpOffer", AiSetUpOffer, aiSetUpOfferStates),
  entry("PlusPlans", PlusPlans, plusPlansStates),
  entry("PlusExampleChart", PlusExampleChart, plusExampleChartStates),
  entry("PlusPicture", PlusPicture, plusPictureStates),
  entry("PlusHero", PlusHero, plusHeroStates),
  entry("PlusBenefits", PlusBenefits, plusBenefitsStates),
  entry("PlusCompare", PlusCompare, plusCompareStates),
  entry("PlusTag", PlusTag, plusTagStates),
  entry("OwnColourPicker", OwnColourPicker, ownColourPickerStates),
  entry("ColourSlider", ColourSlider, colourSliderStates),
  entry("ColourWheel", ColourWheel, colourWheelStates),
  entry("FlumpLogo", FlumpLogo, flumpLogoStates),
  entry("LegalLinks", LegalLinks, legalLinksStates),
  entry("ProviderMark", ProviderMark, providerMarkStates),
  entry("InlineAlert", InlineAlert, inlineAlertStates),
  entry("SavedFiguresFrame", SavedFiguresFrame, savedFiguresFrameStates),
  entry("ChangesToCheck", ChangesToCheck, changesToCheckStates),
  entry("ExampleBar", ExampleBar, exampleBarStates),
  entry("ExampleSwitch", ExampleSwitch, exampleSwitchStates),
  entry("ErrorState", ErrorState, errorStateStates),
  entry("ConfirmDialog", ConfirmDialogPreview, confirmDialogStates),
  entry("Money", Money, moneyStates),
  entry("StatusBadge", StatusBadge, statusBadgeStates),
  entry("Skeleton", Skeleton, skeletonStates),
  entry("GrainLayer", GrainLayerPreview, grainLayerStates),
  entry("TokenGradient", TokenGradientPreview, tokenGradientStates),
  entryWithWide("HeroFigure", HeroFigure, heroFigureStates, heroFigureWideStates),
  entry("HomeCard", HomeCard, homeCardStates),
  entry("HomeLineGraph", HomeLineGraph, homeLineGraphStates),
  entry("AddChartList", AddChartList, addChartListStates),
  entry("ChartEditor", ChartEditor, chartEditorStates),
  entry("HomeChartCard", HomeChartCard, homeChartCardStates),
  entry("HomeChartDrawing", HomeChartDrawing, homeChartDrawingStates),
  entry("HomeChartFigure", HomeChartFigure, homeChartFigureStates),
  entry("HomeExtraCard", HomeExtraCard, homeExtraCardStates),
  entry("HomeGrid", HomeGrid, homeGridStates),
  entry("ArrangeList", ArrangeList, arrangeListStates),
  entry("AddCardList", AddCardList, addCardListStates),
  entry("BottomSheet", BottomSheetPreview, bottomSheetStates),
  entry("FittedSheet", FittedSheetPreview, fittedSheetStates),
  entry("NetWorthSwitches", NetWorthSwitches, netWorthSwitchesStates),
  entry("NetWorthChange", NetWorthChange, netWorthChangeStates),
  entry("NetWorthTrendBars", NetWorthTrendBars, netWorthTrendBarsStates),
  entry("NetWorthBasisLine", NetWorthBasisLine, netWorthBasisLineStates),
  {
    component: "KpiStrip",
    states: [
      ...entryWithWide("KpiStrip", KpiStrip, kpiStripStates, kpiStripWideStates).states,
      kpiStripFourAcrossLargerText,
    ],
  },
  entry("TaxRatesStatusBanner", TaxRatesStatusBanner, taxRatesStatusBannerStates),
  entry("CurrencyInput", CurrencyInput, currencyInputStates),
  entry("FormField", FormField, formFieldStates),
  entry("Toast", Toast, toastStates),
  entry("Icon", Icon, iconStates),
  entry("InfoTip", InfoTip, infoTipStates),
  entry("FigureWorking", FigureWorking, figureWorkingStates),
  entry("TabBar", TabBar, tabBarStates),
  entry("Sidebar", SidebarPreview, sidebarStates),
  entry("AppHeader", AppHeader, appHeaderStates),
  entry("PageTitle", PageTitle, pageTitleStates),
  entry("OrbGroup", OrbGroupPreview, orbGroupStates),
  entry("OrbCluster", OrbClusterPreview, orbClusterStates),
  entry("ListRow", ListRow, listRowStates),
  entry("IconTile", IconTile, iconTileStates),
  entry("EmptyState", EmptyState, emptyStateStates),
  entry("DocumentPicture", DocumentPicture, documentPictureStates),
  entry("PictureScene", PictureScene, pictureSceneStates),
  entry("IntroPicture", IntroPicture, introPictureStates),
  entry("IntroPoints", IntroPoints, introPointsStates),
  entry("SectionSwitchList", SectionSwitchList, sectionSwitchListStates),
  entry("IntroTour", IntroTour, introTourStates),
  entry("SectionIntro", SectionIntro, sectionIntroStates),
  entry("PageHelp", PageHelp, pageHelpStates),
  entry("AskSection", AskSection, askSectionStates),
  entry("AreaTabs", AreaTabs, areaTabsStates),
  entry("SpaceSwitch", SpaceSwitch, spaceSwitchStates),
  entry("AskAnswer", AskAnswer, askAnswerStates),
  entry("AccountRow", AccountRow, accountRowStates),
  entry("AccountGroup", AccountGroup, accountGroupStates),
  entry("SectionHeader", SectionHeader, sectionHeaderStates),
  entry("DashRule", DashRule, dashRuleStates),
  entry("DataList", DataList, dataListStates),
  entry("ChartFigure", ChartFigure, chartFigureStates),
  entry("ChartScale", ChartScale, chartScaleStates),
  entry("MonthPanels", MonthPanels, monthPanelsStates),
  entry("AccountLineChart", AccountLineChart, accountLineChartStates),
  entry("MonthYearField", MonthYearField, monthYearFieldStates),
  entry("PayBar", PayBar, payBarStates),
  entry("PayHistoryForm", PayHistoryForm, payHistoryFormStates),
  entry("PayLineChart", PayLineChart, payLineChartStates),
  entry("PayOverTime", PayOverTime, payOverTimeStates),
  entry("MortgageEquityBar", MortgageEquityBar, mortgageEquityBarStates),
  entry("OverTimeSection", OverTimeSection, overTimeSectionStates),
  entry("ValueBars", ValueBars, valueBarsStates),
  entry("YearBars", YearBars, yearBarsStates),
  entry("HistoryBars", HistoryBars, historyBarsStates),
  entry("YearPartsChooser", YearPartsChooser, yearPartsChooserStates),
  entry("ForecastChart", ForecastChart, forecastChartStates),
  entry("ForecastComparison", ForecastComparison, forecastComparisonStates),
  entry("MortgageRecordedHistory", MortgageRecordedHistory, mortgageRecordedHistoryStates),
  entry("DisclosurePill", DisclosurePill, disclosurePillStates),
  entry("CollapsibleDrawer", CollapsibleDrawer, collapsibleDrawerStates),
  entry("CollapsibleSection", CollapsibleSection, collapsibleSectionStates),
  entry("Switch", Switch, switchStates),
  entry("OptionList", OptionList as ComponentType<OptionListProps<string>>, optionListStates),
  entry("TextField", TextField, textFieldStates),
  entry("PauseMotionButton", PauseMotionButton, pauseMotionButtonStates),
  entry("ThemeSwitch", ThemeSwitch, themeSwitchStates),
  entry("ExportDataSection", ExportDataSection, exportDataSectionStates),
  entry("NamedTextInput", NamedTextInput, namedTextInputStates),
  entry("PhraseConfirm", PhraseConfirm, phraseConfirmStates),
  entry("AppColourSetting", AppColourSetting, appColourSettingStates),
  entry("PinField", PinField, pinFieldStates),
  entry("NewPin", NewPin, newPinStates),
  entry("AppLockSetting", AppLockSetting, appLockSettingStates),
  entry("HideAmountsSetting", HideAmountsSetting, hideAmountsSettingStates),
  entry("AiAnswersSetting", AiAnswersSetting, aiAnswersSettingStates),
  entry("ReceiptViewerSheet", ReceiptViewerSheet, receiptViewerSheetStates),
  entry("ReceiptReadingSetting", ReceiptReadingSetting, receiptReadingSettingStates),
  entry("ReceiptField", ReceiptField, receiptFieldStates),
  entry("ReceiptReader", ReceiptReader, receiptReaderStates),
  entry("VisitCountSetting", VisitCountSetting, visitCountSettingStates),
  entry("SaveFailure", SaveFailure, saveFailureStates),
  entry("CheckInEmailReminder", CheckInEmailReminder, checkInEmailReminderStates),
  entry("DateReminderRow", DateReminderRow, dateReminderRowStates),
  entry("HouseholdBudget", HouseholdBudget, householdBudgetStates),
  entry("HouseholdMatch", HouseholdMatch, householdMatchStates),
  entry("HouseholdRetirement", HouseholdRetirement, householdRetirementStates),
  entry("SharingFailureNote", SharingFailureNote, sharingFailureNoteStates),
  entry("IncomeComparisonSharing", IncomeComparisonSharing, incomeComparisonSharingStates),
  entry("PhoneTabsSetting", PhoneTabsSetting, phoneTabsSettingStates),
  entry("YearPlanMonths", YearPlanMonths, yearPlanMonthsStates),
  entry("MoneyInOut", MoneyInOut, moneyInOutStates),
  entry("GoalsInOrder", GoalsInOrder, goalsInOrderStates),
  entry("GoalsInOrderLink", GoalsInOrderLink, goalsInOrderLinkStates),
  entry("ShownSection", ShownSection, shownSectionStates),
  entry("PlanLine", PlanLine, planLineStates),
  entry("PlanSection", PlanSection, planSectionStates),
  entry("PlanAction", PlanAction, planActionStates),
  entry("PlanChangeForm", PlanChangeForm, planChangeFormStates),
  entry("PlanChangeRow", PlanChangeRow, planChangeRowStates),
  entry("PlanComparison", PlanComparison, planComparisonStates),
  entry("PlanChildPay", PlanChildPay, planChildPayStates),
  entry("PlanChoice", PlanChoice, planChoiceStates),
  entry("PlanHaveChild", PlanHaveChild, planHaveChildStates),
  entry("PlanLineChoices", PlanLineChoices, planLineChoicesStates),
  entry("PlanMoneyField", PlanMoneyField, planMoneyFieldStates),
  entry("PlanMoveHome", PlanMoveHome, planMoveHomeStates),
  entry("PlanNextYear", PlanNextYear, planNextYearStates),
  entry("PlanSelfEmployed", PlanSelfEmployed, planSelfEmployedStates),
  entry("PlanTryResult", PlanTryResult, planTryResultStates),
  entry("NextFewYears", NextFewYears, nextFewYearsStates),
  entry("ThingsToTry", ThingsToTry, thingsToTryStates),
  entry("PlanNewPay", PlanNewPay, planNewPayStates),
  entry("PlanNameForm", PlanNameForm, planNameFormStates),
  entry("PlusForTwoSection", PlusForTwoSection, plusForTwoSectionStates),
  entry("ViewAccessSection", ViewAccessSection, viewAccessSectionStates),
  entry("QuickActionsSetting", QuickActionsSetting, quickActionsSettingStates),
  entry("QuickActionsMenu", QuickActionsMenu, quickActionsMenuStates),
  entry("QuickActionsButton", QuickActionsButtonPreview, quickActionsButtonStates),
  entry("PercentInput", PercentInput, percentInputStates),
  entry("WholeNumberInput", WholeNumberInput, wholeNumberInputStates),
  entry("DateField", DateField, dateFieldStates),
  entry("SelectField", SelectField as ComponentType<SelectFieldProps<string>>, selectFieldStates),
  entry("QuickBalanceUpdate", QuickBalanceUpdate, quickBalanceUpdateStates),
  entry("ProjectionNotice", ProjectionNotice, projectionNoticeStates),
  entry("ScenarioZone", ScenarioZone, scenarioZoneStates),
  wideEntry("PageGrid", PageGrid, pageGridStates),
  wideEntry("ListDetailLayout", ListDetailLayout, listDetailLayoutStates),
  wideEntry("SimulatorSplitLayout", SimulatorSplitLayout, simulatorSplitLayoutStates),
  entry("DebtHelpLink", DebtHelpLink, debtHelpLinkStates),
  entry("BudgetRing", BudgetRing, budgetRingStates),
  entry("BudgetCategoryList", BudgetCategoryList, budgetCategoryListStates),
  entry("BreathingRoom", BreathingRoom, breathingRoomStates),
  entry("BreathingRoomTarget", BreathingRoomTarget, breathingRoomTargetStates),
  entry("BudgetEntryForm", BudgetEntryForm, budgetEntryFormStates),
  entry("BudgetEditor", BudgetEditor, budgetEditorStates),
  entry("BreathingRoomChoices", BreathingRoomChoices, breathingRoomChoicesStates),
  entry("AddCategoryForm", AddCategoryForm, addCategoryFormStates),
  entry("AccountLinkNotice", AccountLinkNotice, accountLinkNoticeStates),
  entry("BudgetLinkNotice", BudgetLinkNotice, budgetLinkNoticeStates),
  entry("LinkedEntryForm", LinkedEntryForm, linkedEntryFormStates),
  entry("EntryOwnershipField", EntryOwnershipField, entryOwnershipFieldStates),
  entry("ChildCosts", ChildCosts, childCostsStates),
  entry("CloseAccount", CloseAccount, closeAccountStates),
  entry("ClosedAccounts", ClosedAccounts, closedAccountsStates),
  entry("BudgetMonthField", BudgetMonthField, budgetMonthFieldStates),
  entry("BudgetDatesForm", BudgetDatesForm, budgetDatesFormStates),
  entry("DatedBudgetLines", DatedBudgetLines, datedBudgetLinesStates),
  entry("DueMonthsField", DueMonthsField, dueMonthsFieldStates),
  entry("PaymentDayField", PaymentDayField, paymentDayFieldStates),
  entry("BudgetPayments", BudgetPayments, budgetPaymentsStates),
  entry("YearlyBills", YearlyBills, yearlyBillsStates),
  entry("DebtList", DebtList, debtListStates),
  entry("PayExtraTool", PayExtraTool, payExtraToolStates),
  entry("MortgageDetails", MortgageDetails, mortgageDetailsStates),
  entry("MortgageEditForm", MortgageEditForm, mortgageEditFormStates),
  entry("BtlOverview", BtlOverview, btlOverviewStates),
  entry("MortgageBesidePension", MortgageBesidePension, mortgageBesidePensionStates),
  entry("MortgageWhatIf", MortgageWhatIf, mortgageWhatIfStates),
  entry("HousingRoomDetails", HousingRoomDetails, housingRoomDetailsStates),
  entry("MortgageEstimateTools", MortgageEstimateTools, mortgageEstimateToolsStates),
  entry("RateChangeTool", RateChangeTool, rateChangeToolStates),
  entry("StampDutyEstimate", StampDutyEstimate, stampDutyEstimateStates),
  entry("PayChangeTool", PayChangeTool, payChangeToolStates),
  entry("ParentalLeavePlanner", ParentalLeavePlanner, parentalLeavePlannerStates),
  entry("PayDetailsForm", PayDetailsForm, payDetailsFormStates),
  entry("ChildBenefit", ChildBenefit, childBenefitStates),
  entry("HoursLog", HoursLog, hoursLogStates),
  entry("AllowanceComparison", AllowanceComparison, allowanceComparisonStates),
  entry("CalculatedFigures", CalculatedFigures, calculatedFiguresStates),
  entry("CopyTaxYearForm", CopyTaxYearForm, copyTaxYearFormStates),
  entry("RateDatesForm", RateDatesForm, rateDatesFormStates),
  entry("YearByYear", YearByYear, yearByYearStates),
  entry("TaxPotCard", TaxPotCard, taxPotCardStates),
  entry("PensionPaymentsCard", PensionPaymentsCard, pensionPaymentsCardStates),
  entry("WorkTimerCard", WorkTimerCard, workTimerCardStates),
  entry("WidgetPreview", WidgetPreview, widgetPreviewStates),
  entry("SavingsList", SavingsList, savingsListStates),
  entry("BreathingRoomLine", BreathingRoomLine, breathingRoomLineStates),
  entry("TaxAllowances", TaxAllowances, taxAllowancesStates),
  entry("SavingsGoals", SavingsGoals, savingsGoalsStates),
  entry("GoalCard", GoalCard, goalCardStates),
  entry("GoalForm", GoalForm, goalFormStates),
  entry("PayoffGoal", PayoffGoal, payoffGoalStates),
  entry("RecordedReturn", RecordedReturn, recordedReturnStates),
  entry("SavingsWhatIf", SavingsWhatIf, savingsWhatIfStates),
  entry("PotList", PotList, potListStates),
  entry("PensionDetails", PensionDetails, pensionDetailsStates),
  entry("OwnPensionDetails", OwnPensionDetails, ownPensionDetailsStates),
  entry("PensionRules", PensionRules, pensionRulesStates),
  entry("ContributionWhatIf", ContributionWhatIf, contributionWhatIfStates),
  entryWithWide(
    "RetirementWhatIf",
    RetirementWhatIfPreview,
    retirementWhatIfStates,
    retirementWhatIfWideStates,
  ),
  entry("RetirementPlanForm", RetirementPlanForm, retirementPlanFormStates),
  entry("RetirementPotChart", RetirementPotChart, retirementPotChartStates),
  entry("RetirementYearList", RetirementYearList, retirementYearListStates),
  entry("RulesDrawer", RulesDrawer, rulesDrawerStates),
  entry("SearchField", SearchField, searchFieldStates),
  entry("SearchLink", SearchLink, searchLinkStates),
  entry("HelpSteps", HelpSteps, helpStepsStates),
  entry("LivingCostsHelp", LivingCostsHelp, livingCostsHelpStates),
  entry("MoneyHelperGuidance", MoneyHelperGuidance, moneyHelperGuidanceStates),
  entry("TaxWorkings", TaxWorkings, taxWorkingsStates),
  entry("PaymentDates", PaymentDates, paymentDatesStates),
  entry("MtdNotice", MtdNotice, mtdNoticeStates),
  entry("TaxRecordList", TaxRecordList, taxRecordListStates),
  entry("TaxReceiptViewer", TaxReceiptViewer, taxReceiptViewerStates),
  entry("OrbBand", OrbBand, orbBandStates),
  entry("DownloadDataSheet", DownloadDataSheetPreview, downloadDataSheetStates),
  entry("LegalReaderSheet", LegalReaderSheetPreview, legalReaderSheetStates),
  entry("ReceiptSourceSheet", ReceiptSourceSheetPreview, receiptSourceSheetStates),
  entry("TaxRecordForm", TaxRecordForm, taxRecordFormStates),
  entry("ToolLeadCard", ToolLeadCard, toolLeadCardStates),
  entry("PensionPaymentForm", PensionPaymentForm, pensionPaymentFormStates),
  entry("ToolList", ToolList, toolListStates),
  entry("ToolOutcome", ToolOutcome, toolOutcomeStates),
  entry("ToolInputs", ToolInputs, toolInputsStates),
  entry("DebtRowsEditor", DebtRowsEditor, debtRowsEditorStates),
  entry("SignedOutAccountPrompt", SignedOutAccountPrompt, signedOutAccountPromptStates),
  entry("AiDataAccessSection", AiDataAccessSection, aiDataAccessSectionStates),
  entry("SendFeedbackForm", SendFeedbackForm, sendFeedbackFormStates),
  entry("McpConnectedApps", McpConnectedApps, mcpConnectedAppsStates),
  entry("McpTokenList", McpTokenList, mcpTokenListStates),
  entry("AiAppSetup", AiAppSetup, aiAppSetupStates),
  entry("WaitingAppCard", WaitingAppCard, waitingAppCardStates),
  entry("WaitingAppRequest", WaitingAppRequest, waitingAppRequestStates),
  entry("DrawIn", DrawInPreview, drawInStates),
  entry("SwipeRow", SwipeRow, swipeRowStates),
  entry("FillBar", FillBar, fillBarStates),
  entry("ProfilePicture", ProfilePicture, profilePictureStates),
  entry("ProgressRing", ProgressRing, progressRingStates),
  entry("HomeEquityLine", HomeEquityLine, homeEquityLineStates),
  entry("OnboardingHeading", OnboardingHeading, onboardingHeadingStates),
  entry("OnboardingStepper", OnboardingStepper, onboardingStepperStates),
  entry("OnboardingTotal", OnboardingTotal, onboardingTotalStates),
  entry("SetupChecklist", SetupChecklist, setupChecklistStates),
  entry("SheetModal", SheetModalPreview, sheetModalStates),
  entry("BudgetPickList", BudgetPickList, budgetPickListStates),
  entry("BudgetSetupWizard", BudgetSetupWizard, budgetSetupWizardStates),
  entry("WorkLogEntryForm", WorkLogEntryForm, workLogEntryFormStates),
  entry("WorkLogList", WorkLogList as ComponentType<WorkLogListProps>, workLogListStates),
  entry("WorkLogFilters", WorkLogFilters, workLogFiltersStates),
  entry("InvoiceWorkPicker", InvoiceWorkPicker, invoiceWorkPickerStates),
  entry("InvoicePreview", InvoicePreview, invoicePreviewStates),
  entry("DraftInvoiceForm", DraftInvoiceForm, draftInvoiceFormStates),
  entry("InvoiceCard", InvoiceCard as ComponentType<InvoiceCardProps>, invoiceCardStates),
  entry("InvoiceEditForm", InvoiceEditForm, invoiceEditFormStates),
  entry("MarkPaidForm", MarkPaidForm, markPaidFormStates),
  entry("InvoicingSettingsForm", InvoicingSettingsForm, invoicingSettingsFormStates),
  entry("CurrencyFields", CurrencyFieldsPreview, currencyFieldsStates),
  entry("BusinessBalanceForm", BusinessBalanceForm, businessBalanceFormStates),
  entry("BusinessDateForm", BusinessDateForm, businessDateFormStates),
  entry("BusinessDoneForm", BusinessDoneForm, businessDoneFormStates),
  entry("BusinessMoneyInForm", BusinessMoneyInForm, businessMoneyInFormStates),
  entry("BusinessCostForm", BusinessCostForm, businessCostFormStates),
  entry("BusinessNameForm", BusinessNameForm, businessNameFormStates),
  entry("BusinessYearForm", BusinessYearForm, businessYearFormStates),
  entry("EarlierMonthForm", EarlierMonthForm, earlierMonthFormStates),
  entry("BusinessPaymentForm", BusinessPaymentForm, businessPaymentFormStates),
  entry("BusinessPersonForm", BusinessPersonForm, businessPersonFormStates),
  entry("BusinessInvite", BusinessInvite, businessInviteStates),
  entry("BusinessJoin", BusinessJoin, businessJoinStates),
  entry("BusinessConfirm", BusinessConfirm, businessConfirmStates),
  entry("BusinessRepayForm", BusinessRepayForm, businessRepayFormStates),
  entry("SplitRow", SplitRow, splitRowStates),
  entry("SharedGroupDetails", SharedGroupDetails, sharedGroupDetailsStates),
  entry("SharedGroupOffer", SharedGroupOffer, sharedGroupOfferStates),
  entry("SplitCostForm", SplitCostForm, splitCostFormStates),
  entry("SplitPaymentForm", SplitPaymentForm, splitPaymentFormStates),
  entry("SplitPersonForm", SplitPersonForm, splitPersonFormStates),
  entry("SplitShareForm", SplitShareForm, splitShareFormStates),
  entry("SplitNewGroupForm", SplitNewGroupForm, splitNewGroupFormStates),
  entry("SplitEditGroupForm", SplitEditGroupForm, splitEditGroupFormStates),
  entry("TickBox", TickBox, tickBoxStates),
  entry("ReviewFieldRow", ReviewFieldRow, reviewFieldRowStates),
  entry("ChangeReviewRow", ChangeReviewRow, changeReviewRowStates),
  entry("ChangeGroupRow", ChangeGroupRow, changeGroupRowStates),
  entry("ImportAccountRow", ImportAccountRow, importAccountRowStates),
  entry("ImportMatchCard", ImportMatchCard, importMatchCardStates),
  entry("ImportMonthRow", ImportMonthRow, importMonthRowStates),
  entry("StillArriving", StillArriving, stillArrivingStates),
  entry("DiscardImport", DiscardImport, discardImportStates),
  entry("ImportListRow", ImportListRow, importListRowStates),
  entry("CommitBar", CommitBar, commitBarStates),
  entry("WarningSheet", WarningSheetPreview, warningSheetStates),
  entry("DeleteChangesSheet", DeleteChangesSheetPreview, deleteChangesSheetStates),
  entry("BusinessDetailsSheet", BusinessDetailsSheetPreview, businessDetailsSheetStates),
  entry("InvoiceStatusSheet", InvoiceStatusSheetPreview, invoiceStatusSheetStates),
];
