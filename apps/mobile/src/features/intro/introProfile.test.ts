import { FEATURE_KEYS } from "@flump/api-contract";
import { INITIAL_VALUES } from "@flump/finance-engine/onboarding";
import type { OnboardingValues } from "@flump/finance-engine/onboarding";
import {
  hasSeenIntro,
  introsSeenWith,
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

describe("tourProfileUpdate", () => {
  it("saves the tour as seen with each picked area on and the rest off, defaults written out", () => {
    expect(
      tourProfileUpdate(
        { introsSeen: ["tax"], enabledPages: [] },
        FEATURE_KEYS,
        ["selfEmployed"],
        [],
      ),
    ).toEqual({
      introsSeen: ["tax", "tour"],
      enabledPages: ["accounts", "budget", "savings", "tax", "invoicing"],
    });
  });

  it("with nothing picked saves every switch off, less those the person's country does not have", () => {
    const profile = { introsSeen: [], enabledPages: ["accounts", "tax", "landlord", "mortgage"] };
    const pagesFor = (country: string) =>
      tourProfileUpdate({ ...profile, country }, FEATURE_KEYS, [], ["renting"]).enabledPages;
    expect(pagesFor("GB")).toEqual(["accounts"]);
    expect(pagesFor("IE")).toEqual(["accounts", "tax", "landlord"]);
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

  it("keeps Group expenses once the tour is seen, since only the person switches it on", () => {
    const saved = { enabledPages: ["budget", "splitCosts"] };
    expect(pagesToSaveOnFinish(values(), { introsSeen: ["tour"], ...saved })).toContain(
      "splitCosts",
    );
  });

  it("leaves out an area the last step switched off, though it was picked or answered", () => {
    const saved = { introsSeen: ["tour"], enabledPages: ["budget", "debt"] };
    const pages = pagesToSaveOnFinish(values({ housingStatus: "mortgage" }), saved, {
      debt: false,
      mortgage: false,
    });
    expect(pages).not.toContain("debt");
    expect(pages).not.toContain("mortgage");
  });

  it("switches the landlord section on for saved rental income", () => {
    expect(pagesToSaveOnFinish(values(), { hasRentalIncome: true })).toContain("landlord");
    expect(pagesToSaveOnFinish(values(), { hasRentalIncome: false })).not.toContain("landlord");
  });
});
