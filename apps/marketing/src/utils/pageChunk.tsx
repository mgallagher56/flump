import { createElement, use } from "react";
import type { ComponentType } from "react";

/** One page in a chunk of its own: loaded once, then kept. */
export interface PageChunk<P> {
  /** Starts loading the chunk (once) and resolves with the component. */
  preload: () => Promise<ComponentType<P>>;
  /** The component to show for these props, or the promise a render waits for first. */
  read: (props: P) => ComponentType<P> | Promise<ComponentType<P>>;
}

/** `late` names the late parts a link to the page waits for. */
export function pageChunk<P>(
  load: () => Promise<ComponentType<P>>,
  late: (props: P) => ReadonlyArray<LatePartId> = () => [],
): PageChunk<P> {
  let loaded: ComponentType<P> | undefined;
  let pending: Promise<ComponentType<P>> | undefined;
  // The parts of the page the visit opened on: the client entry had loaded its chunk already.
  let opened: string | undefined;
  // One promise for each set of parts, so a render reads the same one each time, as `use` asks.
  const waits = new Map<string, Promise<ComponentType<P>>>();
  const preload = () => {
    pending ??= load().then((component) => {
      loaded = component;
      return component;
    });
    return pending;
  };
  return {
    preload,
    read: (props) => {
      const parts = late(props);
      const key = parts.join(" ");
      if (loaded && waits.size === 0) {
        opened ??= key;
      }
      const wait =
        waits.get(key) ?? (loaded && opened === key ? undefined : withLateParts(preload(), parts));
      if (!wait) {
        return loaded ?? preload();
      }
      waits.set(key, wait);
      return wait;
    },
  };
}

/**
 * Renders a page from its chunk. Unlike `React.lazy`, a page whose chunk has already loaded renders
 * at once, so the client entry can load the current page and then hydrate with no suspense and no
 * mismatch. A page reached by a link suspends once while its chunk and its late parts load; the
 * router's transition keeps the old page on screen meanwhile.
 */
export function ChunkPage<P extends object>({ chunk, props }: { chunk: PageChunk<P>; props: P }) {
  const page = chunk.read(props);
  return createElement(page instanceof Promise ? use(page) : page, props);
}

/** The `id` of a late part's own element, by which the server's drawing of it is found. */
export type LatePartId = "charts" | "more-detail" | "try-it";

/** The late parts of every page whose code has loaded: each adds itself as its module runs. */
export const lateParts = new Map<LatePartId, () => Promise<object | null>>();

/** Loads the late parts named, or every one known so far. */
export async function loadLateParts(
  ids: ReadonlyArray<LatePartId> = [...lateParts.keys()],
): Promise<void> {
  await Promise.all(ids.map((id) => lateParts.get(id)?.()));
}

/** The longest a link waits for the late parts of the page it opens. */
export const LATE_PARTS_WAIT_MS = 3000;

async function withLateParts<P>(
  page: Promise<ComponentType<P>>,
  late: ReadonlyArray<LatePartId>,
): Promise<ComponentType<P>> {
  const component = await page;
  if (late.length > 0) {
    const limit = new Promise<void>((resolve) => {
      setTimeout(resolve, LATE_PARTS_WAIT_MS);
    });
    await Promise.race([loadLateParts(late), limit]);
  }
  return component;
}

/** The address the server drew the page for: only its drawings may be kept. */
export const firstPath = typeof window === "undefined" ? null : window.location.pathname;
