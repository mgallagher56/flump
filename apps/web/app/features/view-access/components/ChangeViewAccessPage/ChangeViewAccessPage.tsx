import type { ViewAccessDto } from "@flump/api-contract";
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
import {
  applyTickChange,
  ticksChanged,
  VIEW_ACCESS_GIVE_PATH,
  VIEW_ACCESS_SETTINGS_PATH,
} from "../../viewAccess";
import type {
  ViewAccessChoices,
  ViewAccessEnd,
  ViewAccessTickChange,
  ViewAccessTicks,
} from "../../viewAccess";
import type { ViewAccessDraft } from "../../viewAccessDraft";
import type { PreviewState, WriteState } from "../GiveViewAccessPage/GiveViewAccessPage";
import { actions, page } from "../GiveViewAccessPage/GiveViewAccessPage.styles";
import { ViewAccessForm } from "../ViewAccessForm/ViewAccessForm";
import { ViewAccessPreview } from "../ViewAccessPreview/ViewAccessPreview";
import { focused } from "../ViewAccessPreview/ViewAccessPreview.styles";

/** Only what to add, what to remove and a new end, so another tab's change is never undone. */
type ViewAccessChange = ViewAccessTickChange & Pick<ViewAccessChoices, "months">;

export interface ChangeViewAccessPageProps {
  person: { name: string | null; currency: string };
  access: ViewAccessDto;
  /** The tax years that have records now, newest first. */
  taxYears: ReadonlyArray<string>;
  ends: ReadonlyArray<ViewAccessEnd>;
  draft: ViewAccessDraft | null;
  preview: PreviewState;
  onPreview: (ticks: ViewAccessTicks) => void;
  save: WriteState & { saved: boolean };
  onSave: (change: ViewAccessChange) => void;
  stop: WriteState & { stopped: boolean };
  onStop: () => void;
  /** Called on "Sign in again", with what was ticked and unticked to keep over it. */
  onSignInAgain: (kept: ViewAccessDraft) => void;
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
  onSignInAgain,
}) => {
  // A year ticked before can lose its records, and can still be taken away.
  const years = [...new Set([...taxYears, ...access.taxYears])].sort().reverse();
  const [choices, setChoices] = useState<ViewAccessChoices>(() => {
    const ticked = draft ? applyTickChange(access, draft) : access;
    return {
      kind: access.kind,
      parts: ticked.parts,
      taxYears: ticked.taxYears.filter((year) => years.includes(year)),
      months: draft?.months ?? null,
    };
  });
  const top = useRef<HTMLDivElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const [looking, setLooking] = useState(false);
  const [askedForNothing, setAskedForNothing] = useState(false);
  // Ticks changed since the last save: what it said about them may have been put right.
  const [changed, setChanged] = useState(false);

  // Nothing here can be changed once it has ended, from here or another tab.
  const ended = access.status === "ended";
  const nothingTicked = choices.parts.length + choices.taxYears.length === 0;
  const nothingLeft =
    (askedForNothing && nothingTicked) || (!changed && save.problem === "nothing-left");
  const saveError = changed || nothingLeft ? null : save.error;
  const endsOn = ends.find(({ months }) => months === choices.months)?.endsOn ?? access.endsOn;

  // The form, or what the save said, takes the place of what had focus.
  useEffect(() => {
    if (save.problem !== null) {
      result.current?.focus();
    }
  }, [save.problem, save.error]);

  const change = (part: Partial<ViewAccessChoices>) => {
    const next = { ...choices, ...part };
    setChoices(next);
    setChanged(changed || part.parts !== undefined || part.taxYears !== undefined);
    setAskedForNothing(askedForNothing && next.parts.length + next.taxYears.length === 0);
  };
  const toForm = () => {
    setLooking(false);
    requestAnimationFrame(() => top.current?.focus());
  };
  const look = () => {
    setAskedForNothing(true);
    if (!nothingTicked) {
      setLooking(true);
      onPreview({ parts: choices.parts, taxYears: choices.taxYears });
    }
  };
  const keep = () => {
    setAskedForNothing(true);
    setChanged(false);
    if (looking) {
      toForm();
    }
    if (!nothingTicked) {
      onSave({ ...ticksChanged(access, choices), months: choices.months });
    }
  };

  const saveButton = (
    <Button onClick={keep} pending={save.pending} variant="primary">
      {VIEW_ACCESS_FORM.save}
    </Button>
  );
  if (looking && !preview.pending && preview.shown) {
    return (
      <PageBody>
        <ViewAccessPreview {...person} endsOn={endsOn} {...preview.shown} onBack={toForm}>
          {saveButton}
        </ViewAccessPreview>
      </PageBody>
    );
  }
  const failed = (looking && preview.error) || saveError || stop.error;
  return (
    <PageBody>
      <div className={page()} data-testid="view-access-change" id="view-access-change">
        <div className={focused()} ref={top} tabIndex={-1}>
          <PageHeader
            description={accessName(access)}
            orbs="settings"
            title={VIEW_ACCESS_FORM.changeHeading}
          />
        </div>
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
              onChange={change}
              taxYears={years}
            />
            {nothingLeft || save.problem === "recent-login" || failed ? (
              <div className={focused()} ref={result} tabIndex={-1}>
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
                        onCleared={() =>
                          onSignInAgain({
                            accessId: access.id,
                            kind: null,
                            months: choices.months,
                            ...ticksChanged(access, choices),
                          })
                        }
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
              </div>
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
