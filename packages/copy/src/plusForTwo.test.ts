import { describe, expect, it } from "vite-plus/test";
import {
  PLUS_FOR_TWO,
  PLUS_FOR_TWO_JOIN,
  PLUS_FOR_TWO_LEAVE,
  PLUS_FOR_TWO_REMOVE,
} from "./plusForTwo.js";

describe("plan for two words", () => {
  it("says dates as the UK calendar has them", () => {
    // 23:30 UTC on 30 June is 1 July in British Summer Time.
    const late = "2027-06-30T23:30:00.000Z";
    expect(PLUS_FOR_TWO.joined(late)).toBe(
      "One other person has had Flump Plus since 1 July 2027.",
    );
    expect(PLUS_FOR_TWO.endsForThem(late)).toContain("ends on 1 July 2027.");
    expect(PLUS_FOR_TWO_LEAVE.ends(late)).toContain("stops on 1 July 2027.");
  });

  it("says how long a link and a removed person's Plus last", () => {
    expect(PLUS_FOR_TWO.invite(7)).toContain("works once and for 7 days");
    expect(PLUS_FOR_TWO_REMOVE.description(14)).toContain("for 14 days");
    expect(PLUS_FOR_TWO_JOIN.ends(14)).toContain("you keep it for 14 days");
  });
});
