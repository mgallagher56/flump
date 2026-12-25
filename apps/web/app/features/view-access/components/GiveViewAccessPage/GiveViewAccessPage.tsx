import type { ViewAccessDto, ViewAccessFiguresDto } from "@flump/api-contract";
import { accessEnds, seesList, VIEW_ACCESS_CHECK, VIEW_ACCESS_FORM } from "@flump/copy/viewAccess";
import { Button, Card, ConfirmDialog, Heading, InlineAlert, PageBody, PageHeader } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { SignInAgainButton } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import type { ViewAccessWrite } from "../../useViewAccessWrite";
import { VIEW_ACCESS_GIVE_PATH } from "../../viewAccess";
import type { ViewAccessChoices, ViewAccessEnd, ViewAccessTicks } from "../../viewAccess";
import { keepViewAccessDraft } from "../../viewAccessDraft";
import type { ViewAccessDraft } from "../../viewAccessDraft";
import { ViewAccessForm } from "../ViewAccessForm/ViewAccessForm";
import type { ViewAccessFormErrors } from "../ViewAccessForm/ViewAccessForm";
import { ViewAccessLinkShown } from "../ViewAccessLinkShown/ViewAccessLinkShown";
import { sees } from "../ViewAccessLinkShown/ViewAccessLinkShown.styles";
import { ViewAccessPreview } from "../ViewAccessPreview/ViewAccessPreview";
import { actions, checkAddress, checkBody, page, points } from "./GiveViewAccessPage.styles";

/** What a write answered: still running, what went wrong, or nothing yet. */
export type WriteState = Pick<ViewAccessWrite, "pending" | "problem" | "error">;

export interface GiveViewAccessPageProps {
  /** The signed-in person, to show them their own figures as a viewer would see them. */
  person: { name: string | null; currency: string };
  taxYears: ReadonlyArray<string>;
  ends: ReadonlyArray<ViewAccessEnd>;
  /** The ticks kept over "Sign in again", or null. */
  draft: ViewAccessDraft | null;
  preview: WriteState & { figures: ViewAccessFiguresDto | null };
  onPreview: (ticks: ViewAccessTicks) => void;
  give: WriteState & { given: { access: ViewAccessDto; link: string } | null };
  onGive: (choices: ViewAccessChoices & { email: string }) => void;
}

/** The first control of each part of the form, where focus goes when that part needs an answer. */
const FIRST_CONTROL: ReadonlyArray<readonly [keyof ViewAccessFormErrors, string]> = [
  ["kind", '[name="view-access-kind"]'],
  ["email", "#view-access-email"],
  ["ticks", "#view-access-ticks input"],
];

function focusFirstWrong(errors: ViewAccessFormErrors) {
  const wrong = FIRST_CONTROL.find(([part]) => errors[part] !== undefined);
  if (wrong) {
    // The form may be coming back in place of the preview.
    requestAnimationFrame(() => document.querySelector<HTMLElement>(wrong[1])?.focus());
  }
}

/** Enough to catch a slip before the check dialog. The server decides what an address is. */
const looksLikeEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

/**
 * Giving view-only access, on one page: who it is for, what they can see and until when, a look at
 * what they will see, a check of the address, and then the link, shown once.
 */
