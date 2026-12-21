import { AI_DATA_SET_DESCRIPTION, AI_DATA_SET_NAME, AI_DATA_SETS } from "@flump/api-contract";
import type { AiDataAccessResponse, AiDataSet } from "@flump/api-contract";
import { ShieldCheck } from "@flump/icons/web";
import {
  Button,
  Card,
  ConfirmDialog,
  FormActions,
  PageSection,
  Switch,
  useOptionalToast,
} from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { sectionCard, statusText } from "~/features/settings/settings.styles";
import type { AiDataAccessChoice } from "../../useAiDataAccess";
import { DATA_ACCESS_CONFLICT, DATA_ACCESS_SAVE_FAILED } from "../../useAiDataAccess";
import { dataSetLegend, dataSetList, detailsBlock, dialogBody } from "./AiDataAccessCard.styles";

/**
 * The words of "What AI can use", shared with the phone's Connect AI screen
 * (`apps/mobile/src/copy/connectAi.ts`, pinned by `connectAiCopyParity.test.tsx`).
 */
export const AI_DATA_ACCESS_COPY = {
  title: "What AI can use",
  description: "Choose what an AI assistant can read. Nothing is shared until you turn it on.",
  dataSetsLabel: "Data AI can read",
  detailsLabel: "Show names and details",
  detailsHint:
    "Off by default. While it is off, AI sees generic labels in place of names and your own descriptions.",
  save: "Save",
  saved: "Saved",
  saveFailed: DATA_ACCESS_SAVE_FAILED,
  conflict: DATA_ACCESS_CONFLICT,
  reload: "Reload",
  loading: "Loading what AI can use",
  loadFailed: "We could not load what AI can use. Try again in a moment.",
  tryAgain: "Try again",
  dialogTitle: "Show names and details to AI?",
  dialogShares:
    "AI will see account and provider names, budget and record names, work descriptions, client names and what each savings goal is for.",
  dialogNever: "AI never sees client email or postal addresses, your notes or your receipts.",
  dialogConfirm: "Show names and details",
  dialogCancel: "Keep them hidden",
} as const;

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
      toast?.({ title: AI_DATA_ACCESS_COPY.saved, tone: "positive" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setError(message === DATA_ACCESS_CONFLICT ? DATA_ACCESS_CONFLICT : DATA_ACCESS_SAVE_FAILED);
    } finally {
      setSaving(false);
    }
  };

  let body;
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
            {AI_DATA_ACCESS_COPY.loadFailed}
          </p>
          <FormActions>
            <Button size="sm" type="button" variant="outline" onClick={onReload}>
              {AI_DATA_ACCESS_COPY.tryAgain}
            </Button>
          </FormActions>
        </>
      ) : (
        <p
          className={statusText()}
          aria-busy="true"
          data-testid="ai-data-access-loading"
          id="ai-data-access-loading"
        >
          {AI_DATA_ACCESS_COPY.loading}
        </p>
      );
  } else {
    body = (
      <>
        <fieldset className={dataSetList()} data-testid="ai-data-sets" id="ai-data-sets">
          <legend className={dataSetLegend()}>{AI_DATA_ACCESS_COPY.dataSetsLabel}</legend>
          {offeredSets.map((set) => (
            <Switch
              checked={chosen.includes(set)}
              data-testid={`ai-data-set-${set}`}
              disabled={saving}
              hint={AI_DATA_SET_DESCRIPTION[set]}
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
            hint={AI_DATA_ACCESS_COPY.detailsHint}
            id="ai-show-personal-details"
            label={AI_DATA_ACCESS_COPY.detailsLabel}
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
              {AI_DATA_ACCESS_COPY.reload}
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
            {AI_DATA_ACCESS_COPY.save}
          </Button>
        </FormActions>
      </>
    );
  }

  return (
    <PageSection
      description={AI_DATA_ACCESS_COPY.description}
      headingId="ai-data-access-heading"
      icon={ShieldCheck}
      id={AI_DATA_ACCESS_ANCHOR}
      title={AI_DATA_ACCESS_COPY.title}
      tone="neutral"
    >
      <Card grain="standard" className={sectionCard()}>
        {body}
      </Card>

      <ConfirmDialog
        scope="bulk"
        cancelLabel={AI_DATA_ACCESS_COPY.dialogCancel}
        confirmLabel={AI_DATA_ACCESS_COPY.dialogConfirm}
        description={
          <div className={dialogBody()}>
            <p>{AI_DATA_ACCESS_COPY.dialogShares}</p>
            <p>{AI_DATA_ACCESS_COPY.dialogNever}</p>
          </div>
        }
        id="ai-show-details-dialog"
        open={confirmingDetails}
        title={AI_DATA_ACCESS_COPY.dialogTitle}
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
