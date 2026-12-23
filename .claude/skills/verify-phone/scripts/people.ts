/**
 * The people a run knows. Alex and Sam use the phone; the owner only opens the areas that are off by
 * default, through the rollout page's own API. All made up: no real person, address or WorkOS id.
 */
export const PEOPLE = {
  alex: { id: "user_verify_alex", firstName: "Alex", email: "alex@example.test" },
  sam: { id: "user_verify_sam", firstName: "Sam", email: "sam@example.test" },
  owner: { id: "user_verify_owner", firstName: "Owner", email: "owner@example.test" },
} as const;

export type PersonKey = keyof typeof PEOPLE;

export const isPersonKey = (key: string): key is PersonKey => Object.hasOwn(PEOPLE, key);
