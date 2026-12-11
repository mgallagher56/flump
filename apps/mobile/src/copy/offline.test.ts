import { OFFLINE_EDITS, rowNotes, signOutWithWaiting } from "./offline";

describe("offline edits copy", () => {
  it("the sign-out confirmation leads with the changes it deletes, and is unchanged with none", () => {
    expect(signOutWithWaiting(0, "This removes your sign-in.")).toBe("This removes your sign-in.");
    expect(signOutWithWaiting(1, "This removes your sign-in.")).toBe(
      "1 change on this phone is not sent yet. Signing out deletes it. This removes your sign-in.",
    );
    expect(signOutWithWaiting(3, "This removes your sign-in.")).toBe(
      "3 changes on this phone are not sent yet. Signing out deletes them. This removes your sign-in.",
    );
  });

  it("counts read in the singular for one and the plural otherwise", () => {
    expect(OFFLINE_EDITS.waiting(1)).toBe(
      "1 change is not sent yet. It is sent when you reconnect.",
    );
    expect(OFFLINE_EDITS.waiting(2)).toBe(
      "2 changes are not sent yet. They are sent when you reconnect.",
    );
    expect(OFFLINE_EDITS.toCheck(1)).toBe(
      "1 change made on this phone needs you to choose what happens to it.",
    );
    expect(OFFLINE_EDITS.toCheck(2)).toBe(
      "2 changes made on this phone need you to choose what happens to them.",
    );
  });

  it("a row's notes share one line split by a dot, and there is no line with none", () => {
    expect(rowNotes(["Linked to your pay", null, OFFLINE_EDITS.notSent])).toBe(
      "Linked to your pay · Not sent yet",
    );
    expect(rowNotes([undefined, OFFLINE_EDITS.notSent])).toBe("Not sent yet");
    expect(rowNotes([null, undefined, ""])).toBeNull();
  });
});
