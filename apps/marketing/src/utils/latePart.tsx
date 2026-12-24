import { css } from "@repo/ui/styled-system/css";
import { createElement, Suspense, use, useState } from "react";
import type { ComponentType, ReactNode } from "react";
import { firstPath, lateParts } from "./pageChunk";
import type { LatePartId } from "./pageChunk";

// Apart from `pageChunk.tsx`, which every page loads, so the legal pages never carry this file.

/** A part of a page in a chunk of its own. */
export interface LateChunk<P> {
  id: LatePartId;
  loaded?: ComponentType<P>;
  /** Loads the chunk, or tries again after a failure. Resolves with null when it cannot load. */
  preload: () => Promise<ComponentType<P> | null>;
}

/**
 * A part of a page in a chunk of its own, so it never weighs on the page's first load. Show it with
 * `LatePart`, and name it beside its page in `lazyPages.tsx`. Make it at module level, so it is
 * known as soon as its page's code has run.
 */
export function lateChunk<P>(id: LatePartId, load: () => Promise<ComponentType<P>>): LateChunk<P> {
  let pending: Promise<ComponentType<P> | null> | undefined;
  const arrive = (component: ComponentType<P>) => {
    chunk.loaded = component;
    return component;
  };
  const fail = () => {
    // The next page to show the part tries again.
    pending = undefined;
    return null;
  };
  const chunk: LateChunk<P> = {
    id,
    preload: () => {
      pending ??= load().then(arrive, fail);
      return pending;
    },
  };
  lateParts.set(id, chunk.preload);
  return chunk;
}

const kept = css({ display: "contents" });

/**
 * The server's drawing of a part, for when React has to take the original down: something round it
 * changed (the theme, say) before its code arrived, or its code cannot load.
 */
function KeptDrawing({ id }: { id: LatePartId }) {
  const [drawing] = useState(() =>
    typeof document === "undefined" ? null : document.getElementById(id)?.cloneNode(true),
  );
  return (
    drawing && (
      <div
        className={kept}
        ref={(node) => {
          node?.replaceChildren(drawing);
        }}
      />
    )
  );
}

export interface LatePartProps<P> {
  chunk: LateChunk<P>;
  props: P;
}

/** What one showing of a part goes by, from the moment it mounts. */
const mount = <P,>(chunk: LateChunk<P>) => ({
  /** Unset when the code is there already. One promise for each mount, as React asks of `use`. */
  part: chunk.loaded ? undefined : chunk.preload(),
  /** Whether it mounted on the page the server drew. */
  fromServer: typeof window !== "undefined" && window.location.pathname === firstPath,
});

function LateBody<P extends object>({
  chunk,
  props,
  part,
  children,
}: LatePartProps<P> & { part?: Promise<ComponentType<P> | null>; children: ReactNode }) {
  const component = part ? use(part) : chunk.loaded;
  return component ? createElement(component, props) : children;
}

/**
 * Renders a late part. The server loads it before it renders, so the page it sends is whole, and
 * that drawing stays on screen while the browser fetches the code, and for good if it cannot. A
 * page reached by a link waits for its late parts, so nothing moves under an anchor once it shows.
 * Give it a `key` for the page it is on: a failed load is tried again when it mounts anew.
 */
export function LatePart<P extends object>({ chunk, props }: LatePartProps<P>) {
  const [{ part, fromServer }] = useState(() => mount(chunk));
  const drawing = fromServer && <KeptDrawing id={chunk.id} />;
  return (
    <Suspense fallback={drawing}>
      <LateBody chunk={chunk} part={part} props={props}>
        {drawing}
      </LateBody>
    </Suspense>
  );
}
