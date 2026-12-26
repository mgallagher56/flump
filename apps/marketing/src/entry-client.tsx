import "@repo/ui/fonts.css";
import "./index.css";
import App from "./App";
import { createClientEntry } from "./app-shell/entry-client";
import { lazyPages, preloadPage } from "./lazyPages";
import { pageForPath } from "./pageSet";
import { startVisitCounting } from "./utils/visitCounting";

// Counting visits: the tracker's hook first, then this page's one view (sent once the tracker, a
// deferred script only on the page when configured, has loaded) and the sign-up event. The
// tracker sends nothing by itself, so without this bundle nothing is counted.
startVisitCounting();

// Somebody from one of our adverts (`ADVERT_PARAM`). Everyone else loads none of it.
if (window.location.search.includes("campaign=")) {
  void import("./utils/advertArrival").then((m) => m.startAdvertArrival());
}

const ClientApp = () => <App pages={lazyPages} />;

// Load this page's chunk first, so hydration finds it ready and never suspends. The server has
// already asked the browser to fetch it (a modulepreload link), so this rarely waits.
void preloadPage(pageForPath(window.location.pathname)).then(() =>
  createClientEntry({ App: ClientApp, providers: [] }),
);
