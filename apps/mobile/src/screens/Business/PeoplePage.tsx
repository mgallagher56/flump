import type { BusinessPersonDto } from "@flump/api-contract";
import {
  BUSINESS_CLOSE,
  BUSINESS_HAND_OVER,
  BUSINESS_LEAVE,
  BUSINESS_PEOPLE as COPY,
  BUSINESS_ROLE,
  businessPersonLine,
} from "@flump/copy/businessPeople";
import type { BusinessFaces } from "@flump/copy/businessPeople";
import { useMemo } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SplitRow } from "../../components/SplitRow/SplitRow";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./Business.styles";

export interface PeoplePageProps {
  faces: BusinessFaces;
  people: ReadonlyArray<BusinessPersonDto>;
  isOwner: boolean;
  onAdd: () => void;
  onOpen: (person: BusinessPersonDto) => void;
  onInvite: (person: BusinessPersonDto) => void;
  onHandOver: (person: BusinessPersonDto) => void;
  onOwnName: () => void;
  onLeave: () => void;
  onClose: () => void;
}

const nameOf = (name: string | null, reader: boolean) => {
  if (reader) {
    return name === null ? COPY.you : `${name} (${COPY.you.toLowerCase()})`;
  }
  return name ?? COPY.ownerUnnamed;
};

export function PeoplePage({
  faces: { ownerName, memberId },
  people,
  isOwner,
  onAdd,
  onOpen,
  onInvite,
  onHandOver,
  onOwnName,
  onLeave,
  onClose,
}: PeoplePageProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const actionFor = (person: BusinessPersonDto) => {
    const joined = person.joinedAt !== null;
    if (!isOwner || (joined && person.role !== "director")) {
      return undefined;
    }
    const label = joined ? BUSINESS_HAND_OVER.open : COPY.invite;
    return {
      label,
      accessibilityLabel: `${label}: ${person.name}`,
      onPress: () => (joined ? onHandOver : onInvite)(person),
    };
  };
  const out = isOwner ? BUSINESS_CLOSE : BUSINESS_LEAVE;
  return (
    <>
      {isOwner ? (
        <Button label={COPY.addTitle} icon="plus" testID="business-add-person" onPress={onAdd} />
      ) : null}
      <View style={styles.section}>
        <SectionHeader
          title={COPY.listTitle}
          description={isOwner ? COPY.listDescription : undefined}
          tile={{ name: "users", tone: "rose" }}
          testID="business-people"
        />
        <Card padding="none">
          <SplitRow
            label={nameOf(ownerName, memberId === null)}
            detail={BUSINESS_ROLE.owner}
            onPress={isOwner ? onOwnName : undefined}
            accessibilityHint={isOwner ? COPY.openOwnName : undefined}
            testID="business-person-owner"
          />
          {people.map((person) => (
            <SplitRow
              key={person.id}
              label={nameOf(person.name, person.id === memberId)}
              detail={businessPersonLine(person)}
              divided
              onPress={isOwner ? () => onOpen(person) : undefined}
              accessibilityHint={isOwner ? COPY.open : undefined}
              action={actionFor(person)}
              testID={`business-person-${person.id}`}
            />
          ))}
        </Card>
      </View>
      <View style={styles.section}>
        <SectionHeader
          title={out.title}
          description={out.line}
          tile={{ name: "log-out", tone: "neutral" }}
          testID="business-out"
        />
        <Button
          label={out.open}
          variant="dangerSubtle"
          testID="business-way-out"
          onPress={isOwner ? onClose : onLeave}
        />
      </View>
    </>
  );
}
