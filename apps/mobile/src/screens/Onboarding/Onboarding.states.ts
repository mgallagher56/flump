/**
 * Saved profiles the setup screen opens with, for its tests and the 200% text checks: a first visit,
 * and a return after "Save and exit" with take-home pay and housing saved.
 */
export const onboardingProfileStates = {
  fresh: { onboardingCompleted: false, updatedAt: "2026-12-01T10:00:00.000Z" },
  resumed: {
    onboardingCompleted: false,
    updatedAt: "2026-12-01T10:00:00.000Z",
    monthlyTakeHome: 2900,
    taxRegion: "SCOTLAND",
    housingStatus: "renting",
    monthlyHousingCost: 950,
    monthlyOtherOutgoings: 600,
  },
} as const;
