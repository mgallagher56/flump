import { describe, expect, it } from "vite-plus/test";
import {
  canUseBeforeSetup,
  hadHomeBeforeSetup,
  openAlwaysNames,
  openSetupPicks,
  pickedAtSetup,
  picksWithLater,
  SETUP_PICK_KEYS,
  setupPagesToSave,
  setupPicksUpdate,
  setupSectionsToSave,
  setupSwitchesUpdate,
  setupTourAreas,
  startingPicks,
  straightInArea,
} from "./setup.js";

describe("openSetupPicks", () => {
  it("offers an answer only while its own area is open and in the person's country", () => {
    expect(openSetupPicks(["debt", "splitCosts"], "GB")).toEqual(["debt", "splitCosts"]);
    // Self Assessment alone does not offer "Working for myself": the work log is its own area.
    expect(openSetupPicks(["selfAssessment"], "GB")).toEqual([]);
    expect(openSetupPicks(["debt", "mortgage", "pension", "workLog"], "IE")).toEqual([
      "debt",
      "mortgage",
      "selfEmployed",
    ]);
  });
});

describe("setupTourAreas", () => {
  it("is Budget, then the picked areas with a screen, in one order", () => {
    expect(setupTourAreas(null, [])).toEqual(["budget"]);
    expect(setupTourAreas(null, ["pension", "splitCosts", "debt"])).toEqual([
      "budget",
      "debt",
      "savings",
    ]);
    expect(setupTourAreas(null, SETUP_PICK_KEYS)).toHaveLength(3);
    expect(setupTourAreas(["budget"], ["debt"])).toEqual(["budget"]);
  });
});

describe("straightInArea", () => {
  it("is Group expenses when nothing else is picked", () => {
    expect(straightInArea(["splitCosts"])).toBe("splitCosts");
    expect(straightInArea(["splitCosts", "debt"])).toBeNull();
    expect(straightInArea(["debt"])).toBeNull();
    expect(straightInArea([])).toBeNull();
  });
});

describe("setupPicksUpdate", () => {
  const profile = {
    enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage"],
    country: "GB",
  };

  it("switches on what is picked and off what is not, in the list and on Home", () => {
    expect(
      setupPicksUpdate(
        { ...profile, dashboardWidgets: ["budget", "mortgage"] },
        null,
        ["renting"],
        [],
      ),
    ).toEqual({
      enabledPages: ["accounts", "budget", "savings", "tax", "landlord"],
      dashboardWidgets: ["budget", "tax"],
    });
  });

  it("leaves alone the switches of an answer ticked at the start and still ticked", () => {
    const own = { enabledPages: ["accounts", "invoicing"], country: "GB" };
    const save = (picks: Parameters<typeof setupPicksUpdate>[2]) =>
      setupPicksUpdate(own, null, picks, ["selfEmployed"]).enabledPages;
    expect(save(["selfEmployed"])).toEqual(["accounts", "invoicing"]);
    expect(save(["selfEmployed", "renting"])).toContain("tax");
    expect(save([])).toEqual(["accounts"]);
  });

  it("switches off a closed area a new profile is stored with", () => {
    expect(setupPicksUpdate(profile, ["budget"], [], []).enabledPages).toEqual([
      "accounts",
      "budget",
      "savings",
    ]);
  });

  it("keeps what was not theirs to answer: another country's switch, or one on but not offered", () => {
    expect(
      setupPicksUpdate(
        { enabledPages: ["accounts", "tax", "splitCosts"], country: "IE" },
        [],
        [],
        [],
      ).enabledPages,
    ).toEqual(["accounts", "tax", "splitCosts"]);
  });

  it("keeps a switch turned on in Settings that no answer ticked at the start stands for", () => {
    const own = { enabledPages: ["accounts", "tax", "business"], country: "GB" };
    expect(setupPicksUpdate(own, null, ["debt"], []).enabledPages).toEqual([
      "accounts",
      "tax",
      "business",
      "debt",
    ]);
  });

  it("keeps Group expenses joined by a link while the question was open", () => {
    const joined = { enabledPages: ["accounts", "splitCosts"], country: "GB" };
    expect(setupPicksUpdate(joined, ["splitCosts"], [], []).enabledPages).toEqual([
      "accounts",
      "splitCosts",
    ]);
    expect(setupPicksUpdate(joined, ["splitCosts"], [], ["splitCosts"]).enabledPages).toEqual([
      "accounts",
    ]);
  });

  it("switches off an answer that was ticked at the start and then cleared", () => {
    const own = { enabledPages: ["accounts", "invoicing", "tax", "splitCosts"], country: "GB" };
    expect(
      setupPicksUpdate(own, null, ["splitCosts"], ["selfEmployed", "splitCosts"]).enabledPages,
    ).toEqual(["accounts", "splitCosts"]);
  });
});

