import { BusinessPeople } from "../components/BusinessPeople/BusinessPeople";
import type { BusinessPageBody } from "../pageBody";

export const peopleBody: BusinessPageBody = (kit) => (
  <BusinessPeople
    {...kit.faces}
    addPerson={kit.adds.person}
    isOwner={kit.isOwner}
    people={kit.people}
    onClose={kit.forms.closeBusiness}
    onHandOver={kit.forms.handOver}
    onInvite={kit.forms.invite}
    onLeave={kit.forms.leave}
    onOpen={(item) => kit.forms.edit({ of: "person", item })}
    onOwnName={kit.forms.ownName}
  />
);
