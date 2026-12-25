import type { ViewAccessDto } from "@flump/api-contract";
import {
  accessName,
  accessState,
  changeLabel,
  lookedLine,
  seesList,
  stoppedMessage,
  stopLabel,
  VIEW_ACCESS_KIND_LABEL,
  VIEW_ACCESS_SETTINGS,
} from "@flump/copy/viewAccess";
import { Eye } from "@flump/icons/web";
import { Button, Card, CollapsibleDrawer, Heading, InlineAlert, PageSection, Text } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { useEffect, useRef, useState } from "react";
import type { FC, ReactNode } from "react";
import { Link, useFetcher, useRevalidator } from "react-router";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import {
  changeAccessPath,
  VIEW_ACCESS_GIVE_PATH,
  VIEW_ACCESS_INTENT,
  VIEW_LIST_PATH,
} from "../../viewAccess";
import type { ViewAccessActionData, ViewAccessState } from "../../viewAccess";
import { sees } from "../ViewAccessLinkShown/ViewAccessLinkShown.styles";
import { focused } from "../ViewAccessPreview/ViewAccessPreview.styles";
import { accessCard, accessList, accessWords, rowActions, stack } from "./ViewAccessSection.styles";

export interface ViewAccessSectionProps {
  /** Who can look; null when it could not be read. */
  viewAccess: ViewAccessState;
}

