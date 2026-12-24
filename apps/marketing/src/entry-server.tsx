import "./index.css";
import App from "./App";
import { createServerEntry } from "./app-shell/entry-server";
import { eagerPages } from "./eagerPages";
import { resolveStatus } from "./routes";
import { loadLateParts } from "./utils/pageChunk";

// Every page is in this bundle, so its late parts are all known by now.
await loadLateParts();

const ServerApp = () => <App pages={eagerPages} />;

export const render = createServerEntry({
  App: ServerApp,
  providers: [],
  resolveStatus,
});
