/**
 * The Group expenses link last opened on this phone. Anyone holding a link's secret can look at the
 * group, so the secret stays here, in memory and the phone's secure store: a route, a query key and
 * a counted visit only ever say "/split". Kept for a week, as the website's cookie is, so the group
 * can be found again after signing in, and forgotten sooner once the link stops working.
 */
import { SplitLinkToken } from "@flump/api-contract";
import { SPLIT_LINK_KEY } from "./storageKeys";
import { deviceSecureStore } from "./themePreference";
import type { SyncSecureStoreLike } from "./themePreference";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export interface SplitLink {
  readonly token: string;
  /** Which person in the group the reader says they are, or null until they choose. */
  readonly me: string | null;
  /** When it was opened, in milliseconds. */
  readonly openedAt: number;
}

export interface SplitLinkState {
  readonly link: SplitLink | null;
  /** A link was opened and does not work, rather than none being here at all. */
  readonly gone: boolean;
}

export interface SplitLinkStore {
  /** The same object until something changes, for `useSyncExternalStore`. */
  getState: () => SplitLinkState;
  subscribe: (listener: () => void) => () => void;
  /** Takes the place of any link held; null is an address that cannot be a link. */
  open(token: string | null): void;
  choose(personId: string | null): void;
  /** The server says the link does not work. A link opened since is left alone. */
  stopped(link: SplitLink): void;
  /** The reader has joined by it. A link opened since is left alone. */
  joined(link: SplitLink): void;
  /** Forgets it, in memory at once: signed out, or the account has gone. Never throws. */
  clear(): Promise<void>;
  /**
   * Forgets one kept from an earlier launch, for a reinstall or a session found to be over as the
   * app starts: the link that opened the app just now stays. False when the phone still holds it.
   */
  clearSaved(): Promise<boolean>;
  /** Forgets one more than a week old. Never throws. */
  sweep(): Promise<void>;
}

const NONE: SplitLinkState = { link: null, gone: false };
const GONE: SplitLinkState = { link: null, gone: true };

function parse(value: string | null): SplitLink | null {
  if (!value) {
    return null;
  }
  try {
    const saved: unknown = JSON.parse(value);
    if (typeof saved !== "object" || saved === null || !("token" in saved && "openedAt" in saved)) {
      return null;
    }
    const token = SplitLinkToken.safeParse(saved.token);
    const me = "me" in saved && typeof saved.me === "string" ? saved.me : null;
    return token.success && typeof saved.openedAt === "number"
      ? { token: token.data, me, openedAt: saved.openedAt }
      : null;
  } catch {
    return null;
  }
}

/** `device` is null in a host without the secure store: the link then lasts while the app is open. */
export function createSplitLinkStore(
  device: { store: SyncSecureStoreLike; accessible: number } | null,
  now: () => number = Date.now,
): SplitLinkStore {
  const options = { keychainAccessible: device?.accessible ?? 0 };
  const listeners = new Set<() => void>();
  let state: SplitLinkState | null = null;
  // One write at a time, so a slow save never lands after the clear that followed it.
  let writing: Promise<boolean> = Promise.resolve(true);
  /** The link held was opened since the app started, not read back from the phone. */
  let openedNow = false;

  /** The clock turned back counts too: its age is then not known. */
  const isOld = ({ openedAt }: SplitLink) => openedAt > now() || now() - openedAt > WEEK_MS;

  async function save(value: string): Promise<boolean> {
    try {
      await device?.store.setItemAsync(SPLIT_LINK_KEY, value, options);
      return true;
    } catch {
      // A link that is not saved lasts while the app is open.
      return false;
    }
  }

  async function remove(): Promise<boolean> {
    try {
      await device?.store.deleteItemAsync(SPLIT_LINK_KEY, options);
      return true;
    } catch {
      // Not deleted, it is written over: an empty value is no link.
      return save("");
    }
  }

  function write(link: SplitLink | null): Promise<boolean> {
    const written = writing.then(() => (link ? save(JSON.stringify(link)) : remove()));
    writing = written;
    return written;
  }

  function set(next: SplitLinkState): Promise<boolean> {
    state = next;
    for (const listener of listeners) {
      listener();
    }
    return write(next.link);
  }

  function getState(): SplitLinkState {
    if (state === null) {
      let link: SplitLink | null = null;
      try {
        link = parse(device?.store.getItem(SPLIT_LINK_KEY, options) ?? null);
      } catch {
        // A locked iPhone cannot read it now. A link that is opened comes with its secret.
      }
      state = link ? { link, gone: false } : NONE;
    }
    return state;
  }

  /** Lets go of this link alone, not one opened since. */
  function drop(link: SplitLink, next: SplitLinkState) {
    const held = getState().link;
    if (held?.token === link.token && held.openedAt === link.openedAt) {
      void set(next);
    }
  }

  return {
    getState,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    open(token) {
      const held = getState().link;
      openedNow = true;
      if (!token) {
        void set(GONE);
        return;
      }
      // The same link again keeps the name that was chosen.
      void set({
        link: { token, me: held?.token === token ? held.me : null, openedAt: now() },
        gone: false,
      });
    },
    choose(personId) {
      const { link } = getState();
      if (link) {
        void set({ link: { ...link, me: personId }, gone: false });
      }
    },
    stopped: (link) => drop(link, GONE),
    joined: (link) => drop(link, NONE),
    async clear() {
      await set(NONE);
    },
    // The link that opened the app has taken the old one's place, once it is saved.
    clearSaved: () => (openedNow ? writing : set(NONE)),
    async sweep() {
      const { link } = getState();
      if (link && isOld(link)) {
        await set(GONE);
      }
    },
  };
}

let shared: SplitLinkStore | null = null;

/** This phone's one store: the link's own way in, the screens and sign-out all use it. */
export function deviceSplitLink(): SplitLinkStore {
  shared ??= createSplitLinkStore(deviceSecureStore());
  return shared;
}
