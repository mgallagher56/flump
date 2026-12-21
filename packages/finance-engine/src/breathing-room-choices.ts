/**
 * What Breathing room counts, as the person chose it on Budget (owner, 20 Dec 2026): the accounts
 * it may not draw on, and the income lines that keep coming in when the rest stops. Saved on the
 * profile. The default, nothing chosen, is the figure as it always was: every current, savings and
 * investment account is drawn on and no income is kept.
 *
 * Accounts are stored as the ones left out, so an account added later is drawn on until the
 * person says otherwise. An id that no longer names an account or an income line is ignored.
 */
export interface BreathingRoomChoices {
  /** Accounts Breathing room does not draw on. */
  excludedAccountIds: ReadonlyArray<string>;
  /** Budget income lines (their row ids) that keep coming in. */
  keptIncomeIds: ReadonlyArray<string>;
}

export const DEFAULT_BREATHING_ROOM_CHOICES: BreathingRoomChoices = {
  excludedAccountIds: [],
  keptIncomeIds: [],
};

/** The profile fields the choices are read from. */
export interface BreathingRoomChoiceProfileFields {
  breathingRoomExcludedAccountIds?: ReadonlyArray<unknown> | null;
  breathingRoomKeptIncomeIds?: ReadonlyArray<unknown> | null;
}

const idList = (value: ReadonlyArray<unknown> | null | undefined): Array<string> =>
  Array.isArray(value)
    ? Array.from(new Set(value.filter((id): id is string => typeof id === "string" && id !== "")))
    : [];

/** The person's choices from their profile. A missing profile or field means the default. */
export function breathingRoomChoicesFromProfile(
  profile: BreathingRoomChoiceProfileFields | null | undefined,
): BreathingRoomChoices {
  return {
    excludedAccountIds: idList(profile?.breathingRoomExcludedAccountIds),
    keptIncomeIds: idList(profile?.breathingRoomKeptIncomeIds),
  };
}
