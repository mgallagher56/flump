import { AI_DATA_SET_NAME, AI_DATA_SETS, aiDataSetDescription } from "@flump/api-contract";
import type { AiDataAccessResponse, AiDataSet } from "@flump/api-contract";
import { AI_DATA_ACCESS } from "@flump/copy/connectAi";
import { ShieldCheck } from "@flump/icons/web";
import {
  Button,
  Card,
  ConfirmDialog,
  FormActions,
  PageSection,
  PendingReveal,
  Switch,
  useOptionalToast,
} from "@repo/ui";
import { useRef, useState } from "react";
import type { FC, ReactNode } from "react";
import { sectionCard, statusText } from "~/features/settings/settings.styles";
import { useUkRules } from "~/hooks/useUkRules";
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
}

/**
 * What AI can use (Settings > Connect AI, owner 20 Dec 2026): one switch per data set and the
 * names and details switch, all off until the person turns them on, each saved as it is switched.
 * Turning names and details on asks first; turning it off does not. A set whose area is not open
 * to the person is not offered, unless it is already on: then it can be turned off here.
 *
 * The switches show the choice being saved, then what is saved; a failed save puts them back.
 */
export const AiDataAccessCard: FC<AiDataAccessCardProps> = ({
  access,
  status,
  offeredSets,
  onSave,
  onReload,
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
      setError(message === DATA_ACCESS_CONFLICT ? DATA_ACCESS_CONFLICT : DATA_ACCESS_SAVE_FAILED);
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

        {error ? (
          <p
            className={statusText({ tone: "danger" })}
            data-testid="ai-data-access-error"
            id="ai-data-access-error"
            role="alert"
          >
            {error}
          </p>
        ) : null}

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
      </>
    );
  }

  return (
    <PageSection
      description={
        shown.dataSets.length > 0 ? AI_DATA_ACCESS.descriptionSharing : AI_DATA_ACCESS.description
      }
      headingId="ai-data-access-heading"
      icon={ShieldCheck}
      id={AI_DATA_ACCESS_ANCHOR}
      title={AI_DATA_ACCESS.title}
      tone="neutral"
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
