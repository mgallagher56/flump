import type { ViewAccessDto } from "@flump/api-contract";
import {
  accessName,
  accessState,
  lookedLine,
  seesList,
  stoppedMessage,
  stopLabel,
  VIEW_ACCESS_KIND_LABEL,
  VIEW_ACCESS_SETTINGS,
} from "@flump/copy/viewAccess";
import { useEffect, useEffectEvent, useMemo, useRef } from "react";
import type { ComponentRef, ReactNode } from "react";
import { AccessibilityInfo, Linking, View } from "react-native";
import { OPEN_FLUMP_WEBSITE, websiteButtonName } from "../../copy/navigation";
import type { StopViewAccess, ViewAccessRead } from "../../data/viewAccess";
import { useFocusAfterDraw } from "../../navigation/useFocusAfterDraw";
import type { WebLink } from "../../navigation/webLink";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { createStyles } from "./ViewAccessSection.styles";

export interface ViewAccessSectionProps {
  /** Who can look, as last read. */
  read: ViewAccessRead;
  /** View-only access is open to this person, so they can give and change it. Stop need not be. */
  on: boolean;
  stop: StopViewAccess;
  /** The website's Data settings, where access is given and changed. */
  website: WebLink;
}

/** One access: who, until when, what they can see and the days they looked. */
function Access({ access, children }: { access: ViewAccessDto; children?: ReactNode }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Card testID={`view-access-${access.id}`}>
      <View style={styles.who}>
        <Text accessibilityRole="header" textStyle="label.md">
          {accessName(access)}
        </Text>
        <Text textStyle="body.sm" color="secondary">
          {VIEW_ACCESS_KIND_LABEL[access.kind]}
        </Text>
      </View>
      <Text tabular>{accessState(access)}</Text>
      {access.status === "waiting" ? null : <Text tabular>{lookedLine(access)}</Text>}
      <View style={styles.sees}>
        <Text>
          {access.status === "ended" ? VIEW_ACCESS_SETTINGS.couldSee : VIEW_ACCESS_SETTINGS.sees}
        </Text>
        {seesList(access).map((item) => (
          <Text key={item} color="secondary" tabular>
            {item}
          </Text>
        ))}
      </View>
      {children}
    </Card>
  );
}

/**
 * Settings, Data: who can look at the person's finances, until when, and the way to stop it, as
 * web's `ViewAccessSection`. While view-only access is off there is nothing here unless access was
 * given, or whether it was could not be read. Stopping is one press: no question, no sign-in.
 * Giving and changing are on the website.
 */