describe("picksWithLater", () => {
  it("adds a switch turned on elsewhere since set-up opened, not one the answers turned on", () => {
    expect(picksWithLater(["debt"], ["debt", "mortgage", "splitCosts"], ["mortgage"])).toEqual([
      "debt",
      "splitCosts",
    ]);
  });

  it("keeps a pick that a part-way Finish saved off", () => {
    expect(picksWithLater(["debt"], [], [])).toEqual(["debt"]);
  });
});

describe("startingPicks", () => {
  it("ticks what was turned on before set-up, never what a new profile is stored with", () => {
    expect(
      startingPicks({ enabledPages: ["accounts", "mortgage", "splitCosts"] }, SETUP_PICK_KEYS),
    ).toEqual(["splitCosts"]);
    expect(startingPicks(null, SETUP_PICK_KEYS)).toEqual([]);
  });
});

describe("openAlwaysNames", () => {
  it("names only the pages open to this person", () => {
    expect(openAlwaysNames(null)).toEqual(["Income", "Budget", "Savings", "Accounts"]);
    expect(openAlwaysNames(["budget", "pay", "debt"])).toEqual(["Income", "Budget"]);
  });
});

describe("hadHomeBeforeSetup", () => {
  it("is someone using an area that needs no figures, or who left set-up", () => {
    expect(hadHomeBeforeSetup({ enabledPages: ["accounts", "splitCosts"] })).toBe(true);
    expect(hadHomeBeforeSetup({ enabledPages: ["accounts", "tax"] })).toBe(false);
    expect(hadHomeBeforeSetup({ enabledPages: ["accounts"], introsSeen: ["setup"] })).toBe(true);
    expect(hadHomeBeforeSetup(null)).toBe(false);
  });
});

describe("canUseBeforeSetup", () => {
  it("not once the area is closed again, or while what is open is not known", () => {
    const profile = { enabledPages: ["accounts", "splitCosts"] };
    expect(canUseBeforeSetup(profile, ["budget"])).toBe(false);
    expect(canUseBeforeSetup(profile, null)).toBe(false);
  });

  it("only with an area on that needs no figures", () => {
    expect(canUseBeforeSetup({ enabledPages: ["accounts", "splitCosts"] }, ["splitCosts"])).toBe(
      true,
    );
    expect(canUseBeforeSetup({ enabledPages: ["accounts", "debt"] }, ["debt", "splitCosts"])).toBe(
      false,
    );
    expect(canUseBeforeSetup(null, ["splitCosts"])).toBe(false);
  });
});

describe("what set-up saves", () => {
  const saved = {
    introsSeen: ["tour"],
    enabledPages: ["accounts", "budget", "debt"],
    dashboardWidgets: ["budget"],
    country: "GB",
  };

  it("counts the stored switches as picks only once the tour is seen", () => {
    expect(pickedAtSetup(saved)).toEqual(["debt"]);
    expect(pickedAtSetup({ ...saved, introsSeen: [] })).toEqual([]);
    expect(pickedAtSetup(null)).toEqual([]);
  });

  it("saves the answers' pages and the picks, each once, less those switched off", () => {
    expect(setupPagesToSave(["budget", "debt", "mortgage"], ["debt", "splitCosts"])).toEqual([
      "budget",
      "debt",
      "mortgage",
      "splitCosts",
    ]);
    expect(
      setupPagesToSave(["budget", "mortgage"], ["debt"], { debt: false, mortgage: false }),
    ).toEqual(["budget"]);
  });

  it("gives each page its Home section, less one the person had hidden", () => {
    const pages = ["accounts", "budget", "debt", "savings", "invoicing"] as const;
    expect(setupSectionsToSave(pages, saved, true)).toEqual(["budget", "savings"]);
    expect(setupSectionsToSave(pages, null, false)).toEqual(["budget", "debt", "savings"]);
  });

  it("gives a page switched on without its section one, for someone who has not seen Home", () => {
    expect(setupSectionsToSave(["budget", "debt"], saved, false)).toEqual(["budget", "debt"]);
  });

  it("saves only the switches that changed on the way out", () => {
    expect(setupSwitchesUpdate(saved, {}, ["debt"])).toEqual({});
    // On because of an answer, not a pick: Finish saves it.
    expect(setupSwitchesUpdate(saved, { mortgage: true }, ["debt"])).toEqual({});
    expect(setupSwitchesUpdate(saved, { debt: true }, ["debt"])).toEqual({});
    expect(setupSwitchesUpdate(saved, { debt: false }, ["debt"])).toMatchObject({
      enabledPages: ["accounts", "budget"],
    });
    // Saved off by a Finish that got part of the way, then switched on again.
    const partly = { ...saved, enabledPages: ["accounts", "budget"] };
    expect(setupSwitchesUpdate(partly, { debt: true }, ["debt"])).toMatchObject({
      enabledPages: ["accounts", "budget", "debt"],
    });
  });
});
