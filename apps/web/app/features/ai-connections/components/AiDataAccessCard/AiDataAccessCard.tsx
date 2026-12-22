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
import { useState } from "react";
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

const sameSets = (a: ReadonlyArray<AiDataSet>, b: ReadonlyArray<AiDataSet>) =>
  a.length === b.length && a.every((set) => b.includes(set));

/**
 * What AI can use (Settings > Connect AI, owner 20 Dec 2026): one switch per data set and the
 * names and details switch, all off until the person turns them on, saved together with Save.
 * Turning names and details on asks first; turning it off does not. A set whose area is not open
 * to the person is not offered, and a choice saved for it earlier is kept as it was.
 *
 * The parent remounts the card on each new saved version, so the switches start from what is saved.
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
  const saved = access?.dataSets ?? [];
  const [chosen, setChosen] = useState<ReadonlyArray<AiDataSet>>(saved);
  const [showDetails, setShowDetails] = useState(access?.showPersonalDetails ?? false);
  const [confirmingDetails, setConfirmingDetails] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A set not offered (its area is closed) keeps its saved choice: only what is shown changes.
  const next = AI_DATA_SETS.filter((set) =>
    offeredSets.includes(set) ? chosen.includes(set) : saved.includes(set),
  );
  const changed =
    access !== null && (!sameSets(next, saved) || showDetails !== access.showPersonalDetails);

  const toggleSet = (set: AiDataSet, on: boolean) => {
    setError(null);
    setChosen((prev) =>
      on ? [...prev.filter((s) => s !== set), set] : prev.filter((s) => s !== set),
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave({ dataSets: next, showPersonalDetails: showDetails });
      toast?.({ title: AI_DATA_ACCESS.saved, tone: "positive" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setError(message === DATA_ACCESS_CONFLICT ? DATA_ACCESS_CONFLICT : DATA_ACCESS_SAVE_FAILED);
    } finally {
      setSaving(false);
    }
  };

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
          {offeredSets.map((set) => (
            <Switch
              checked={chosen.includes(set)}
              data-testid={`ai-data-set-${set}`}
              disabled={saving}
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
            checked={showDetails}
            data-testid="ai-show-personal-details"
            disabled={saving}
            hint={AI_DATA_ACCESS.detailsHint}
            id="ai-show-personal-details"
            label={AI_DATA_ACCESS.detailsLabel}
            onChange={(e) => {
              setError(null);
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

        <FormActions>
          {error === DATA_ACCESS_CONFLICT ? (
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
          ) : null}
          <Button
            data-testid="ai-data-access-save"
            disabled={!changed}
            id="ai-data-access-save"
            pending={saving}
            size="sm"
            type="button"
            variant="primary"
            onClick={() => void handleSave()}
          >
            {AI_DATA_ACCESS.save}
          </Button>
        </FormActions>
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
