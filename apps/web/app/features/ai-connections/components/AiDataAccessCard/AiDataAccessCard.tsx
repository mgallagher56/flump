import { AI_DATA_SET_NAME, AI_DATA_SETS, aiDataSetDescription } from "@flump/api-contract";
import type { AiDataAccessResponse, AiDataSet } from "@flump/api-contract";
import { AI_DATA_ACCESS } from "@flump/copy/connectAi";
import { ShieldCheck } from "@flump/icons/web";
import {
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  FormActions,
  PageSection,
  PendingReveal,
  Switch,
  useOptionalToast,
} from "@repo/ui";
import { useRef, useState } from "react";
import type { FC, ReactNode } from "react";
import { sectionCard, statusText } from "~/components/structure/sectionLayout.styles";
import { useUkRules } from "~/hooks/useUkRules";
import { isRecentLoginRequired } from "~/services/backend-error";
import type { AiDataAccessChoice } from "../../useAiDataAccess";
import { DATA_ACCESS_CONFLICT, DATA_ACCESS_SAVE_FAILED } from "../../useAiDataAccess";
import { dataSetLegend, dataSetList, detailsBlock, dialogBody } from "./AiDataAccessCard.styles";

/** The anchor "What AI can use" is reached by, from the Connect AI section's notice. */
export const AI_DATA_ACCESS_ANCHOR = "ai-data-access";

export interface AiDataAccessCardProps {
  /** The saved choices; null while loading or when the read failed. */
  access: AiDataAccessResponse | null;
  status: "loading" | "ready" | "failed";
  /** The sets whose area is open to the person (`offeredAiDataSets`), in settings order. */
  offeredSets: ReadonlyArray<AiDataSet>;
  /** Saves the whole choice; throws an Error whose message is safe to show. */
  onSave: (choice: AiDataAccessChoice) => Promise<void>;
  /** Reads the saved choices again. */
  onReload: () => void;
  signInAgain: { message: string; action: ReactNode };
  /** Beside the heading: the set-up step this section is. */
  titleAddon?: ReactNode;
}

/**
 * What AI can use (Settings > Connect AI): one switch for all AI access (owner, 24 Dec 2026), off
 * until the person turns it on. On shares every set offered with names hidden; off shares nothing
 * and hides names again. The line under it says what is shared, and a button opens the detail: one
 * switch per data set and the names and details switch, each saved as it is switched. Turning names
 * and details on asks first; turning it off does not. A set whose area is not open to the person is
 * not offered, unless it is already on: then it can be turned off here.
 *
 * The switches show the choice being saved, then what is saved; a failed save puts them back.
 */
