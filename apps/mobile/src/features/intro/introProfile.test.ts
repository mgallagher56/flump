import { INITIAL_VALUES } from "@flump/finance-engine/onboarding";
import type { OnboardingValues } from "@flump/finance-engine/onboarding";
import {
  hasSeenIntro,
  introsSeenWith,
  openSectionSwitches,
  openSettingsSwitches,
  openTourAreas,
  pagesToSaveOnFinish,
  tourDue,
  tourProfileUpdate,
} from "./introProfile";

const values = (over: Partial<OnboardingValues> = {}): OnboardingValues => ({
  ...INITIAL_VALUES,
  ...over,
});

describe("hasSeenIntro and introsSeenWith", () => {
  it("reads the saved list, treating a missing or odd one as none seen", () => {
    expect(hasSeenIntro({ introsSeen: ["tour"] }, "tour")).toBe(true);
    expect(hasSeenIntro({ introsSeen: ["tax"] }, "tour")).toBe(false);
    expect(hasSeenIntro({}, "tour")).toBe(false);
    expect(hasSeenIntro(null, "tour")).toBe(false);
  });

  it("adds keys once, in order, and drops keys this app does not know", () => {
    expect(introsSeenWith({ introsSeen: ["tax"] }, "tour")).toEqual(["tax", "tour"]);
    expect(introsSeenWith({ introsSeen: ["tour"] }, "tour")).toEqual(["tour"]);
    // A newer backend's key would be refused by the contract, so it is never sent back.
    expect(introsSeenWith({ introsSeen: ["later", "tax", "tax"] }, "mortgage")).toEqual([
      "tax",
      "mortgage",
    ]);
  });
});

describe("tourDue", () => {
  it("is due only when the profile carries introsSeen without the tour", () => {
    expect(tourDue({ introsSeen: [] })).toBe(true);
    expect(tourDue({ introsSeen: ["tax"] })).toBe(true);
    expect(tourDue({ introsSeen: ["tour"] })).toBe(false);
    // A backend that sends no list could not save the tour as seen: set-up shows instead.
    expect(tourDue({})).toBe(false);
    expect(tourDue(null)).toBe(false);
  });
});

describe("openTourAreas and openSectionSwitches", () => {
  it("with the flags unknown, every area and switch is open", () => {
    expect(openTourAreas(null)).toEqual(["pay", "budget", "debt", "savings", "accounts"]);
    expect(openSectionSwitches(null)).toEqual(["tax", "mortgage", "landlord", "invoicing"]);
  });

  it("leaves out each closed area: Accounts by accountsList, the switches by their area", () => {
    expect(openTourAreas(["pay", "debt", "accountsList"])).toEqual(["pay", "debt", "accounts"]);
    // Mortgage's area holds two switches; Work log holds invoicing.
    expect(openSectionSwitches(["mortgage"])).toEqual(["mortgage", "landlord"]);
    expect(openSectionSwitches(["selfAssessment", "workLog"])).toEqual(["tax", "invoicing"]);
    expect(openSectionSwitches([])).toEqual([]);
  });

  it("Settings adds Cards and loans and Pension, each by its own area, Pension in the UK only", () => {
    expect(openSettingsSwitches(null)).toEqual([
      "debt",
      "pension",
      "tax",
      "mortgage",
      "landlord",
      "invoicing",
    ]);
    expect(openSettingsSwitches(["debt"])).toEqual(["debt"]);
    expect(openSettingsSwitches(["retirement"])).toEqual([]);
    expect(openSettingsSwitches(null, "IE")).toEqual(["debt", "mortgage", "invoicing"]);
  });
});

describe("tourProfileUpdate", () => {
  it("outside the UK leaves the switches it does not offer as they were saved", () => {
    const profile = {
      introsSeen: [],
      enabledPages: ["accounts", "tax", "landlord", "mortgage"],
    };
    expect(tourProfileUpdate({ ...profile, country: "IE" }, null).enabledPages).toEqual([
      "accounts",
      "tax",
      "landlord",
    ]);
    expect(tourProfileUpdate({ ...profile, country: "GB" }, null).enabledPages).toEqual([
      "accounts",
    ]);
  });

  it("Skip saves the tour as seen with every switch off, defaults written out first", () => {
    expect(tourProfileUpdate({ introsSeen: [], enabledPages: [] }, null)).toEqual({
      introsSeen: ["tour"],
      // The default set less Property and mortgage, which the tour starts off.
      enabledPages: ["accounts", "budget", "debt", "savings", "pension"],
    });
  });

  it("Start saves each switch as chosen, keeping the other pages", () => {
    expect(
      tourProfileUpdate(
        { introsSeen: ["tax"], enabledPages: ["budget", "mortgage"] },
        { tax: true, invoicing: true, mortgage: false },
      ),
    ).toEqual({ introsSeen: ["tax", "tour"], enabledPages: ["budget", "tax", "invoicing"] });
  });
});

describe("pagesToSaveOnFinish", () => {
  it("before the tour is seen, the answers alone decide (stored defaults are not choices)", () => {
    const pages = pagesToSaveOnFinish(values(), { enabledPages: ["mortgage", "landlord"] });
    expect(pages).not.toContain("mortgage");
    expect(pages).not.toContain("landlord");
  });

  it("once the tour is seen, the switches it saved stay on, each once", () => {
    const pages = pagesToSaveOnFinish(values({ employmentType: "self-employed" }), {
      introsSeen: ["tour"],
      enabledPages: ["landlord", "invoicing", "budget"],
    });
    expect(pages.filter((key) => key === "invoicing")).toHaveLength(1);
    expect(pages).toContain("landlord");
    expect(pages).toContain("tax");
    // A page that is not a switch is the answers' to decide.
    expect(pages).toEqual(expect.not.arrayContaining(["mortgage"]));
  });

  it("switches the landlord section on for saved rental income", () => {
    expect(pagesToSaveOnFinish(values(), { hasRentalIncome: true })).toContain("landlord");
    expect(pagesToSaveOnFinish(values(), { hasRentalIncome: false })).not.toContain("landlord");
  });
});
