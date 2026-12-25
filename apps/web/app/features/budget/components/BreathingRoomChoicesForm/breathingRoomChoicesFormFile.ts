import type { BreathingRoomChoicesForm } from "./BreathingRoomChoicesForm";

export type BreathingRoomChoicesFormComponent = typeof BreathingRoomChoicesForm;

let fetched: BreathingRoomChoicesFormComponent | null = null;

export const fetchedBreathingRoomChoicesForm = (): BreathingRoomChoicesFormComponent | null =>
  fetched;

export const fetchBreathingRoomChoicesForm =
  async (): Promise<BreathingRoomChoicesFormComponent> => {
    const module = await import("./BreathingRoomChoicesForm");
    fetched = module.BreathingRoomChoicesForm;
    return fetched;
  };
