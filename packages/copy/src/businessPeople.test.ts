import { BUSINESS_INVITATION_TTL_DAYS, BUSINESS_PEOPLE_MAX } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import {
  businessOwedLabel,
  businessPayers,
  businessOwedWord,
  businessRefusedLine,
} from "./business.js";
import {
  BUSINESS_INVITE,
  BUSINESS_JOIN,
  businessPersonLine,
  businessPersonName,
} from "./businessPeople.js";

const FACES = { ownerName: "Alex", people: [{ id: "p1", name: "Priya" }] };

describe("the words for the people in a business", () => {
  it("names everybody but the reader, who is null", () => {
    const owner = { ...FACES, memberId: null };
    expect(businessPersonName(null, owner)).toBeNull();
    expect(businessPersonName("p1", owner)).toBe("Priya");
    const priya = { ...FACES, memberId: "p1" };
    expect(businessPersonName(null, priya)).toBe("Alex");
    expect(businessPersonName("p1", priya)).toBeNull();
    expect(businessPersonName(null, { ...priya, ownerName: null })).toBe("The owner");
  });

  it("offers somebody who has left only for a payment that names them", () => {
    const faces = {
      ownerName: null,
      memberId: null,
      people: [
        { id: "p1", name: "Priya", left: true },
        { id: "p2", name: "Sam" },
      ],
    };
    expect(businessPayers(faces).map(({ value }) => value)).toEqual(["owner", "p2"]);
    expect(businessPayers(faces, "p1").map(({ label }) => label)).toEqual(["Me", "Priya", "Sam"]);
  });

  it("says who is owed", () => {
    expect(businessOwedLabel(1, null)).toBe("1 payment you made");
    expect(businessOwedLabel(2, "Priya")).toBe("2 payments Priya made");
    expect(businessOwedWord(null)).toBe("owed back to you");
    expect(businessOwedWord("Priya")).toBe("owed back to Priya");
  });

  it("says what became of a person's link", () => {
    const person = { role: "bookkeeper" as const, joinedAt: null, invitedUntil: null };
    const at = "2027-01-02T10:00:00.000Z";
    expect(businessPersonLine(person)).toBe("Bookkeeper, name only");
    expect(businessPersonLine({ ...person, left: true })).toBe(
      "Bookkeeper, no longer in it, kept for payments they made",
    );
    expect(businessPersonLine({ ...person, invitedUntil: at })).toBe(
      "Bookkeeper, link works until 2 January 2027",
    );
    expect(businessPersonLine({ ...person, role: "director", joinedAt: at })).toBe(
      "Director or partner, joined 2 January 2027",
    );
  });

  it("invites with or without the owner's name", () => {
    expect(BUSINESS_JOIN.lead("Acme Ltd", "Alex")).toBe("Alex has invited you to join Acme Ltd.");
    expect(BUSINESS_JOIN.lead("Acme Ltd", null)).toBe("You are invited to join Acme Ltd.");
    expect(BUSINESS_JOIN.as("Priya", "bookkeeper")).toBe(
      "You would join as Priya. You can see and change every record in it.",
    );
  });

  it("gives the limits the server keeps", () => {
    expect(BUSINESS_INVITE.intro.join(" ")).toContain(`for ${BUSINESS_INVITATION_TTL_DAYS} days`);
    expect(businessRefusedLine("add-person", 409)).toContain(`up to ${BUSINESS_PEOPLE_MAX}.`);
    expect(businessRefusedLine("hand-over", 409)).toContain("was not handed over");
    expect(businessRefusedLine("close-business", 409)).toContain("latest details");
  });
});