/** One access: who, until when, what they can see and the days they looked. */
const Access: FC<{ access: ViewAccessDto; children?: ReactNode }> = ({ access, children }) => (
  <li>
    <Card className={accessCard()} grain="standard">
      <div className={accessWords()}>
        <Heading as="h3" size="sm">
          {accessName(access)}
        </Heading>
        <Text color="secondary" textStyle="body.sm">
          {VIEW_ACCESS_KIND_LABEL[access.kind]}
        </Text>
        <Text tabular>{accessState(access)}</Text>
        {access.status === "waiting" ? null : <Text tabular>{lookedLine(access)}</Text>}
        <div>
          <Text>
            {access.status === "ended" ? VIEW_ACCESS_SETTINGS.couldSee : VIEW_ACCESS_SETTINGS.sees}
          </Text>
          <ul className={sees()}>
            {seesList(access).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
      {children}
    </Card>
  </li>
);

/** The list could not be read: says so, with a way to read it again. */
const NotLoaded: FC<{ onTryAgain: () => void }> = ({ onTryAgain }) => {
  const { revalidate, state } = useRevalidator();
  return (
    <InlineAlert
      action={
        <Button
          onClick={() => {
            onTryAgain();
            void revalidate();
          }}
          pending={state === "loading"}
          size="sm"
          variant="outline"
        >
          {VIEW_ACCESS_SETTINGS.tryAgain}
        </Button>
      }
      tone="danger"
    >
      {VIEW_ACCESS_SETTINGS.unavailable}
    </InlineAlert>
  );
};

/**
 * Settings, Data: who can look at the person's finances, until when, and the way to stop it. While
 * view-only access is off there is nothing here unless access was given, or whether it was could not
 * be read. The list and Stop still work then. Stopping is one press: no question, no sign-in.
 */
export const ViewAccessSection: FC<ViewAccessSectionProps> = ({ viewAccess }) => {
  // Not known counts as off, as in the area gate.
  const on = useRolloutFeatures()?.includes("viewAccess") ?? false;
  const fetcher = useFetcher<ViewAccessActionData>();
  // Kept from the press: an unopened link's row is gone once it has stopped.
  const [pressed, setPressed] = useState<ViewAccessDto | null>(null);
  const message = useRef<HTMLDivElement>(null);
  const pending = fetcher.state !== "idle";
  const answer: ViewAccessActionData | null = pending ? null : (fetcher.data ?? null);
  const stopped = answer?.ok === true && answer.done === "stopped";

  // The button that was pressed is gone, so focus goes to what happened.
  useEffect(() => {
    if (stopped) {
      message.current?.focus();
    }
  }, [stopped]);

  // "Try again" is gone once the list is here, so focus goes to the list.
  const triedAgain = useRef(false);
  const content = useRef<HTMLDivElement>(null);
  const loaded = viewAccess !== null;
  useEffect(() => {
    if (triedAgain.current && loaded) {
      triedAgain.current = false;
      content.current?.focus();
    }
  }, [loaded]);

  const items = viewAccess?.items ?? [];
  if (!on && loaded && items.length === 0 && !stopped) {
    return null;
  }
  const current = items.filter(({ status }) => status !== "ended");
  const ended = items.filter(({ status }) => status === "ended");

  const stop = (access: ViewAccessDto) => {
    setPressed(access);
    void fetcher.submit({ intent: VIEW_ACCESS_INTENT.stop, id: access.id }, { method: "post" });
  };

  return (
    <PageSection
      description={VIEW_ACCESS_SETTINGS.description}
      headingId="view-access-heading"
      icon={Eye}
      id="settings-view-access"
      title={VIEW_ACCESS_SETTINGS.title}
      tone="neutral"
    >
      <div className={cx(stack(), focused())} ref={content} tabIndex={-1}>
        {stopped && pressed ? (
          <div className={focused()} ref={message} tabIndex={-1}>
            <InlineAlert tone="positive">{stoppedMessage(pressed)}</InlineAlert>
          </div>
        ) : null}
        {viewAccess === null ? (
          <NotLoaded
            onTryAgain={() => {
              triedAgain.current = true;
            }}
          />
        ) : current.length === 0 ? (
          <Text>{VIEW_ACCESS_SETTINGS.nobody}</Text>
        ) : (
          <ul className={accessList()}>
            {current.map((access) => (
              <Access access={access} key={access.id}>
                {access.linkExpiresAt === null ? null : (
                  <Text color="secondary" textStyle="body.sm">
                    {VIEW_ACCESS_SETTINGS.lostLink}
                  </Text>
                )}
                {answer?.ok === false && pressed?.id === access.id ? (
                  <InlineAlert tone="danger">{answer.error}</InlineAlert>
                ) : null}
                <div className={rowActions()}>
                  <Button
                    aria-label={stopLabel(access)}
                    disabled={pending && pressed?.id !== access.id}
                    onClick={() => stop(access)}
                    pending={pending && pressed?.id === access.id}
                    size="sm"
                    variant="dangerSubtle"
                  >
                    {VIEW_ACCESS_SETTINGS.stop}
                  </Button>
                  {on ? (
                    <Button asChild size="sm" variant="outline">
                      <Link aria-label={changeLabel(access)} to={changeAccessPath(access.id)}>
                        {VIEW_ACCESS_SETTINGS.change}
                      </Link>
                    </Button>
                  ) : null}
                </div>
              </Access>
            ))}
          </ul>
        )}
        {on ? (
          <div className={rowActions()}>
            <Button asChild variant="primary">
              <Link to={VIEW_ACCESS_GIVE_PATH}>{VIEW_ACCESS_SETTINGS.give}</Link>
            </Button>
            <Button asChild variant="link">
              <Link to={VIEW_LIST_PATH}>{VIEW_ACCESS_SETTINGS.sharedWithYou}</Link>
            </Button>
          </div>
        ) : null}
        {ended.length > 0 ? (
          <CollapsibleDrawer
            itemCount={ended.length}
            itemNoun={{ one: "time", other: "times" }}
            title={VIEW_ACCESS_SETTINGS.ended}
            variant="quiet"
          >
            <div className={stack()}>
              <Text color="secondary" textStyle="body.sm">
                {VIEW_ACCESS_SETTINGS.kept}
              </Text>
              <ul className={accessList()}>
                {ended.map((access) => (
                  <Access access={access} key={access.id} />
                ))}
              </ul>
            </div>
          </CollapsibleDrawer>
        ) : null}
      </div>
    </PageSection>
  );
};
