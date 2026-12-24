import {
  describeJointLiabilityNotice,
  describeJointWholeValue,
  HOME_FORM_COPY,
  homeEquityOwed,
  homeFormSections,
  MORTGAGE_REPAYMENT_OPTIONS,
  PROPERTY_SUBTYPE_OPTIONS,
} from "@flump/finance-engine";
import type {
  AccountOwnership,
  HomeFormSectionId,
  HomeFormState,
  HomeKind,
  HomePairChoices,
} from "@flump/finance-engine";
import {
  Button,
  controlProps,
  CurrencyInput,
  DatePicker,
  FormField,
  PercentInput,
  Select,
  Switch,
  TextInput,
  WholeNumberInput,
} from "@repo/ui";
import type { FC, ReactNode } from "react";
import { HeldBeforeField } from "~/features/accounts/components/HeldBeforeField/HeldBeforeField";
import { JointOwnershipFields } from "~/features/accounts/components/JointOwnershipFields/JointOwnershipFields";
import { HomeEquityLine } from "~/features/mortgage/components/HomeEquityLine/HomeEquityLine";
import { kindOptionsFor } from "~/utils/buyToLetOffers";
import {
  homeDeleteMortgageRow,
  homeFieldPair,
  homeNote,
  homeSection,
  homeSectionLegend,
  homeSubheading,
} from "./HomeFormFields.styles";

const C = HOME_FORM_COPY;

export interface HomeFormFieldsProps {
  state: HomeFormState;
  onChange: (patch: Partial<HomeFormState>) => void;
  /** What needs fixing before a save, by field. */
  errors?: Partial<Record<"name" | "mortgageName", string>>;
  /** Ownership shows (partner mode, or a joint row): the account form's rule. */
  showsOwnership: boolean;
  /** A mortgage is saved: no switch, and "Delete the mortgage" instead of turning it off. */
  savedMortgage: boolean;
  /** The property is saved, so its "already owned" switch is about when it was added. */
  savedProperty: boolean;
  onDeleteMortgage?: () => void;
  /** The link select (`homePairChoices`), the row chosen and what a choice does. */
  choices?: HomePairChoices;
  chosenId?: string;
  onChoose?: (id: string) => void;
  /** The add form's type select, shown under the name. */
  typeSelect?: ReactNode;
  /** The line naming the property's other mortgages (`otherMortgagesNote`), when it has some. */
  otherMortgagesNote?: string | null;
  /**
   * Offer "Rental property" as a kind: the landlord switch is on (`offersBuyToLet`). A property
   * already saved as a rental keeps its kind either way.
   */
  offersRental?: boolean;
}

const numberOrNull = (text: string): number | null => (text === "" ? null : Number(text));
const asText = (value: number | null): string => (value === null ? "" : String(value));

/** One row's ownership and share, each change applied to both together. */
const ownershipFields = (
  ownership: AccountOwnership,
  sharePercent: number | null,
  apply: (ownership: AccountOwnership, sharePercent: number | null) => void,
) => (
  <JointOwnershipFields
    ownership={ownership}
    sharePercent={sharePercent}
    onOwnershipChange={(next) => apply(next, sharePercent)}
    onSharePercentChange={(v) => apply(ownership, v)}
  />
);

const isHomeKind = (value: string): value is HomeKind =>
  value === "" || value === "home" || value === "rental";

/**
 * The combined home form's fields (owner, 10 December 2026: "Two rows, one form"): about the
 * property, what it is worth, who it belongs to and its mortgage. The words and the sections come
 * from the engine (`home-form.ts`), the same on mobile. The parent holds the state and saves it.
 */
