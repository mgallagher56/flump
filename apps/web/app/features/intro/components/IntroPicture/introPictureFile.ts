import type { IntroPicture } from "./IntroPicture";

/** Asks for the example picture, which holds every drawing, apart from the help that shows it. */
export const fetchIntroPicture = async (): Promise<{ Picture: typeof IntroPicture }> => ({
  Picture: (await import("./IntroPicture")).IntroPicture,
});
