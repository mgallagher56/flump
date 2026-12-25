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
import { LogOut, Users } from "@flump/icons/web";
import { Button, Card, DataList, dataListRowLink, PageSection } from "@repo/ui";
import type { DataListItem, PageAction } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import type { FC, ReactNode } from "react";
import { doneButton } from "../BusinessDateList/BusinessDateList.styles";
import { rowButton, rowLine } from "../BusinessView/BusinessView.styles";

export interface BusinessPeopleProps extends Omit<BusinessFaces, "people"> {
  people: ReadonlyArray<BusinessPersonDto>;
  isOwner: boolean;
  addPerson: PageAction;
  onOpen: (person: BusinessPersonDto) => void;
  onInvite: (person: BusinessPersonDto) => void;
  onHandOver: (person: BusinessPersonDto) => void;
  onOwnName: () => void;
  onLeave: () => void;
  onClose: () => void;
}

const NOUN = { one: "person", other: "people" };

const nameOf = (name: string | null, reader: boolean) => {
  if (reader) {
    return name === null ? COPY.you : `${name} (${COPY.you.toLowerCase()})`;
  }
  return name ?? COPY.ownerUnnamed;
};

export const BusinessPeople: FC<BusinessPeopleProps> = ({
  ownerName,
  people,
  memberId,
  isOwner,
  addPerson,
  onOpen,
  onInvite,
  onHandOver,
  onOwnName,
  onLeave,
  onClose,
}) => {
  const labelOf = (name: string, open: () => void) =>
    isOwner ? (
      <button
        data-focus-managed=""
        className={cx(rowButton(), dataListRowLink())}
        type="button"
        onClick={open}
      >
        {name}
      </button>
    ) : (
      name
    );
  const actionOf = (person: BusinessPersonDto): ReactNode => {
    const joined = person.joinedAt !== null;
    if (!isOwner || (joined && person.role !== "director")) {
      return null;
    }
    const words = joined ? BUSINESS_HAND_OVER.open : COPY.invite;
    return (
      <Button
        aria-label={`${words}: ${person.name}`}
        className={doneButton()}
        size="sm"
        variant="outline"
        onClick={() => (joined ? onHandOver : onInvite)(person)}
      >
        {words}
      </Button>
    );
  };
  const rowOf = (person: BusinessPersonDto): DataListItem => ({
    id: person.id,
    label: labelOf(nameOf(person.name, person.id === memberId), () => onOpen(person)),
    secondary: <span className={rowLine()}>{businessPersonLine(person)}</span>,
    valueDisplay: actionOf(person),
  });
  const owner: DataListItem = {
    id: "business-owner",
    label: labelOf(nameOf(ownerName, memberId === null), onOwnName),
    secondary: BUSINESS_ROLE.owner,
  };
  const out = isOwner ? BUSINESS_CLOSE : BUSINESS_LEAVE;

  return (
    <>
      <PageSection
        description={isOwner ? COPY.listDescription : undefined}
        domain="budget"
        icon={Users}
        id="business-people"
        pageActions={isOwner ? [addPerson] : undefined}
        title={COPY.listTitle}
      >
        <Card grain="standard" padding="none">
          <DataList
            centred
            interactive={isOwner}
            items={[owner, ...people.map(rowOf)]}
            label={COPY.listTitle}
            noun={NOUN}
          />
        </Card>
      </PageSection>
      <PageSection
        action={
          <Button
            id="business-way-out"
            size="sm"
            variant="dangerSubtle"
            onClick={isOwner ? onClose : onLeave}
          >
            {out.open}
          </Button>
        }
        description={out.line}
        icon={LogOut}
        id="business-out"
        title={out.title}
        tone="neutral"
      />
    </>
  );
};
