import type { PlusSharingResponse } from "@flump/api-contract";

/** What the settings action does about a plan for two. */
export const PLUS_SHARING_INTENT = {
  createLink: "plus-create-link",
  cancelLink: "plus-cancel-link",
  remove: "plus-remove",
  leave: "plus-leave",
} as const;
export type PlusSharingIntent = (typeof PLUS_SHARING_INTENT)[keyof typeof PLUS_SHARING_INTENT];

export const isPlusSharingIntent = (value: unknown): value is PlusSharingIntent =>
  Object.values<unknown>(PLUS_SHARING_INTENT).includes(value);

/**
 * What the action answers. The link is in the answer of the press that made it and nowhere else:
 * reloading the page loses it.
 */
export type PlusSharingActionData =
  | { intent: PlusSharingIntent; ok: true; link?: string; expiresAt?: string }
  | { intent: PlusSharingIntent; ok: false; error: string };

/** The caller's side of a plan for two, or null when it could not be read. */
export type PlusSharingState = PlusSharingResponse | null;
