/**
 * Which built files a page loads, read from Vite's build manifest (`dist/client/.vite/manifest.json`).
 * Each page is its own chunk (`src/lazyPages.tsx`). The server preloads the requested page's chunk
 * and the shared chunks it imports, so hydration does not wait for a second round trip; the
 * marketing weight check (`scripts/check-marketing-weight.ts`) measures the home page from the same
 * lists. Pure: no file access.
 */

/** The part of a Vite manifest entry this module reads. */
export interface ManifestChunk {
  readonly file: string;
  readonly name?: string;
  readonly src?: string;
  readonly imports?: ReadonlyArray<string>;
  readonly dynamicImports?: ReadonlyArray<string>;
  readonly css?: ReadonlyArray<string>;
  readonly assets?: ReadonlyArray<string>;
  readonly isEntry?: boolean;
}

export type BuildManifest = Readonly<Record<string, ManifestChunk>>;

/** The files a chunk loads at once: itself and everything it imports statically, in load order. */
export function staticClosure(manifest: BuildManifest, key: string): Array<string> {
  const seen = new Set<string>();
  const files: Array<string> = [];
  const visit = (k: string) => {
    if (seen.has(k)) {
      return;
    }
    seen.add(k);
    const chunk = manifest[k];
    if (!chunk) {
      throw new Error(`The build manifest has no chunk ${k}`);
    }
    for (const imported of chunk.imports ?? []) {
      visit(imported);
    }
    files.push(chunk.file);
  };
  visit(key);
  return files;
}

/** The manifest keys a chunk loads at once: itself and its static imports. */
function chunksOf(manifest: BuildManifest, key: string): Array<string> {
  const seen = new Set<string>();
  const visit = (k: string) => {
    if (seen.has(k) || !manifest[k]) {
      return;
    }
    seen.add(k);
    for (const imported of manifest[k]?.imports ?? []) {
      visit(imported);
    }
  };
  visit(key);
  return [...seen];
}

/** The manifest key of the client entry (the script index.html loads). */
export function entryKey(manifest: BuildManifest): string {
  const entries = Object.entries(manifest).filter(([, chunk]) => chunk.isEntry);
  if (entries.length !== 1) {
    throw new Error(`Expected one entry chunk, found ${entries.length}`);
  }
  return entries[0]?.[0] as string;
}

/** A page's own files: its chunk and the shared chunks it imports, less what the entry already loads. */
export function pageFiles(manifest: BuildManifest, pageKey: string): Array<string> {
  const entry = new Set(staticClosure(manifest, entryKey(manifest)));
  return staticClosure(manifest, pageKey).filter((file) => !entry.has(file));
}

/**
 * The files a page may load later by dynamic import (for home: GSAP and three.js), less anything
 * it already loads at once. The entry's own dynamic imports are the other pages' chunks, which this
 * page never loads, so the walk does not enter the entry.
 */
export function pageLazyFiles(manifest: BuildManifest, pageKey: string): Array<string> {
  const entry = entryKey(manifest);
  // Everything the first load brings: the entry's and the page's chunks with their stylesheets and
  // assets (the linked CSS and its fonts), so a lazy chunk that shares them does not count them again.
  const first = new Set(
    [...chunksOf(manifest, entry), ...chunksOf(manifest, pageKey)].flatMap((k) => [
      manifest[k]?.file ?? "",
      ...(manifest[k]?.css ?? []),
      ...(manifest[k]?.assets ?? []),
    ]),
  );
  const lazy = new Set<string>();
  const seen = new Set<string>([entry]);
  const walk = (k: string) => {
    if (seen.has(k)) {
      return;
    }
    seen.add(k);
    const chunk = manifest[k];
    if (!chunk) {
      return;
    }
    for (const imported of chunk.imports ?? []) {
      walk(imported);
    }
    for (const dynamic of chunk.dynamicImports ?? []) {
      for (const file of staticClosure(manifest, dynamic)) {
        if (!first.has(file)) {
          lazy.add(file);
        }
      }
      // A lazy chunk's own stylesheets and assets (images, fonts) load with it.
      for (const k of chunksOf(manifest, dynamic)) {
        for (const file of [...(manifest[k]?.css ?? []), ...(manifest[k]?.assets ?? [])]) {
          if (!first.has(file)) {
            lazy.add(file);
          }
        }
      }
      walk(dynamic);
    }
  };
  walk(pageKey);
  return [...lazy];
}

/** The web fonts every page draws above the fold with, by their @fontsource file name. */
const PRELOADED_FONTS = ["inter", "plus-jakarta-sans"] as const;

/**
 * `<link rel="preload">` tags for the Latin Inter and Plus Jakarta Sans files, which the entry's
 * stylesheet names (`@repo/ui/fonts.css`). Without them the browser finds the fonts only once the
 * stylesheet is parsed and text uses them, after the first paint. Only the Latin subset: the other
 * subsets load when a character needs them. Throws when the build has lost either file, so the
 * server refuses to start rather than quietly preloading nothing.
 */
export function fontPreloadLinks(manifest: BuildManifest): string {
  const assets = manifest[entryKey(manifest)]?.assets ?? [];
  const files = PRELOADED_FONTS.map((name) =>
    assets.find((file) =>
      new RegExp(`^assets/${name}-latin-wght-normal-[\\w-]+\\.woff2$`).test(file),
    ),
  );
  const missing = PRELOADED_FONTS.filter((_, i) => !files[i]);
  if (missing.length > 0) {
    throw new Error(`The build manifest has no Latin font file for ${missing.join(", ")}`);
  }
  return files
    .map((file) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="/${file}">`)
    .join("");
}

/** `<link rel="modulepreload">` tags for a page's own files. */
export function pagePreloadLinks(manifest: BuildManifest, pageKey: string): string {
  if (!manifest[pageKey]) {
    return "";
  }
  return pageFiles(manifest, pageKey)
    .filter((file) => file.endsWith(".js"))
    .map((file) => `<link rel="modulepreload" crossorigin href="/${file}">`)
    .join("");
}
