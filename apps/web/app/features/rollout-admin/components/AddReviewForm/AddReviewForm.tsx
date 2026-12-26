import {
  FEATURE_REVIEW_LINK_MAX,
  FEATURE_REVIEW_NAME_MAX,
  FEATURE_REVIEW_NOTE_MAX,
  FeatureReviewStep,
} from "@flump/api-contract";
import {
  Button,
  controlProps,
  DatePicker,
  FormField,
  InlineAlert,
  Select,
  TextInput,
} from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent, ReactNode } from "react";
import { STEP_OPTIONS } from "../../rolloutAdmin";
import { addReviewActions, addReviewFields, addReviewForm } from "./AddReviewForm.styles";

export const CHECKED_BY_ERROR = "Enter who checked it.";
const DATE_ERROR = "Choose the date it was checked.";
export const LINK_ERROR = "Enter a link that starts with https://";

export interface AddReviewValues {
  step: FeatureReviewStep;
  checkedBy: string;
  checkedOn: string;
  link: string;
  note: string;
}

export interface AddReviewFormProps {
  /** Makes the field ids unique on a page with a form per area. */
  idPrefix: string;
  /** The area's name, which names the form. */
  featureName: string;
  /** Today's UK date (YYYY-MM-DD): the date it starts on and the latest it allows. */
  today: string;
  onSubmit: (values: AddReviewValues) => void;
  pending?: boolean;
  /** The save's error, if it failed. */
  error?: string | null;
  errorAction?: ReactNode;
}

/**
 * Records one review step for an area: the step, who checked it, the date (today by default, never
 * later), and an optional link and note. Checked here first, and again by the server.
 */
export const AddReviewForm: FC<AddReviewFormProps> = ({
  idPrefix,
  featureName,
  today,
  onSubmit,
  pending = false,
  error = null,
  errorAction,
}) => {
  const [step, setStep] = useState<string>(STEP_OPTIONS[0].value);
  const [checkedBy, setCheckedBy] = useState("");
  const [checkedOn, setCheckedOn] = useState(today);
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);

  const by = checkedBy.trim();
  const linkValue = link.trim();
  const byError = tried && by === "" ? CHECKED_BY_ERROR : undefined;
  const dateError = tried && (checkedOn === "" || checkedOn > today) ? DATE_ERROR : undefined;
  const linkError =
    tried && linkValue !== "" && !/^https:\/\/\S+$/.test(linkValue) ? LINK_ERROR : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    const parsedStep = FeatureReviewStep.safeParse(step);
    const linkOk = linkValue === "" || /^https:\/\/\S+$/.test(linkValue);
    if (
      pending ||
      !parsedStep.success ||
      by === "" ||
      checkedOn === "" ||
      checkedOn > today ||
      !linkOk
    ) {
      return;
    }
    onSubmit({
      step: parsedStep.data,
      checkedBy: by,
      checkedOn,
      link: linkValue,
      note: note.trim(),
    });
  };

  return (
    <form
      aria-label={`Record a step for ${featureName}`}
      className={addReviewForm()}
      noValidate
      onSubmit={submit}
    >
      <div className={addReviewFields()}>
        <FormField id={`${idPrefix}-step`} label="Step">
          {(field) => (
            <Select
              {...controlProps(field)}
              options={STEP_OPTIONS}
              value={step}
              onChange={(event) => setStep(event.target.value)}
            />
          )}
        </FormField>
        <FormField error={byError} id={`${idPrefix}-checked-by`} label="Checked by" required>
          {(field) => (
            <TextInput
              {...controlProps(field)}
              autoComplete="name"
              maxLength={FEATURE_REVIEW_NAME_MAX}
              value={checkedBy}
              onChange={(event) => setCheckedBy(event.target.value)}
            />
          )}
        </FormField>
        <FormField error={dateError} id={`${idPrefix}-checked-on`} label="Date checked" required>
          {(field) => (
            <DatePicker
              {...controlProps(field)}
              clearable={false}
              max={today}
              value={checkedOn}
              onValueChange={setCheckedOn}
            />
          )}
        </FormField>
        <FormField error={linkError} id={`${idPrefix}-link`} label="Link" optional>
          {(field) => (
            <TextInput
              {...controlProps(field)}
              autoComplete="off"
              inputMode="url"
              maxLength={FEATURE_REVIEW_LINK_MAX}
              placeholder="https://"
              type="url"
              value={link}
              onChange={(event) => setLink(event.target.value)}
            />
          )}
        </FormField>
        <FormField id={`${idPrefix}-note`} label="Note" optional>
          {(field) => (
            <TextInput
              {...controlProps(field)}
              autoComplete="off"
              maxLength={FEATURE_REVIEW_NOTE_MAX}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          )}
        </FormField>
      </div>
      {error ? (
        <InlineAlert action={errorAction} tone="danger">
          {error}
        </InlineAlert>
      ) : null}
      <div className={addReviewActions()}>
        <Button disabled={pending} size="sm" type="submit" variant="outline">
          {pending ? "Saving…" : "Record step"}
        </Button>
      </div>
    </form>
  );
};
