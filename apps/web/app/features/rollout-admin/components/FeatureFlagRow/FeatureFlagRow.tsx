import { FEATURE_NAME, FEATURE_REVIEW_STEPS } from "@flump/api-contract";
import type { AdminFeatureDto, FeatureKey, FeatureState } from "@flump/api-contract";
import {
  Button,
  Checkbox,
  DisclosurePanel,
  Icon,
  InlineAlert,
  SegmentedControl,
  VisuallyHidden,
} from "@repo/ui";
import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import type { FC } from "react";
import { useFetcher } from "react-router";
import {
  changesForEveryone,
  formatRolloutDate,
  missingSteps,
  ROLLOUT_ACTION,
  STATE_FETCHER_PREFIX,
  STATE_LABEL,
  STATE_OPTIONS,
  versionOf,
} from "../../rolloutAdmin";
import type { SignInAgain } from "../../rolloutAdmin";
import { AddReviewForm } from "../AddReviewForm/AddReviewForm";
import type { AddReviewValues } from "../AddReviewForm/AddReviewForm";
import { ReviewChecklist } from "../ReviewChecklist/ReviewChecklist";
import { StateChangeDialog } from "../StateChangeDialog/StateChangeDialog";
import {
  flagBlock,
  flagChevron,
  flagDetails,
  flagMeta,
  flagName,
  flagRow,
  flagRowLine,
  flagSaveNote,
  flagState,
  flagSteps,
  flagSubheading,
} from "./FeatureFlagRow.styles";

export const STATE_SAVE_ERROR = "We could not save the state. Nothing has changed. Try again.";
const REVIEW_SAVE_ERROR = "We could not record the step. Try again.";
const DELETE_ERROR = "We could not delete that record. It is still here. Try again.";

interface ActionResult {
  success: boolean;
  error?: string;
}

export interface FeatureFlagRowProps {
  feature: AdminFeatureDto;
  /** Today's UK date (YYYY-MM-DD), the latest date a step can be recorded on. */
  today: string;
  signInAgain: SignInAgain;
  /** Ticked, to change it together with other areas. */
  selected: boolean;
  onSelectedChange: (selected: boolean) => void;
  /** Whether the area shows its review steps: the list opens one at a time. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called as a new state is sent, so the list can keep the row in view. */
  onStateChange?: () => void;
  /**
   * Called when a change could not be saved, and again when that no longer stands. Pass the same
   * function on every render.
   */
  onStateFailed?: (key: FeatureKey, failed: boolean) => void;
  /** Out of the search or filter: kept, but not shown. */
  hidden?: boolean;
  /** A change to several areas is being saved: this row's state waits for it. */
  busy?: boolean;
}

/** "The default is On. You set this on 4 Dec 2026." */
function savedLine(feature: AdminFeatureDto): string {
  const isDefault = feature.state === feature.defaultState;
  const defaultPart = isDefault
    ? `This is the default (${STATE_LABEL[feature.defaultState]}).`
    : `The default is ${STATE_LABEL[feature.defaultState]}.`;
  const savedPart =
    feature.saved && feature.updatedAt
      ? ` You set this on ${formatRolloutDate(feature.updatedAt)}.`
      : " You have not set it.";
  return `${defaultPart}${savedPart}`;
}

/**
 * One area on the rollout page, on one line: a tick box, its state as a choice that saves when
 * pressed, and how many review steps are recorded. That count opens the checklist and the form to
 * record a step. A change that reaches everyone is confirmed first. A state change sends the
 * version it read (If-Match), so a change made elsewhere is refused and the page reloads.
 */