export function ViewAccessSection({ read, on, stop, website }: ViewAccessSectionProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { access, failed, failures } = read;
  const notRead = access ? VIEW_ACCESS_SETTINGS.mayBeOld : VIEW_ACCESS_SETTINGS.unavailable;
  const { stopped } = stop;

  // The button that was pressed is gone, so the screen reader goes to what happened. Left to itself
  // it lands on the next card, where a second press would stop somebody else's access.
  const {
    target: message,
    focusTarget: focusMessage,
    stayPut,
  } = useFocusAfterDraw<ComponentRef<typeof View>>();
  const stoppedId = stopped?.id;
  useEffect(() => {
    if (stoppedId) {
      focusMessage();
    } else {
      stayPut();
    }
  }, [stoppedId, focusMessage, stayPut]);

  // "Try again" is gone once the list is here, so the screen reader goes to the section's name.
  // When it failed again nothing on screen changes, so what is there is read out.
  const {
    target: heading,
    focusTarget: focusHeading,
    stayPut: leaveHeading,
  } = useFocusAfterDraw<TextRef>();
  const triedAgain = useRef(false);
  useEffect(() => {
    if (!failed && triedAgain.current) {
      triedAgain.current = false;
      focusHeading();
    }
  }, [failed, focusHeading]);
  const readOut = useEffectEvent(() => {
    if (triedAgain.current) {
      triedAgain.current = false;
      AccessibilityInfo.announceForAccessibility(notRead);
    }
  });
  useEffect(() => readOut(), [failures]);

  // What a stop did is what matters next, so an earlier "Try again" no longer moves the reader.
  const stopAccess = (item: ViewAccessDto) => {
    triedAgain.current = false;
    leaveHeading();
    stop.send(item);
  };

  const items = access?.items ?? [];
  if (!failed && (!access || (!on && items.length === 0 && !stopped))) {
    return null;
  }
  const current = items.filter(({ status }) => status !== "ended");
  const ended = items.filter(({ status }) => status === "ended");
  const said = stopped ? (
    <InlineAlert
      key={`stopped-${stopped.id}`}
      ref={message}
      tone="info"
      announce={false}
      message={stoppedMessage(stopped)}
      testID="view-access-stopped"
    />
  ) : null;
  // Said where the card was, so it is on screen however long the list is. Newest first, as it is.
  const isNewer = ({ givenAt }: ViewAccessDto) => stopped !== null && givenAt > stopped.givenAt;
  const card = (item: ViewAccessDto) => (
    <Access key={item.id} access={item}>
      {item.linkExpiresAt === null ? null : (
        <Text textStyle="body.sm" color="secondary">
          {VIEW_ACCESS_SETTINGS.lostLink}
        </Text>
      )}
      {stop.failed === item.id ? <InlineAlert message={VIEW_ACCESS_SETTINGS.stopFailed} /> : null}
      <Button
        label={VIEW_ACCESS_SETTINGS.stop}
        accessibilityLabel={stopLabel(item)}
        variant="outline"
        pending={stop.running === item.id}
        disabled={stop.running !== null && stop.running !== item.id}
        onPress={() => stopAccess(item)}
      />
    </Access>
  );
  return (
    <View style={styles.base} testID="view-access">
      <Text
        ref={heading}
        accessibilityRole="header"
        textStyle="heading.sm"
        testID="view-access-title"
      >
        {VIEW_ACCESS_SETTINGS.title}
      </Text>
      <Text color="secondary">{VIEW_ACCESS_SETTINGS.description}</Text>
      {failed ? (
        <>
          <InlineAlert message={notRead} haptic={false} testID="view-access-not-read" />
          <Button
            label={VIEW_ACCESS_SETTINGS.tryAgain}
            variant="outline"
            pending={read.reading}
            onPress={() => {
              triedAgain.current = true;
              read.readAgain();
            }}
          />
        </>
      ) : null}
      {current.filter(isNewer).map(card)}
      {said}
      {current.filter((item) => !isNewer(item)).map(card)}
      {access && current.length === 0 ? <Text>{VIEW_ACCESS_SETTINGS.nobody}</Text> : null}
      {on ? (
        <>
          <Text textStyle="body.sm" color="secondary">
            {VIEW_ACCESS_SETTINGS.onWebsite}
          </Text>
          <Button
            label={website.exact ? VIEW_ACCESS_SETTINGS.openWebsite : OPEN_FLUMP_WEBSITE}
            accessibilityLabel={websiteButtonName(website, VIEW_ACCESS_SETTINGS.openWebsite)}
            accessibilityRole="link"
            variant="secondary"
            onPress={() => void Linking.openURL(website.url)}
          />
        </>
      ) : null}
      {ended.length > 0 ? (
        <CollapsibleDrawer
          label={VIEW_ACCESS_SETTINGS.showEnded(ended.length)}
          openLabel={VIEW_ACCESS_SETTINGS.hideEnded}
          testID="view-access-ended"
        >
          <View style={styles.ended}>
            <Text textStyle="body.sm" color="secondary">
              {VIEW_ACCESS_SETTINGS.kept}
            </Text>
            {ended.map((item) => (
              <Access key={item.id} access={item} />
            ))}
          </View>
        </CollapsibleDrawer>
      ) : null}
    </View>
  );
}
