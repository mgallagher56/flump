import { VIEW_ACCESS_KINDS } from "@flump/api-contract";
import type { ViewAccessMonths } from "@flump/api-contract";
import {
  lastDay,
  monthsLabel,
  taxYearTick,
  VIEW_ACCESS_FORM,
  VIEW_ACCESS_KIND_LABEL,
  VIEW_ACCESS_PART,
} from "@flump/copy/viewAccess";
import {
  Checkbox,
  controlProps,
  FormField,
  InlineAlert,
  RadioCardGroup,
  Text,
  TextInput,
} from "@repo/ui";
import { useId } from "react";
import type { FC } from "react";
import { oneOf } from "~/utils/optionValue";
import type { ViewAccessChoices, ViewAccessEnd } from "../../viewAccess";
import { form, taxLegend, taxTicks, ticks, ticksLegend } from "./ViewAccessForm.styles";

/** The parts in the order the viewer's page shows them. */
const PARTS = ["pay", "accounts", "budget"] as const;
const KEEP = "keep";

/** What is wrong, by the field it belongs to. */
export interface ViewAccessFormErrors {
  kind?: string;
  email?: string;
  ticks?: string;
}

export interface ViewAccessFormProps {
  choices: ViewAccessChoices;
  onChange: (change: Partial<ViewAccessChoices>) => void;
  /** Who it is for, asked once: absent when an access is being changed. */
  email?: { value: string; onChange: (value: string) => void };
  /** The tax years that can be ticked, newest first. */
  taxYears: ReadonlyArray<string>;
  ends: ReadonlyArray<ViewAccessEnd>;
  /** The day an access already ends, which it can keep. Null for a new one. */
  keepsEnd: string | null;
  errors: ViewAccessFormErrors;
}

const toggled = <T,>(all: ReadonlyArray<T>, item: T, on: boolean): Array<T> =>
  on ? [...all, item] : all.filter((other) => other !== item);

/** Who can look, what they can see and until when. Nothing is ticked to start with. */
export const ViewAccessForm: FC<ViewAccessFormProps> = ({
  choices,
  onChange,
  email,
  taxYears,
  ends,
  keepsEnd,
  errors,
}) => {
  const id = useId();
  const errorId = `${id}-ticks-error`;
  const taxHintId = `${id}-tax-hint`;
  const described = errors.ticks ? { "aria-describedby": errorId, invalid: true } : {};
  const endOptions = [
    ...(keepsEnd === null
      ? []
      : [{ value: KEEP, label: VIEW_ACCESS_FORM.keepEnd, description: lastDay(keepsEnd) }]),
    ...ends.map(({ months, endsOn }) => ({
      value: String(months),
      label: monthsLabel(months),
      description: lastDay(endsOn),
    })),
  ];
  const chooseEnd = (value: string) => {
    const chosen: ViewAccessMonths | undefined = ends.find(
      ({ months }) => String(months) === value,
    )?.months;
    onChange({ months: chosen ?? null });
  };
  return (
    <div className={form()}>
      {email ? (
        <>
          <RadioCardGroup
            {...(errors.kind && { error: errors.kind })}
            id="view-access-kind"
            legend={VIEW_ACCESS_FORM.who}
            onValueChange={(value) => onChange({ kind: oneOf(VIEW_ACCESS_KINDS, value) ?? null })}
            options={VIEW_ACCESS_KINDS.map((kind) => ({
              value: kind,
              label: VIEW_ACCESS_KIND_LABEL[kind],
            }))}
            value={choices.kind ?? ""}
          />
          <FormField
            {...(errors.email && { error: errors.email })}
            hint={VIEW_ACCESS_FORM.emailHint}
            id="view-access-email"
            label={VIEW_ACCESS_FORM.email}
          >
            {(field) => (
              <TextInput
                {...controlProps(field)}
                // Another person's address: never filled in with the giver's own.
                autoComplete="off"
                inputMode="email"
                maxLength={254}
                onChange={(event) => email.onChange(event.currentTarget.value)}
                type="email"
                value={email.value}
              />
            )}
          </FormField>
        </>
      ) : null}
      <fieldset className={ticks()} id="view-access-ticks">
        <legend className={ticksLegend()}>{VIEW_ACCESS_FORM.sees}</legend>
        {errors.ticks ? (
          <InlineAlert id={errorId} tone="danger">
            {errors.ticks}
          </InlineAlert>
        ) : null}
        {PARTS.map((part) => (
          <Checkbox
            {...described}
            checked={choices.parts.includes(part)}
            hint={VIEW_ACCESS_PART[part].hint}
            id={`view-access-part-${part}`}
            key={part}
            label={VIEW_ACCESS_PART[part].label}
            onChange={(event) =>
              onChange({ parts: toggled(choices.parts, part, event.currentTarget.checked) })
            }
          />
        ))}
        {taxYears.length > 0 ? (
          <fieldset className={taxTicks()}>
            <legend className={taxLegend()}>{VIEW_ACCESS_FORM.taxTitle}</legend>
            <Text color="secondary" id={taxHintId} textStyle="body.sm">
              {VIEW_ACCESS_FORM.taxHint}
            </Text>
            {taxYears.map((year) => (
              <Checkbox
                {...described}
                aria-describedby={errors.ticks ? `${errorId} ${taxHintId}` : taxHintId}
                checked={choices.taxYears.includes(year)}
                id={`view-access-year-${year.replace("/", "-")}`}
                key={year}
                label={taxYearTick(year)}
                onChange={(event) =>
                  onChange({
                    taxYears: toggled(choices.taxYears, year, event.currentTarget.checked),
                  })
                }
              />
            ))}
          </fieldset>
        ) : null}
      </fieldset>
      <RadioCardGroup
        id="view-access-ends"
        legend={VIEW_ACCESS_FORM.ends}
        onValueChange={chooseEnd}
        options={endOptions}
        value={choices.months === null ? KEEP : String(choices.months)}
      />
    </div>
  );
};
