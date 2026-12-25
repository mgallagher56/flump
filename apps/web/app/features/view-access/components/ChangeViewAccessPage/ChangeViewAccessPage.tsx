import type { ViewAccessDto, ViewAccessFiguresDto } from "@flump/api-contract";
import {
  accessName,
  stoppedMessage,
  VIEW_ACCESS_FORM,
  VIEW_ACCESS_SETTINGS,
} from "@flump/copy/viewAccess";
import { Button, InlineAlert, PageBody, PageHeader } from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { SignInAgainButton } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import { ticksChanged, VIEW_ACCESS_GIVE_PATH, VIEW_ACCESS_SETTINGS_PATH } from "../../viewAccess";
import type { ViewAccessChoices, ViewAccessEnd, ViewAccessTicks } from "../../viewAccess";
import { keepViewAccessDraft } from "../../viewAccessDraft";
import type { ViewAccessDraft } from "../../viewAccessDraft";
import type { WriteState } from "../GiveViewAccessPage/GiveViewAccessPage";
import { actions, page } from "../GiveViewAccessPage/GiveViewAccessPage.styles";
import { ViewAccessForm } from "../ViewAccessForm/ViewAccessForm";
import { ViewAccessPreview } from "../ViewAccessPreview/ViewAccessPreview";
import { focused } from "../ViewAccessPreview/ViewAccessPreview.styles";

/** Only what to add, what to remove and a new end, so another tab's change is never undone. */
export type ViewAccessChange = ReturnType<typeof ticksChanged> & Pick<ViewAccessChoices, "months">;

export interface ChangeViewAccessPageProps {
  person: { name: string | null; currency: string };
  access: ViewAccessDto;
  /** The tax years that have records now, newest first. */
  taxYears: ReadonlyArray<string>;
  ends: ReadonlyArray<ViewAccessEnd>;
  draft: ViewAccessDraft | null;
  preview: WriteState & { figures: ViewAccessFiguresDto | null };
  onPreview: (ticks: ViewAccessTicks) => void;
  save: WriteState & { saved: boolean };
  onSave: (change: ViewAccessChange) => void;
  stop: WriteState & { stopped: boolean };
  onStop: () => void;
}

/** What was done, in the form's place, and the way back to the list. */
const Done: FC<{ words: string; more?: string }> = ({ words, more }) => {
  const message = useRef<HTMLDivElement>(null);
  useEffect(() => message.current?.focus(), []);
  return (
    <>
      <div className={focused()} ref={message} tabIndex={-1}>
        <InlineAlert tone="positive" title={words}>
          {more}
        </InlineAlert>
      </div>
      <div className={actions()}>
        <Button asChild variant="primary">
          <Link to={VIEW_ACCESS_SETTINGS_PATH}>{VIEW_ACCESS_FORM.toSettings}</Link>
        </Button>
      </div>
    </>
  );
};

/** Changing what one person can see, or until when, on the form that gave them access. */
export const ChangeViewAccessPage: FC<ChangeViewAccessPageProps> = ({
  person,
  access,
  taxYears,
  ends,
  draft,
  preview,
  onPreview,
  save,
  onSave,
  stop,
  onStop,
}) => {
  const [choices, setChoices] = useState<ViewAccessChoices>({
    kind: access.kind,
    parts: draft?.parts ?? access.parts,
    taxYears: draft?.taxYears ?? access.taxYears,
    months: draft?.months ?? null,
  });
  const [looking, setLooking] = useState(false);
  const [askedForNothing, setAskedForNothing] = useState(false);

  // Nothing here can be changed once it has ended, from here or another tab.
  const ended = access.status === "ended";
  const nothingTicked = choices.parts.length + choices.taxYears.length === 0;
  const nothingLeft = (askedForNothing && nothingTicked) || save.problem === "nothing-left";
  // A year ticked before can lose its records, and can still be taken away.
  const years = [...new Set([...taxYears, ...access.taxYears])].sort().reverse();
  const endsOn = ends.find(({ months }) => months === choices.months)?.endsOn ?? access.endsOn;

  const look = () => {
    setAskedForNothing(true);
    if (!nothingTicked) {
      setLooking(true);
      onPreview({ parts: choices.parts, taxYears: choices.taxYears });
    }
  };
  const keep = () => {
    setAskedForNothing(true);
    setLooking(false);
    if (!nothingTicked) {
      onSave({ ...ticksChanged(access, choices), months: choices.months });
    }
  };

  const saveButton = (
    <Button onClick={keep} pending={save.pending} variant="primary">
      {VIEW_ACCESS_FORM.save}
    </Button>
  );
  if (looking && !preview.pending && preview.figures) {
    return (
      <PageBody>
        <ViewAccessPreview
          {...person}
          endsOn={endsOn}
          figures={preview.figures}
          onBack={() => setLooking(false)}
        >
          {saveButton}
        </ViewAccessPreview>
      </PageBody>
    );
  }
  const failed = (looking && preview.error) || (nothingLeft ? null : save.error) || stop.error;
  return (
    <PageBody>
      <div className={page()} data-testid="view-access-change" id="view-access-change">
        <PageHeader
          description={accessName(access)}
          orbs="settings"
          title={VIEW_ACCESS_FORM.changeTitle}
        />
        {stop.stopped ? (
          <Done words={stoppedMessage(access)} />
        ) : save.saved ? (
          <Done more={VIEW_ACCESS_FORM.savedNote} words={VIEW_ACCESS_FORM.saved} />
        ) : ended ? (
          <Done words={VIEW_ACCESS_FORM.ended} />
        ) : (
          <>
            {draft ? <InlineAlert tone="info">{VIEW_ACCESS_FORM.keptChange}</InlineAlert> : null}
            <ViewAccessForm
              choices={choices}
              ends={ends}
              errors={{}}
              keepsEnd={access.endsOn}
              onChange={(change) => setChoices({ ...choices, ...change })}
              taxYears={years}
            />
            {nothingLeft ? (
              <InlineAlert
                action={
                  <Button onClick={onStop} pending={stop.pending} size="sm" variant="outline">
                    {VIEW_ACCESS_SETTINGS.stop}
                  </Button>
                }
                tone="warning"
              >
                {VIEW_ACCESS_FORM.nothingLeft}
              </InlineAlert>
            ) : null}
            {save.problem === "recent-login" ? (
              <InlineAlert
                action={
                  <SignInAgainButton
                    onCleared={() => keepViewAccessDraft({ ...choices, accessId: access.id })}
                    returnPath={VIEW_ACCESS_GIVE_PATH}
                  />
                }
                tone="danger"
              >
                {VIEW_ACCESS_FORM.signInToChange}
              </InlineAlert>
            ) : failed ? (
              <InlineAlert tone="danger">{failed}</InlineAlert>
            ) : null}
            <div className={actions()}>
              <Button onClick={look} pending={preview.pending} variant="outline">
                {VIEW_ACCESS_FORM.preview}
              </Button>
              {saveButton}
            </div>
          </>
        )}
      </div>
    </PageBody>
  );
};
