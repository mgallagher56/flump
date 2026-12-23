import { joinGroupTitle, SPLIT_GUEST, SPLIT_JOIN, SPLIT_PHONE } from "@flump/copy/splitCosts";
import { useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { Screen } from "../../components/Screen/Screen";
import { SharedGroupDetails } from "../../components/SharedGroupDetails/SharedGroupDetails";
import { SharedGroupOffer } from "../../components/SharedGroupOffer/SharedGroupOffer";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import {
  useGroupsOpenToAll,
  useJoinSharedGroup,
  useSharedGroup,
  useSplitLink,
} from "../../data/sharedGroup";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import type { SplitLink, SplitLinkStore } from "../../device/splitLink";
import { useScreenFocused } from "../../navigation/screenFocus";

/** Under a header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

/** Who is looking, and what the page may offer them. */
export type SharedGroupReader =
  | {
      kind: "guest";
      /** The sign-in page is open, or its answer is being checked. */
      pending: boolean;
      /** Why the last sign-in did not finish. */
      error: string | null;
      onCreateAccount: () => void;
      onSignIn: () => void;
      onOpenCalculators: () => void;
    }
  | { kind: "member"; canJoin: boolean; onJoined: (groupId: string) => void };

export interface SharedGroupProps {
  reader: SharedGroupReader;
  /** The link held on this phone. */
  store: SplitLinkStore;
  onOpenPrivacy: () => void;
  /** Where to go from a link that does not work. */
  wayOut: { label: string; onPress: () => void };
}

/**
 * A Group expenses group opened by its share link, as web's `/split`: to look at, with or without an
 * account. The one thing it can send is the reader joining, once signed in and asked.
 */
export function SharedGroup(props: SharedGroupProps) {
  const { store, wayOut } = props;
  const { link, gone } = useSplitLink(store);
  // The link is let go of as the group opens, while this page is still leaving.
  const [joined, setJoined] = useState(false);
  if (link) {
    // Another link starts afresh: no question, wait or refusal is carried over from the last.
    return (
      <LinkedGroup key={link.openedAt} {...props} link={link} onLeaving={() => setJoined(true)} />
    );
  }
  return (
    <Screen edges={EDGES} testID="shared-group">
      {joined ? null : (
        <EmptyState
          title={gone ? SPLIT_GUEST.goneTitle : SPLIT_PHONE.noLinkTitle}
          description={gone ? SPLIT_GUEST.goneDescription : SPLIT_PHONE.noLinkBody}
          actions={[{ ...wayOut, testID: "shared-group-way-out" }]}
          testID={gone ? "shared-group-gone" : "shared-group-none"}
        />
      )}
    </Screen>
  );
}

interface LinkedGroupProps extends Pick<SharedGroupProps, "reader" | "store" | "onOpenPrivacy"> {
  link: SplitLink;
  onLeaving: () => void;
}

function LinkedGroup({ link, reader, store, onOpenPrivacy, onLeaving }: LinkedGroupProps) {
  const query = useSharedGroup(link, store);
  const openToAll = useGroupsOpenToAll(reader.kind === "guest");
  const join = useJoinSharedGroup();
  // An answer that comes back once the reader is elsewhere must not take them off that page, which
  // can be on top of this one.
  const focused = useScreenFocused();
  const inFront = useRef(focused);
  useEffect(() => {
    inFront.current = focused;
    return () => {
      inFront.current = false;
    };
  }, [focused]);
  const [asking, setAsking] = useState(false);
  const [joining, setJoining] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const skeleton = useDelayedLoading(query.isPending);

  const readAgain = async () => {
    await Promise.all([query.refetch(), ...(reader.kind === "guest" ? [openToAll.refetch()] : [])]);
  };
  const group = query.data;
  if (!group) {
    return (
      <Screen edges={EDGES} testID="shared-group">
        {query.isError ? (
          <ErrorState
            heading={SPLIT_PHONE.groupErrorTitle}
            body={SPLIT_PHONE.loadErrorBody}
            testID="shared-group-error"
            retryTestID="shared-group-retry"
            onRetry={() => void readAgain()}
          />
        ) : skeleton ? (
          <Skeleton label={SPLIT_PHONE.loadingGroup} testID="shared-group-loading" />
        ) : null}
      </Screen>
    );
  }

  const me = group.people.find((p) => p.id === link.me);
  const name = me?.name ?? null;

  const joinAsMe = async (onJoined: (groupId: string) => void) => {
    setAsking(false);
    if (!me) {
      return;
    }
    setJoining(true);
    setRefused(null);
    const outcome = await join(link, me.id);
    if (outcome.status === "joined") {
      if (inFront.current) {
        onLeaving();
        onJoined(outcome.groupId);
      }
      store.joined(link);
      return;
    }
    setJoining(false);
    setRefused(outcome.line);
  };

  const offer = () => {
    if (reader.kind === "guest") {
      const { kind: _, ...way } = reader;
      return openToAll.groups === undefined ? null : (
        <SharedGroupOffer kind="account" groups={openToAll.groups} {...way} />
      );
    }
    // Joining is as somebody, so there is nothing to press until a name is chosen.
    return reader.kind === "member" && reader.canJoin && name !== null ? (
      <SharedGroupOffer
        kind="join"
        name={name}
        pending={joining}
        error={refused}
        onJoin={() => setAsking(true)}
      />
    ) : null;
  };

  return (
    <Screen edges={EDGES} testID="shared-group" onRefresh={readAgain}>
      {query.isError ? (
        <InlineAlert
          tone="info"
          message={SPLIT_PHONE.outOfDate}
          testID="shared-group-out-of-date"
        />
      ) : null}
      {/* The name went while joining as it, and the card that would say so went with it. */}
      {refused !== null && name === null ? (
        <InlineAlert tone="danger" message={refused} testID="shared-group-refused" />
      ) : null}
      <SharedGroupDetails
        group={group}
        me={link.me}
        onChoose={(personId) => {
          setRefused(null);
          store.choose(personId);
        }}
        offer={offer()}
        onOpenPrivacy={onOpenPrivacy}
      />
      {reader.kind === "member" ? (
        <ConfirmDialog
          visible={asking && name !== null}
          title={joinGroupTitle(group.name, name ?? "")}
          message={SPLIT_JOIN.description}
          confirmLabel={SPLIT_JOIN.join}
          cancelLabel={SPLIT_JOIN.notNow}
          tone="default"
          onConfirm={() => void joinAsMe(reader.onJoined)}
          onCancel={() => setAsking(false)}
        />
      ) : null}
    </Screen>
  );
}
