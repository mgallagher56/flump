import { OFFLINE_EDITS, signOutWithWaiting } from "./offline";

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
    expect(OFFLINE_EDITS.moreToCheck(1)).toBe("1 more change to check after this one.");
    expect(OFFLINE_EDITS.moreToCheck(2)).toBe("2 more changes to check after this one.");
  });
});
