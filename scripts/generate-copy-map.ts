import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { COPY_SCAN_DIRS } from "./check-copy";
import { loadClaims } from "./check-copy-claims";
import { withProof } from "./lib/copy-claims";
import {
  buildCopyMap,
  buildImportGraph,
  copyMapCsv,
  parseModule,
  SURFACE_LABELS,
  FRAME_TITLE,
} from "./lib/copy-map";
import type { CopyMap, MapPageInput, ModuleInfo } from "./lib/copy-map";
import { extractCopyStrings } from "./lib/copy-strings";
import type { CopyString } from "./lib/copy-strings";
import { loadFunctionalityMap } from "./lib/functionality-map-fs";
import { collectFiles, readSource, repoRoot } from "./lib/scan";

/**
 * Writes the copy map: one page that lists every user-facing string on the website, the web app
 * and the phone app, by page and section, with strings used in more than one place linked.
 *
 *   bun run copy-map                      write copy-map/copy-map.html (and .csv, .json)
 *   bun run copy-map -- --out <dir>       write them somewhere else
 *
 * The output is generated, not committed: run it on the commit you want to review.
 */

// The packages that hold copy shown on more than one surface. MCP tool text is read by a model,
// not shown on a page, so it stays in the copy guard's inventory but not in this map.
// The API contract holds some words both the web and phone apps show (ask-copy.ts).
const MAP_DIRS = [
  ...COPY_SCAN_DIRS.filter((d) => d !== "packages/mcp/src"),
  "packages/api-contract/src",
];
// Styles, dev gallery states, test data and the design system's own reference pages are never
// shown to a user.
const SKIP =
  /\.styles\.ts$|\.states\.ts$|fixtures\.ts$|TestData\.ts$|\/(testing|testUtils|test|test-vectors|__tests__|__fixtures__)\/|^packages\/ui\/src\/(foundations|templates)\//;

/** The layouts around every page: they are not pages in the functionality map. */
const FRAMES: Array<MapPageInput> = [
  {
    id: "frame",
    app: "web",
    route: "",
    title: FRAME_TITLE,
    routeFile: "apps/web/app/root.tsx",
    sections: [],
  },
  {
    id: "frame",
    app: "mobile",
    route: "",
    title: FRAME_TITLE,
    routeFile: "apps/mobile/app/_layout.tsx",
    sections: [
      { id: "signed-out", component: "apps/mobile/app/(signed-out)/_layout.tsx" },
      { id: "signed-in", component: "apps/mobile/app/(app)/_layout.tsx" },
      { id: "tab-bar", component: "apps/mobile/app/(app)/(tabs)/_layout.tsx" },
    ],
  },
  {
    id: "frame",
    app: "marketing",
    route: "",
    title: FRAME_TITLE,
    routeFile: "apps/marketing/src/App.tsx",
    sections: [],
  },
];

function main() {
  const args = process.argv.slice(2);
  const outAt = args.indexOf("--out");
  const outDir = resolve((outAt >= 0 && args[outAt + 1]) || resolve(repoRoot, "copy-map"));
  const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: repoRoot })
    .toString()
    .trim();

  const files = collectFiles(repoRoot, MAP_DIRS).filter((f) => !SKIP.test(f));
  const modules = new Map<string, ModuleInfo>();
  const strings = new Map<string, Array<CopyString>>();
  for (const file of files) {
    const source = readSource(repoRoot, file);
    modules.set(file, parseModule(source, file));
    const found = extractCopyStrings(source, file);
    if (found.length) {
      strings.set(file, found);
    }
  }
  const { pages } = loadFunctionalityMap(repoRoot);
  const placed = buildCopyMap({
    commit,
    modules,
    graph: buildImportGraph(modules),
    strings,
    pages: [
      ...FRAMES,
      ...pages.map(({ page }) => ({
        id: page.id,
        app: page.app,
        route: page.route,
        title: page.title,
        routeFile: page.route_file,
        sections: page.sections.map((s) => ({ id: s.id, component: s.component })),
      })),
    ],
  });
  const map = withProof(placed, loadClaims().record.claims);

  mkdirSync(outDir, { recursive: true });
  const html = resolve(outDir, "copy-map.html");
  writeFileSync(html, renderHtml(map));
  writeFileSync(resolve(outDir, "copy-map.csv"), copyMapCsv(map));
  writeFileSync(resolve(outDir, "copy-map.json"), JSON.stringify(map));
  const shared = map.texts.filter(
    (t) => new Set(t.uses.map((u) => map.occurrences[u]?.file)).size > 1,
  );
  console.log(
    `copy map: ${map.occurrences.length} uses of ${map.texts.length} strings in ${map.files.length} files, ` +
      `${shared.length} used in more than one file -> ${html}`,
  );
}

