import type { ProfilePictureProps } from "./ProfilePicture";

const ONE_PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

export const profilePictureStates = {
  initials: { picture: null, firstName: "Sam", lastName: "Taylor" },
  noName: { picture: null, firstName: null, lastName: null },
  picture: { picture: ONE_PIXEL, firstName: "Sam", lastName: "Taylor" },
} satisfies Record<string, ProfilePictureProps>;
