import { UMAMI_BEFORE_SEND } from "../analytics/umami";
import type { UmamiBeforeSend, UmamiEventData, UmamiPayload } from "../analytics/umami";

const isHook = (value: unknown): value is UmamiBeforeSend => typeof value === "function";

/**
 * A stand-in for Umami's tracker with `data-auto-track="false"`, as its `track` and `send` work
 * (`src/tracker/index.ts`): a function argument gets the base payload and returns the one to send,
 * which then passes through `window[UMAMI_BEFORE_SEND]` when one is installed. `sent` holds what
 * would have gone to `/api/send`. Like the real tracker, it sends even with no hook installed,
 * so a test can prove Flump's own code installs it first.
 */
export function fakeUmamiTracker(win: object, base: UmamiPayload): { sent: Array<UmamiPayload> } {
  const sent: Array<UmamiPayload> = [];
  const send = (payload: UmamiPayload) => {
    const hook: unknown = Object.getOwnPropertyDescriptor(win, UMAMI_BEFORE_SEND)?.value;
    const out = isHook(hook) ? hook("event", payload) : payload;
    if (out) {
      sent.push(out);
    }
  };
  const track = (
    arg?: string | ((payload: UmamiPayload) => UmamiPayload),
    data?: UmamiEventData,
  ) => {
    if (typeof arg === "function") {
      send(arg({ ...base }));
    } else if (typeof arg === "string" && data !== undefined) {
      send({ ...base, name: arg, data });
    } else if (typeof arg === "string") {
      send({ ...base, name: arg });
    } else {
      send({ ...base });
    }
  };
  Object.defineProperty(win, "umami", { value: { track }, configurable: true, writable: true });
  return { sent };
}