/** A self-contained page: data inlined as JSON, all text set through textContent. */
function renderHtml(map: CopyMap): string {
  const data = JSON.stringify({ ...map, surfaceLabels: SURFACE_LABELS }).replaceAll(
    "<",
    String.raw`\u003c`,
  );
  return `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Flump copy map</title>
<meta name="claude:search" content="A review page of every sentence, label and button text in the Flump website, web app and phone app, grouped by app, page and section. Search all copy, filter to words written in more than one place, and see where each is used. Like a copy deck or string inventory.">
<style>${CSS}</style>
</head>
<body>
<header>
  <h1>Flump copy map</h1>
  <p id="summary"></p>
  <div class="controls">
    <input id="q" type="search" placeholder="Search all copy" aria-label="Search all copy">
    <label><input type="checkbox" id="shared"> Only words written in more than one place</label>
    <label><input type="checkbox" id="across"> Only words shown in more than one app</label>
    <label><input type="checkbox" id="claims"> Only claims, with their proof</label>
    <button id="csv" type="button">Download spreadsheet</button>
  </div>
</header>
<div class="layout">
  <nav id="nav" aria-label="Pages"></nav>
  <main id="main"></main>
</div>
<script id="data" type="application/json">${data}</script>
<script>${CLIENT_JS}</script>
</body>
</html>
`;
}

const CSS = `
:root { color-scheme: light dark; --bg: #fbfaf7; --fg: #1d1d1b; --muted: #6b6a65; --line: #e3e0d8; --card: #fff; --accent: #2f6b4f; --tag: #e6f0ea; --tag2: #f3e7d3; }
@media (prefers-color-scheme: dark) { :root:not([data-theme=light]) { --bg: #141513; --fg: #ecebe6; --muted: #a3a29b; --line: #2c2d2a; --card: #1c1d1a; --accent: #7cc4a0; --tag: #22382d; --tag2: #3a3020; } }
:root[data-theme=dark] { color-scheme: dark; --bg: #141513; --fg: #ecebe6; --muted: #a3a29b; --line: #2c2d2a; --card: #1c1d1a; --accent: #7cc4a0; --tag: #22382d; --tag2: #3a3020; }
:root[data-theme=light] { color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0; font: 15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; background: var(--bg); color: var(--fg); }
header { position: sticky; top: 0; z-index: 2; background: var(--bg); border-bottom: 1px solid var(--line); padding: 16px 24px; }
h1 { margin: 0 0 4px; font-size: 22px; }
#summary { margin: 0 0 12px; color: var(--muted); }
.controls { display: flex; flex-wrap: wrap; gap: 12px 20px; align-items: center; }
#q { flex: 1 1 280px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--fg); font: inherit; }
button { font: inherit; padding: 8px 14px; border-radius: 8px; border: 1px solid var(--accent); background: transparent; color: var(--accent); cursor: pointer; }
.layout { display: grid; grid-template-columns: 300px 1fr; min-height: calc(100vh - 140px); }
nav { border-right: 1px solid var(--line); padding: 12px 0; overflow: auto; max-height: calc(100vh - 140px); position: sticky; top: 140px; }
nav h2 { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); margin: 16px 20px 4px; }
nav a { display: flex; justify-content: space-between; gap: 8px; padding: 4px 20px; color: var(--fg); text-decoration: none; font-size: 14px; }
nav a:hover, nav a[aria-current] { background: var(--tag); }
nav a span { color: var(--muted); font-variant-numeric: tabular-nums; }
main { padding: 16px 24px 64px; min-width: 0; }
main h2 { margin: 8px 0 2px; font-size: 20px; }
main .route { color: var(--muted); margin: 0 0 12px; font-family: ui-monospace, monospace; font-size: 13px; }
main h3 { font-size: 15px; margin: 20px 0 6px; color: var(--accent); }
.row { background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 8px 12px; margin: 6px 0; }
.text { font-size: 15px; }
.meta { display: flex; flex-wrap: wrap; gap: 6px 10px; margin-top: 4px; font-size: 12px; color: var(--muted); }
.meta a { color: var(--muted); }
.tag { display: inline-block; padding: 0 8px; border-radius: 999px; background: var(--tag); color: var(--fg); font-size: 12px; cursor: pointer; border: 0; }
.tag.across { background: var(--tag2); }
.tag.one { cursor: default; }
.uses { margin: 6px 0 0; padding-left: 18px; font-size: 13px; }
.uses a { color: var(--accent); cursor: pointer; }
.proof { margin: 8px 0 0; padding-left: 10px; border-left: 2px solid var(--accent); font-size: 13px; overflow-wrap: anywhere; }
.proof p { margin: 0; }
.proof ul { margin: 2px 0 0; padding-left: 18px; color: var(--muted); }
.empty { color: var(--muted); }
@media (max-width: 800px) { header { position: static; } .layout { grid-template-columns: 1fr; } nav { position: static; max-height: 40vh; border-right: 0; border-bottom: 1px solid var(--line); } }
`;

