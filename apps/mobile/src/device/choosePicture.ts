export type ChosenPicture =
  | { kind: "chosen"; dataUrl: string }
  | { kind: "cancelled" }
  | { kind: "refused"; error: string };

export interface PictureDevice {
  choose(): Promise<ChosenPicture>;
}
