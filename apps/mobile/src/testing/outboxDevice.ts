/**
 * A phone's waiting-edits file for screen tests (`OutboxProvider`): kept in memory, sealed to one
 * owner as the real one is, and able to start with edits already saved.
 */
import type { CacheStore } from "../data/cacheStore";
import { OUTBOX_FORMAT, PROFILE_ROW, readOutboxFile } from "../data/outbox";
import type { EditFields, EditsDevice, QueuedEdit } from "../data/outbox";

const TEST_OUTBOX_OWNER = "owner_hash_test";

export function memoryOutboxDevice(saved: ReadonlyArray<QueuedEdit> = []) {
  const state = {
    text:
      saved.length > 0
        ? JSON.stringify({ format: OUTBOX_FORMAT, edits: saved })
        : (null as string | null),
  };
  const store: CacheStore = {
    read: async (owner) => (owner === TEST_OUTBOX_OWNER ? state.text : null),
    write: async (text) => {
      state.text = text;
    },
    wipe: async () => {
      state.text = null;
      return true;
    },
  };
  let ids = 0;
  const device: EditsDevice = {
    store,
    owner: async () => TEST_OUTBOX_OWNER,
    newId: () => {
      ids += 1;
      return `test-edit-${ids}`;
    },
    subscribeCleared: () => () => {},
  };
  return {
    device,
    /** The edits on the "phone" now. */
    saved: (): Array<QueuedEdit> => (state.text ? (readOutboxFile(state.text) ?? []) : []),
  };
}

/** A change to the profile already kept on the phone, waiting to be sent: `body`'s fields only. */
export function keptProfileEdit(body: EditFields): QueuedEdit {
  return {
    id: "kept-profile",
    kind: "profile.update",
    queuedAt: 0,
    target: PROFILE_ROW,
    body,
    base: Object.fromEntries(Object.keys(body).map((field) => [field, null])),
    version: null,
  };
}