const CLIENT_JS = `
const D = JSON.parse(document.getElementById("data").textContent);
const REPO = "https://github.com/mgallagher56/flump/blob/" + D.generatedFrom + "/";
const el = (tag, props, ...kids) => { const n = document.createElement(tag); Object.assign(n, props || {}); for (const k of kids) n.append(k); return n; };
const surfaceOfFile = (f) => f.startsWith("apps/marketing/") ? "marketing" : f.startsWith("apps/web/") ? "web" : f.startsWith("apps/mobile/") ? "mobile" : "shared";
const surfacesOf = (t) => new Set(D.texts[t].uses.flatMap((u) => { const o = D.occurrences[u]; return o.places.length ? o.places.map(([p]) => D.pages[p].surface) : [surfaceOfFile(D.files[o.file])]; }));
const filesOf = (t) => new Set(D.texts[t].uses.map((u) => D.occurrences[u].file));
const appsOf = (t) => [...surfacesOf(t)].filter((s) => s !== "shared");
const isShared = (t) => filesOf(t).size > 1;
const isAcross = (t) => appsOf(t).length > 1;
const isClaim = (t) => D.texts[t].claims.length > 0;
const pretty = (id) => id ? id.charAt(0).toUpperCase() + id.slice(1).replaceAll("-", " ") : id;

// Group occurrences by page key ("p<index>") or by folder for unplaced files.
const groups = new Map();
const add = (key, section, o) => { if (!groups.has(key)) groups.set(key, new Map()); const g = groups.get(key); if (!g.has(section)) g.set(section, []); g.get(section).push(o); };
D.occurrences.forEach((o, i) => {
  if (o.places.length) for (const [p, s] of o.places) add("p" + p, s, i);
  else { const f = D.files[o.file]; add("u:" + surfaceOfFile(f), f.slice(0, f.lastIndexOf("/")), i); }
});
const pageLabel = (key) => {
  if (!key.startsWith("p")) return "Not on a mapped page";
  const pg = D.pages[+key.slice(1)];
  if (pg.key === "marketing/feature-detail") return "Area pages (Accounts, Budget, Pay, Savings, Debt)";
  if (pg.key === "marketing/home") return "Home";
  return pg.title.replace(/ [|] Flump$/, "");
};
const pageRoute = (key) => key.startsWith("p") ? D.pages[+key.slice(1)].route : "Strings in files no mapped page imports";

const safeHash = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ""; } };
const state = { key: null, q: "", shared: false, across: false, claims: false };
const passes = (i) => { const t = D.occurrences[i].text; if (state.shared && !isShared(t)) return false; if (state.across && !isAcross(t)) return false; if (state.claims && !isClaim(t)) return false; return !state.q || D.texts[t].text.toLowerCase().includes(state.q); };

function placeName(o) {
  if (!o.places.length) return D.surfaceLabels[surfaceOfFile(D.files[o.file])] + ": not on a mapped page";
  return o.places.map(([p, s]) => D.surfaceLabels[D.pages[p].surface] + ": " + pageLabel("p" + p) + (s === "page" ? "" : " (" + pretty(s) + ")")).join("; ");
}
function row(i) {
  const o = D.occurrences[i], t = D.texts[o.text], file = D.files[o.file];
  const meta = el("div", { className: "meta" }, el("a", { href: REPO + file + "#L" + o.line, target: "_blank", rel: "noopener", textContent: file + ":" + o.line }));
  const r = el("div", { className: "row" }, el("div", { className: "text", textContent: t.text }), meta);
  for (const c of t.claims) {
    const { fact, proof } = D.claims[c];
    r.append(el("div", { className: "proof" }, el("p", { textContent: "Claim: " + fact }), el("ul", {}, ...proof.map((p) => el("li", { textContent: p })))));
  }
  const others = t.uses.filter((u) => u !== i);
  const apps = appsOf(o.text);
  if (apps.length > 1 && !isShared(o.text)) {
    meta.prepend(el("span", { className: "tag one", textContent: "One source, shown in " + apps.map((s) => D.surfaceLabels[s]).join(", ") }));
  }
  if (others.length) {
    const copies = filesOf(o.text).size;
    const tag = el("button", { type: "button", className: "tag" + (copies > 1 ? " across" : ""), textContent: copies > 1 ? "Written in " + copies + " places" + (apps.length > 1 ? " (" + apps.map((s) => D.surfaceLabels[s]).join(", ") + ")" : "") : "Used " + t.uses.length + " times in this file" });
    tag.setAttribute("aria-expanded", "false");
    meta.prepend(tag);
    let list = null;
    tag.addEventListener("click", () => {
      if (list) { list.remove(); list = null; tag.setAttribute("aria-expanded", "false"); return; }
      tag.setAttribute("aria-expanded", "true");
      list = el("ul", { className: "uses" });
      for (const u of others) {
        const ou = D.occurrences[u];
        const a = el("a", { textContent: placeName(ou) });
        a.addEventListener("click", () => { const key = ou.places.length ? "p" + ou.places[0][0] : "u:" + surfaceOfFile(D.files[ou.file]); go(key); });
        list.append(el("li", {}, a, " ", el("a", { href: REPO + D.files[ou.file] + "#L" + ou.line, target: "_blank", rel: "noopener", textContent: D.files[ou.file] + ":" + ou.line })));
      }
      r.append(list);
    });
  }
  return r;
}
function renderMain() {
  const main = document.getElementById("main"); main.replaceChildren();
  const keys = state.q ? [...groups.keys()] : [state.key];
  let shown = 0;
  for (const key of keys) {
    const g = groups.get(key); if (!g) continue;
    const blocks = [];
    for (const [section, list] of [...g.entries()].sort((a, b) => a[0] === "page" ? -1 : b[0] === "page" ? 1 : a[0].localeCompare(b[0]))) {
      const seen = new Set(); const rows = [];
      for (const i of list) { const t = D.occurrences[i].text; if (seen.has(t) || !passes(i)) continue; seen.add(t); rows.push(row(i)); }
      if (rows.length) blocks.push(el("h3", { textContent: section === "page" ? "Whole page" : key.startsWith("u:") ? section : pretty(section) }), ...rows);
      shown += rows.length;
    }
    if (blocks.length) main.append(el("h2", { textContent: (key.startsWith("p") ? D.surfaceLabels[D.pages[+key.slice(1)].surface] : D.surfaceLabels[key.slice(2)]) + ": " + pageLabel(key) }), el("p", { className: "route", textContent: pageRoute(key) }), ...blocks);
  }
  if (!shown) main.append(el("p", { className: "empty", textContent: "No copy matches." }));
}
function renderNav() {
  const nav = document.getElementById("nav"); nav.replaceChildren();
  for (const surface of ["marketing", "web", "mobile", "shared"]) {
    const keys = [...groups.keys()].filter((k) => k.startsWith("p") ? D.pages[+k.slice(1)].surface === surface : k === "u:" + surface);
    if (!keys.length) continue;
    nav.append(el("h2", { textContent: D.surfaceLabels[surface] }));
    keys.sort((a, b) => (a.startsWith("u:") ? 1 : 0) - (b.startsWith("u:") ? 1 : 0) || pageLabel(a).localeCompare(pageLabel(b)));
    for (const key of keys) {
      const n = new Set([...groups.get(key).values()].flat().filter(passes).map((i) => D.occurrences[i].text)).size;
      const a = el("a", { href: "#" + encodeURIComponent(key) }, el("b", { textContent: pageLabel(key) }), el("span", { textContent: String(n) }));
      a.querySelector("b").style.fontWeight = "normal";
      if (key === state.key && !state.q) a.setAttribute("aria-current", "page");
      nav.append(a);
    }
  }
}
function go(key) { state.key = key; state.q = ""; document.getElementById("q").value = ""; location.hash = encodeURIComponent(key); render(); window.scrollTo(0, 0); }
function render() { renderNav(); renderMain(); }
window.addEventListener("hashchange", () => { const k = safeHash(); if (groups.has(k) && k !== state.key) { state.key = k; render(); } });
document.getElementById("q").addEventListener("input", (e) => { state.q = e.target.value.trim().toLowerCase(); render(); });
document.getElementById("shared").addEventListener("change", (e) => { state.shared = e.target.checked; render(); });
document.getElementById("across").addEventListener("change", (e) => { state.across = e.target.checked; render(); });
document.getElementById("claims").addEventListener("change", (e) => { state.claims = e.target.checked; render(); });
document.getElementById("csv").addEventListener("click", () => {
  const cell = (v) => { let s = String(v); if (/^[=+\\-@\\t\\r]/.test(s)) s = "'" + s; return /[",\\n\\r]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s; };
  const rows = [["Surface", "Page", "Route", "Section", "Text", "Used in places", "File", "Line", "Claim", "Proof"]];
  D.occurrences.forEach((o, i) => { if (!passes(i)) return; const t = D.texts[o.text], f = D.files[o.file], claims = t.claims.map((c) => D.claims[c]); const places = o.places.length ? o.places : [[-1, ""]];
    for (const [p, s] of places) { const pg = D.pages[p]; rows.push([D.surfaceLabels[pg ? pg.surface : surfaceOfFile(f)], pg ? pg.title : "Not on a mapped page", pg ? pg.route : "", s, t.text, t.uses.length, f, o.line, claims.map((c) => c.fact).join("\\n"), claims.flatMap((c) => c.proof).join("\\n")]); } });
  const blob = new Blob([rows.map((r) => r.map(cell).join(",")).join("\\n")], { type: "text/csv" });
  const a = el("a", { href: URL.createObjectURL(blob), download: "flump-copy-map-" + D.generatedFrom + ".csv" }); a.click();
});
const n = (x) => x.toLocaleString("en-GB");
const sharedCount = D.texts.filter((_, t) => isShared(t)).length, acrossCount = D.texts.filter((_, t) => isAcross(t)).length, claimCount = D.texts.filter((_, t) => isClaim(t)).length;
document.getElementById("summary").textContent = n(D.texts.length) + " different strings, from commit " + D.generatedFrom + ". " + n(sharedCount) + " are written in more than one place; " + n(acrossCount) + " are shown in more than one app; " + n(claimCount) + " make a claim and show its proof.";
const first = safeHash();
state.key = groups.has(first) ? first : [...groups.keys()].find((k) => k.startsWith("p") && D.pages[+k.slice(1)].key === "marketing/home") || [...groups.keys()][0];
render();
`;

main();