export const HomeFormFields: FC<HomeFormFieldsProps> = ({
  state,
  onChange,
  errors = {},
  showsOwnership,
  savedMortgage,
  savedProperty,
  onDeleteMortgage,
  choices,
  chosenId = "",
  onChoose,
  typeSelect,
  otherMortgagesNote,
  offersRental = true,
}) => {
  const sections = homeFormSections({ showsOwnership });
  const headingOf = (id: HomeFormSectionId): string | undefined =>
    sections.find((section) => section.id === id)?.heading;
  const rental = state.kind === "rental";
  const mortgageOwnership: AccountOwnership = state.splitOwnership
    ? state.mortgageOwnership
    : state.ownership;
  const mortgageShare = state.splitOwnership ? state.mortgageSharePercent : state.sharePercent;
  const propertyShare = state.ownership === "joint" ? state.sharePercent : null;
  const linkSelect = (side: "property" | "mortgage") =>
    choices?.side === side && choices.options.length > 0 && onChoose ? (
      <FormField label={side === "property" ? C.whichProperty : C.whichMortgage}>
        {(field) => (
          <Select
            {...controlProps(field)}
            name={side === "property" ? "pairPropertyId" : "pairMortgageId"}
            options={[
              { value: "", label: C.notLinked },
              ...choices.options.map((o) => ({ value: o.id, label: o.name || side })),
            ]}
            value={chosenId}
            onChange={(e) => onChoose(e.target.value)}
          />
        )}
      </FormField>
    ) : null;
  const liabilityNotice = describeJointLiabilityNotice({
    type: "Mortgage",
    ownership: mortgageOwnership,
  });

  return (
    <>
      <fieldset
        className={homeSection()}
        data-testid="home-form-section-about"
        id="home-form-section-about"
      >
        <legend className={homeSectionLegend()}>{headingOf("about")}</legend>
        <FormField error={errors.name} label={C.name}>
          {(field) => (
            <TextInput
              {...controlProps(field)}
              name="name"
              value={state.name}
              onChange={(e) => onChange({ name: e.target.value })}
            />
          )}
        </FormField>
        {typeSelect}
        <FormField label={C.kind}>
          {(field) => (
            <Select
              {...controlProps(field)}
              name="homeKind"
              options={[
                ...(state.kind === "" ? [{ value: "", label: "Not set" }] : []),
                ...kindOptionsFor(PROPERTY_SUBTYPE_OPTIONS, offersRental, state.kind),
              ]}
              value={state.kind}
              onChange={(e) => {
                if (isHomeKind(e.target.value)) {
                  onChange({ kind: e.target.value });
                }
              }}
            />
          )}
        </FormField>
      </fieldset>

      <fieldset
        className={homeSection()}
        data-testid="home-form-section-worth"
        id="home-form-section-worth"
      >
        <legend className={homeSectionLegend()}>{headingOf("worth")}</legend>
        {linkSelect("property")}
        <FormField
          hint={[
            C.valueHint,
            describeJointWholeValue(
              { type: "Property", ownership: state.ownership, sharePercent: propertyShare },
              "value",
            ),
          ]
            .filter(Boolean)
            .join(" ")}
          label={C.value}
        >
          {(field) => (
            <CurrencyInput
              {...controlProps(field)}
              min={0}
              name="homeValue"
              value={numberOrNull(state.value)}
              onValueChange={(v) => onChange({ value: asText(v) })}
            />
          )}
        </FormField>
        {/* With no value there is no property row to ask about. */}
        {savedProperty || state.value !== "" || !state.splitHeldBefore ? (
          <HeldBeforeField
            checked={state.heldBefore}
            editing={savedProperty}
            type="Property"
            onChange={(heldBefore) => onChange({ heldBefore })}
          />
        ) : null}
        {state.hasMortgage && !rental ? (
          <HomeEquityLine
            homeSharePercent={propertyShare}
            homeValue={numberOrNull(state.value)}
            mortgageBalance={homeEquityOwed(state.owed)}
            mortgageSharePercent={mortgageOwnership === "joint" ? mortgageShare : null}
          />
        ) : null}
      </fieldset>

      {headingOf("ownership") ? (
        <fieldset
          className={homeSection()}
          data-testid="home-form-section-ownership"
          id="home-form-section-ownership"
        >
          <legend className={homeSectionLegend()}>{headingOf("ownership")}</legend>
          {state.splitOwnership ? (
            <>
              <p
                className={homeNote()}
                data-testid="home-form-shares-differ"
                id="home-form-shares-differ"
                role="note"
              >
                {C.sharesDiffer}
              </p>
              <h3 className={homeSubheading()}>{C.propertyShare}</h3>
              {ownershipFields(state.ownership, state.sharePercent, (ownership, sharePercent) =>
                onChange({ ownership, sharePercent }),
              )}
              <h3 className={homeSubheading()}>{C.mortgageShare}</h3>
              {ownershipFields(
                state.mortgageOwnership,
                state.mortgageSharePercent,
                (mortgageOwnership, mortgageSharePercent) =>
                  onChange({ mortgageOwnership, mortgageSharePercent }),
              )}
            </>
          ) : (
            ownershipFields(state.ownership, state.sharePercent, (ownership, sharePercent) =>
              onChange({ ownership, sharePercent }),
            )
          )}
          {state.hasMortgage && liabilityNotice ? (
            <p className={homeNote()} role="note">
              {liabilityNotice}
            </p>
          ) : null}
        </fieldset>
      ) : null}

      <fieldset
        className={homeSection()}
        data-testid="home-form-section-mortgage"
        id="home-form-section-mortgage"
      >
        <legend className={homeSectionLegend()}>{headingOf("mortgage")}</legend>
        {linkSelect("mortgage")}
        {otherMortgagesNote ? (
          <p
            className={homeNote()}
            data-testid="home-form-other-mortgages"
            id="home-form-other-mortgages"
            role="note"
          >
            {otherMortgagesNote}
          </p>
        ) : null}
        {savedMortgage ? null : (
          <Switch
            checked={state.hasMortgage}
            data-testid="home-form-has-mortgage"
            id="home-form-has-mortgage"
            label={C.hasMortgage}
            name="hasMortgage"
            onChange={(e) => onChange({ hasMortgage: e.target.checked })}
          />
        )}
        {state.hasMortgage ? (
          <>
            <FormField error={errors.mortgageName} label={C.mortgageName}>
              {(field) => (
                <TextInput
                  {...controlProps(field)}
                  name="mortgageName"
                  value={state.mortgageName}
                  onChange={(e) => onChange({ mortgageName: e.target.value })}
                />
              )}
            </FormField>
            <FormField
              hint={
                describeJointWholeValue(
                  {
                    type: "Mortgage",
                    ownership: mortgageOwnership,
                    sharePercent: mortgageOwnership === "joint" ? mortgageShare : null,
                  },
                  "amount owed",
                ) ?? undefined
              }
              label={C.owed}
            >
              {(field) => (
                <CurrencyInput
                  {...controlProps(field)}
                  min={0}
                  name="owed"
                  value={numberOrNull(state.owed)}
                  onValueChange={(v) => onChange({ owed: asText(v) })}
                />
              )}
            </FormField>
            {state.splitHeldBefore ? (
              <HeldBeforeField
                checked={state.mortgageHeldBefore}
                editing={savedMortgage}
                name="mortgageHeldBefore"
                type="Mortgage"
                onChange={(mortgageHeldBefore) => onChange({ mortgageHeldBefore })}
              />
            ) : null}
            {!savedMortgage && numberOrNull(state.value) === null ? (
              <p
                className={homeNote()}
                data-testid="home-form-no-value-note"
                id="home-form-no-value-note"
                role="note"
              >
                {C.noValueNote}
              </p>
            ) : null}
            <FormField label={C.rate}>
              {(field) => (
                <PercentInput
                  {...controlProps(field)}
                  max={100}
                  min={0}
                  name="interestRate"
                  value={numberOrNull(state.interestRate)}
                  onValueChange={(v) => onChange({ interestRate: asText(v) })}
                />
              )}
            </FormField>
            <FormField label={C.monthly}>
              {(field) => (
                <CurrencyInput
                  {...controlProps(field)}
                  min={0}
                  name="monthlyPayment"
                  value={numberOrNull(state.monthlyPayment)}
                  onValueChange={(v) => onChange({ monthlyPayment: asText(v) })}
                />
              )}
            </FormField>
            <FormField label={C.repaid}>
              {(field) => (
                <Select
                  {...controlProps(field)}
                  name="repaymentType"
                  options={[{ value: "", label: "Not set" }, ...MORTGAGE_REPAYMENT_OPTIONS]}
                  value={state.repaymentType}
                  onChange={(e) => onChange({ repaymentType: e.target.value })}
                />
              )}
            </FormField>
            <div className={homeFieldPair()}>
              <FormField label={C.yearsLeft}>
                {(field) => (
                  <WholeNumberInput
                    {...controlProps(field)}
                    max={50}
                    min={0}
                    name="termYears"
                    value={numberOrNull(state.termYears)}
                    onValueChange={(v) => onChange({ termYears: asText(v) })}
                  />
                )}
              </FormField>
              <FormField label={C.months}>
                {(field) => (
                  <WholeNumberInput
                    {...controlProps(field)}
                    max={11}
                    min={0}
                    name="termExtraMonths"
                    value={numberOrNull(state.termExtraMonths)}
                    onValueChange={(v) => onChange({ termExtraMonths: asText(v) })}
                  />
                )}
              </FormField>
            </div>
            <FormField label={C.fixedRateEnds}>
              {(field) => (
                <DatePicker
                  {...controlProps(field)}
                  clearable
                  name="fixedRateEndDate"
                  value={state.fixedRateEndDate}
                  onValueChange={(v) => onChange({ fixedRateEndDate: v })}
                />
              )}
            </FormField>
          </>
        ) : null}
        {savedMortgage && onDeleteMortgage ? (
          <div className={homeDeleteMortgageRow()}>
            <Button
              data-testid="home-form-delete-mortgage"
              id="home-form-delete-mortgage"
              type="button"
              variant="dangerSubtle"
              onClick={onDeleteMortgage}
            >
              {C.deleteMortgage}
            </Button>
          </div>
        ) : null}
      </fieldset>
    </>
  );
};
