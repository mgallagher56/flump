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

  it("keeps an area it does not ask about that was turned on already", () => {
    const profile = {
      introsSeen: [],
      enabledPages: ["accounts", "debt", "splitCosts", "business"],
    };
    expect(tourProfileUpdate(profile, null).enabledPages).toEqual([
      "accounts",
      "splitCosts",
      "business",
    ]);
  });

  it("Skip saves the tour as seen with every switch off, defaults written out first", () => {
    expect(tourProfileUpdate({ introsSeen: [], enabledPages: [] }, null)).toEqual({
      introsSeen: ["tour"],
      // The default set less the areas nobody has picked yet.
      enabledPages: ["accounts", "budget", "savings"],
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

  it("keeps Group expenses once the tour is seen, since only the person switches it on", () => {
    const saved = { enabledPages: ["budget", "splitCosts"] };
    expect(pagesToSaveOnFinish(values(), { introsSeen: ["tour"], ...saved })).toContain(
      "splitCosts",
    );
  });

  it("switches the landlord section on for saved rental income", () => {
    expect(pagesToSaveOnFinish(values(), { hasRentalIncome: true })).toContain("landlord");
    expect(pagesToSaveOnFinish(values(), { hasRentalIncome: false })).not.toContain("landlord");
  });
});