export const AiDataAccessCard: FC<AiDataAccessCardProps> = ({
  access,
  status,
  offeredSets,
  onSave,
  onReload,
  signInAgain,
  titleAddon,
}) => {
  const toast = useOptionalToast()?.toast;
  const ukRules = useUkRules();
  const saved: AiDataAccessChoice = {
    dataSets: access?.dataSets ?? [],
    showPersonalDetails: access?.showPersonalDetails ?? false,
  };
  /** The choice on screen while it saves; null shows what is saved. */
  const [choice, setChoice] = useState<AiDataAccessChoice | null>(null);
  const shown = choice ?? saved;
  const [confirmingDetails, setConfirmingDetails] = useState(false);
  const [choosing, setChoosing] = useState(false);
  /** What was shared before the last switch went off here, so turning it back on shares no more. */
  const [setsBefore, setSetsBefore] = useState<ReadonlyArray<AiDataSet> | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A finished reload takes an old error away. New choices alone do not, as a failed save can read
  // them back and still have an error to show.
  const [readStatus, setReadStatus] = useState(status);
  if (readStatus !== status) {
    setReadStatus(status);
    if (status === "ready") {
      setError(null);
    }
  }
  // A set that is shared always has its switch, even when its area has closed since.
  const listedSets = AI_DATA_SETS.filter(
    (set) => offeredSets.includes(set) || saved.dataSets.includes(set),
  );

  // Saves go one at a time, as each needs the version the one before it gave. A switch turned
  // while one is on its way waits here, and only the latest choice is sent.
  const wanted = useRef<AiDataAccessChoice | null>(null);
  const saving = useRef(false);

  const save = async (next: AiDataAccessChoice) => {
    const from = wanted.current ?? saved;
    if (next.dataSets.length === 0 && from.dataSets.length > 0) {
      setSetsBefore(from.dataSets);
    }
    wanted.current = next;
    setChoice(next);
    setError(null);
    if (saving.current) {
      return;
    }
    saving.current = true;
    try {
      while (wanted.current) {
        const sending: AiDataAccessChoice = wanted.current;
        // One at a time on purpose (see above).
        await onSave(sending);
        if (wanted.current === sending) {
          wanted.current = null;
        }
      }
      toast?.({ title: AI_DATA_ACCESS.saved, tone: "positive" });
    } catch (error) {
      wanted.current = null;
      const message = error instanceof Error ? error.message : "";
      setError(
        isRecentLoginRequired(error)
          ? signInAgain.message
          : message === DATA_ACCESS_CONFLICT
            ? DATA_ACCESS_CONFLICT
            : DATA_ACCESS_SAVE_FAILED,
      );
    } finally {
      saving.current = false;
      setChoice(null);
    }
  };

  const toggleSet = (set: AiDataSet, on: boolean) => {
    const from = wanted.current ?? saved;
    void save({
      ...from,
      dataSets: AI_DATA_SETS.filter((s) => (s === set ? on : from.dataSets.includes(s))),
    });
  };

  const setShowDetails = (showPersonalDetails: boolean) =>
    void save({ ...(wanted.current ?? saved), showPersonalDetails });

  /** What the one switch shares when it is turned on. */
  const setsToShare = setsBefore ?? offeredSets;
  const switchAll = (on: boolean): void => {
    void save({ dataSets: on ? setsToShare : [], showPersonalDetails: false });
  };

  const anyOn = shown.dataSets.length > 0;
  const problem = error ? (
    <>
      <p
        className={statusText({ tone: "danger" })}
        data-testid="ai-data-access-error"
        id="ai-data-access-error"
        role="alert"
      >
        {error}
      </p>
      {error === DATA_ACCESS_CONFLICT ? (
        <FormActions>
          <Button
            data-testid="ai-data-access-reload"
            id="ai-data-access-reload"
            size="sm"
            type="button"
            variant="outline"
            onClick={onReload}
          >
            {AI_DATA_ACCESS.reload}
          </Button>
        </FormActions>
      ) : null}
      {error === signInAgain.message ? signInAgain.action : null}
    </>
  ) : null;

  let body: ReactNode;
  if (access === null) {
    body =
      status === "failed" ? (
        <>
          <p
            className={statusText({ tone: "danger" })}
            data-testid="ai-data-access-load-error"
            id="ai-data-access-load-error"
            role="alert"
          >
            {AI_DATA_ACCESS.loadFailed}
          </p>
          <FormActions>
            <Button size="sm" type="button" variant="outline" onClick={onReload}>
              {AI_DATA_ACCESS.tryAgain}
            </Button>
          </FormActions>
        </>
      ) : null;
  } else {
    body = (
      <>
        <Switch
          checked={anyOn}
          data-testid="ai-access-all"
          hint={
            anyOn
              ? AI_DATA_ACCESS.allHintOn(
                  shown.dataSets.map((set) => AI_DATA_SET_NAME[set]),
                  shown.showPersonalDetails,
                )
              : AI_DATA_ACCESS.allHintOff(setsToShare.map((set) => AI_DATA_SET_NAME[set]))
          }
          id="ai-access-all"
          label={AI_DATA_ACCESS.allLabel}
          onChange={(e) => switchAll(e.target.checked)}
        />
        <div>
          <Button
            data-testid="ai-access-choose"
            id="ai-access-choose"
            size="sm"
            type="button"
            variant="outline"
            onClick={() => setChoosing(true)}
          >
            {AI_DATA_ACCESS.choose}
          </Button>
        </div>
        {choosing ? null : problem}
      </>
    );
  }

  return (
    <PageSection
      description={AI_DATA_ACCESS.description}
      headingId="ai-data-access-heading"
      icon={ShieldCheck}
      id={AI_DATA_ACCESS_ANCHOR}
      title={AI_DATA_ACCESS.title}
      titleAddon={titleAddon}
      tone="teal"
    >
      <Card grain="standard" className={sectionCard()}>
        <PendingReveal
          className={sectionCard()}
          fallback={<p className={statusText()}>{AI_DATA_ACCESS.loading}</p>}
          id="ai-data-access-loading"
          pending={access === null && status !== "failed"}
        >
          {body}
        </PendingReveal>
      </Card>

      <Dialog
        description={AI_DATA_ACCESS.chooseDescription}
        footer={
          <Button
            data-testid="ai-access-choose-done"
            id="ai-access-choose-done"
            type="button"
            variant="primary"
            onClick={() => setChoosing(false)}
          >
            {AI_DATA_ACCESS.chooseDone}
          </Button>
        }
        id="ai-access-choose-dialog"
        open={choosing && access !== null}
        title={AI_DATA_ACCESS.choose}
        onOpenChange={setChoosing}
      >
        <fieldset className={dataSetList()} data-testid="ai-data-sets" id="ai-data-sets">
          <legend className={dataSetLegend()}>{AI_DATA_ACCESS.dataSetsLabel}</legend>
          {listedSets.map((set) => (
            <Switch
              checked={shown.dataSets.includes(set)}
              data-testid={`ai-data-set-${set}`}
              hint={aiDataSetDescription(set, ukRules)}
              id={`ai-data-set-${set}`}
              key={set}
              label={AI_DATA_SET_NAME[set]}
              onChange={(e) => toggleSet(set, e.target.checked)}
            />
          ))}
        </fieldset>

        <div className={detailsBlock()}>
          <Switch
            checked={shown.showPersonalDetails}
            data-testid="ai-show-personal-details"
            hint={AI_DATA_ACCESS.detailsHint}
            id="ai-show-personal-details"
            label={AI_DATA_ACCESS.detailsLabel}
            onChange={(e) => {
              // Showing names asks first; hiding them is always safe and needs no confirm.
              if (e.target.checked) {
                setConfirmingDetails(true);
              } else {
                setShowDetails(false);
              }
            }}
          />
        </div>
        {problem}
      </Dialog>

      <ConfirmDialog
        scope="bulk"
        cancelLabel={AI_DATA_ACCESS.dialogCancel}
        confirmLabel={AI_DATA_ACCESS.dialogConfirm}
        description={
          <div className={dialogBody()}>
            <p>{AI_DATA_ACCESS.dialogShares}</p>
            <p>{AI_DATA_ACCESS.dialogNever}</p>
          </div>
        }
        id="ai-show-details-dialog"
        open={confirmingDetails}
        title={AI_DATA_ACCESS.dialogTitle}
        onConfirm={() => {
          setShowDetails(true);
          setConfirmingDetails(false);
        }}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmingDetails(false);
          }
        }}
      />
    </PageSection>
  );
};