export const FeatureFlagRow: FC<FeatureFlagRowProps> = ({
  feature,
  today,
  signInAgain,
  selected,
  onSelectedChange,
  open,
  onOpenChange,
  onStateChange,
  onStateFailed,
  hidden = false,
  busy = false,
}) => {
  // One fetcher per kind of change, keyed by area, so each shows its own outcome.
  const stateUpdate = useFetcher<ActionResult>({ key: `${STATE_FETCHER_PREFIX}${feature.key}` });
  const review = useFetcher<ActionResult>({ key: `rollout-review-${feature.key}` });
  const remove = useFetcher<ActionResult>({ key: `rollout-delete-${feature.key}` });
  const name = FEATURE_NAME[feature.key];
  const [asking, setAsking] = useState<FeatureState | null>(null);

  // The review steps are drawn from the first time they are opened, then kept with what was typed.
  const [everOpen, setEverOpen] = useState(open);
  if (open && !everOpen) {
    setEverOpen(true);
  }

  // A fresh, empty form after each recorded step.
  const [formRound, setFormRound] = useState(0);
  const [seenReview, setSeenReview] = useState<ActionResult | undefined>(undefined);
  if (review.state === "idle" && review.data !== seenReview) {
    setSeenReview(review.data);
    if (review.data?.success) {
      setFormRound((round) => round + 1);
    }
  }

  const failure = (fetcher: { state: string; data?: ActionResult }, fallback: string) =>
    fetcher.state === "idle" && fetcher.data && !fetcher.data.success
      ? (fetcher.data.error ?? fallback)
      : null;
  // A change to several areas makes this row's own last result old news.
  const [oldResult, setOldResult] = useState<ActionResult | undefined>(undefined);
  if (busy && stateUpdate.data !== oldResult) {
    setOldResult(stateUpdate.data);
  }
  const resultStands = stateUpdate.data !== oldResult;
  const stateError = resultStands ? failure(stateUpdate, STATE_SAVE_ERROR) : null;
  const reviewError = failure(review, REVIEW_SAVE_ERROR);
  const removeError = failure(remove, DELETE_ERROR);
  const actionFor = (error: string | null) =>
    error === signInAgain.message ? signInAgain.action : undefined;
  const saving = stateUpdate.state !== "idle";
  // The state being saved shows at once; a refused save falls back to the saved one.
  const sending = STATE_OPTIONS.find(({ value }) => value === stateUpdate.formData?.get("state"));
  const shownState = sending?.value ?? feature.state;
  const saveNote = saving ? "Saving…" : resultStands && stateUpdate.data?.success ? "Saved" : "";

  const stateFailed = stateError !== null;
  useEffect(() => {
    onStateFailed?.(feature.key, stateFailed);
  }, [feature.key, onStateFailed, stateFailed]);

  const recorded = FEATURE_REVIEW_STEPS.length - missingSteps(feature.reviews).length;
  const detailsId = `rollout-${feature.key}-details`;

  const saveState = (state: FeatureState) => {
    const fields = { intent: "setState", key: feature.key, state };
    const version = versionOf(feature);
    onStateChange?.();
    void stateUpdate.submit(version ? { ...fields, version } : fields, {
      method: "POST",
      action: ROLLOUT_ACTION,
    });
  };

  const chooseState = (state: FeatureState) => {
    // A second change would send the version the first one is replacing.
    if (saving || busy || state === feature.state) {
      return;
    }
    if (changesForEveryone([feature], state)) {
      setAsking(state);
    } else {
      saveState(state);
    }
  };

  const addReview = (values: AddReviewValues) => {
    void review.submit(
      { intent: "addReview", key: feature.key, ...values },
      { method: "POST", action: ROLLOUT_ACTION },
    );
  };

  const deleteReview = (id: string) => {
    void remove.submit(
      { intent: "deleteReview", key: feature.key, id },
      { method: "POST", action: ROLLOUT_ACTION },
    );
  };

  return (
    <li className={flagRow()} hidden={hidden} id={`rollout-${feature.key}`}>
      <div className={flagRowLine()}>
        <Checkbox
          checked={selected}
          className={flagName()}
          label={name}
          onChange={(event) => onSelectedChange(event.target.checked)}
        />
        <Button
          className={flagSteps()}
          aria-controls={detailsId}
          aria-expanded={open}
          size="sm"
          type="button"
          variant="ghost"
          onClick={() => onOpenChange(!open)}
        >
          {`${recorded} of ${FEATURE_REVIEW_STEPS.length} steps`}
          <VisuallyHidden>{` recorded for ${name}`}</VisuallyHidden>
          <span className={flagChevron({ open })}>
            <Icon icon={ChevronDown} size="sm" />
          </span>
        </Button>
        <div className={flagState()}>
          <SegmentedControl
            hideLegend
            id={`rollout-${feature.key}-state`}
            legend={`State of ${name}`}
            options={STATE_OPTIONS}
            value={shownState}
            onValueChange={chooseState}
          />
          <output className={flagSaveNote()}>{saveNote}</output>
        </div>
      </div>
      {stateError ? (
        <InlineAlert action={actionFor(stateError)} tone="danger">
          {stateError}
        </InlineAlert>
      ) : null}

      <DisclosurePanel keepMounted className={flagDetails()} id={detailsId} open={open}>
        {everOpen ? (
          <>
            <p className={flagMeta()}>{savedLine(feature)}</p>
            <div className={flagBlock()}>
              <h2 className={flagSubheading()}>Review steps</h2>
              <ReviewChecklist
                featureName={name}
                pendingId={
                  remove.state !== "idle" ? String(remove.formData?.get("id") ?? "") : null
                }
                reviews={feature.reviews}
                onDelete={deleteReview}
              />
              {removeError ? (
                <InlineAlert action={actionFor(removeError)} tone="danger">
                  {removeError}
                </InlineAlert>
              ) : null}
            </div>
            <div className={flagBlock()}>
              <h2 className={flagSubheading()}>Record a step</h2>
              <AddReviewForm
                error={reviewError}
                errorAction={actionFor(reviewError)}
                featureName={name}
                idPrefix={`rollout-${feature.key}-review`}
                key={formRound}
                pending={review.state !== "idle"}
                today={today}
                onSubmit={addReview}
              />
            </div>
          </>
        ) : null}
      </DisclosurePanel>

      <StateChangeDialog
        features={[feature]}
        to={asking}
        onCancel={() => setAsking(null)}
        onConfirm={(state) => {
          setAsking(null);
          saveState(state);
        }}
      />
    </li>
  );
};