export const GiveViewAccessPage: FC<GiveViewAccessPageProps> = ({
  person,
  taxYears,
  ends,
  draft,
  preview,
  onPreview,
  give,
  onGive,
}) => {
  const [choices, setChoices] = useState<ViewAccessChoices>({
    kind: draft?.kind ?? null,
    parts: draft?.parts ?? [],
    taxYears: draft?.taxYears.filter((year) => taxYears.includes(year)) ?? [],
    months: draft?.months ?? 3,
  });
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<ViewAccessFormErrors>({});
  const [looking, setLooking] = useState(false);
  const [checking, setChecking] = useState(false);
  // An earlier try's error is not about what is asked now.
  const [tried, setTried] = useState(false);

  const nothingTicked = choices.parts.length + choices.taxYears.length === 0;
  const tickErrors: ViewAccessFormErrors = nothingTicked
    ? { ticks: VIEW_ACCESS_FORM.nothingTicked }
    : {};
  const endsOn = ends.find(({ months }) => months === choices.months)?.endsOn ?? "";

  const look = () => {
    setErrors(tickErrors);
    focusFirstWrong(tickErrors);
    if (!nothingTicked) {
      setLooking(true);
      onPreview({ parts: choices.parts, taxYears: choices.taxYears });
    }
  };
  const check = () => {
    const found: ViewAccessFormErrors = {
      ...(choices.kind === null && { kind: VIEW_ACCESS_FORM.kindMissing }),
      ...(!looksLikeEmail(email) && { email: VIEW_ACCESS_FORM.emailInvalid }),
      ...tickErrors,
    };
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setLooking(false);
      focusFirstWrong(found);
      return;
    }
    setTried(false);
    setChecking(true);
  };

  if (give.given) {
    return (
      <PageBody>
        <div className={page()}>
          <ViewAccessLinkShown {...give.given} />
        </div>
      </PageBody>
    );
  }

  const makeButton = (
    <Button onClick={check} variant="primary">
      {VIEW_ACCESS_FORM.make}
    </Button>
  );
  const needsSignIn = give.problem === "recent-login";
  return (
    <PageBody>
      {looking && !preview.pending && preview.figures ? (
        <ViewAccessPreview
          {...person}
          endsOn={endsOn}
          figures={preview.figures}
          onBack={() => setLooking(false)}
        >
          {makeButton}
        </ViewAccessPreview>
      ) : (
        <div className={page()} data-testid="view-access-give" id="view-access-give">
          <PageHeader
            description={VIEW_ACCESS_FORM.giveLead}
            orbs="settings"
            title={VIEW_ACCESS_FORM.giveTitle}
          />
          {draft ? <InlineAlert tone="info">{VIEW_ACCESS_FORM.kept}</InlineAlert> : null}
          <ViewAccessForm
            choices={choices}
            email={{ value: email, onChange: setEmail }}
            ends={ends}
            errors={errors}
            keepsEnd={null}
            onChange={(change) => setChoices({ ...choices, ...change })}
            taxYears={taxYears}
          />
          <Card className={checkBody()} grain="standard">
            <Heading as="h2" size="md">
              {VIEW_ACCESS_FORM.before}
            </Heading>
            <ul className={points()}>
              {VIEW_ACCESS_FORM.safety.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </Card>
          {preview.error && looking && !preview.pending ? (
            <InlineAlert tone="danger">{preview.error}</InlineAlert>
          ) : null}
          <div className={actions()}>
            <Button onClick={look} pending={preview.pending} variant="outline">
              {VIEW_ACCESS_FORM.preview}
            </Button>
            {makeButton}
          </div>
        </div>
      )}
      <ConfirmDialog
        cancelLabel={VIEW_ACCESS_CHECK.cancel}
        confirmLabel={VIEW_ACCESS_FORM.make}
        description={
          <span className={checkBody()}>
            <strong className={checkAddress()}>{email.trim()}</strong>
            <span>{VIEW_ACCESS_CHECK.only}</span>
            <ul className={sees()}>
              {seesList(choices).map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <span>{accessEnds(endsOn)}</span>
          </span>
        }
        error={
          !tried || give.pending ? null : needsSignIn ? VIEW_ACCESS_FORM.signInToGive : give.error
        }
        errorAction={
          needsSignIn ? (
            <SignInAgainButton
              onCleared={() => keepViewAccessDraft({ ...choices, accessId: null })}
              returnPath={VIEW_ACCESS_GIVE_PATH}
            />
          ) : undefined
        }
        id="view-access-check-dialog"
        onConfirm={() => {
          setTried(true);
          onGive({ ...choices, email: email.trim() });
        }}
        onOpenChange={setChecking}
        open={checking}
        pending={give.pending}
        scope="bulk"
        title={VIEW_ACCESS_CHECK.title}
      />
    </PageBody>
  );
};
