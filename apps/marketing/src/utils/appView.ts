// Plain constants with no React or Panda imports, so vite.config.ts can inline the script into
// index.html beside the theme script.

/**
 * How the phone app marks the pages it opens here (`?app=1`; the phone's `sitePage`). Both stores
 * refuse an app whose links lead to another way to pay, and the header and footer lead to Pricing.
 */
export const APP_VIEW_PARAM = "app";

/** The `<html>` attribute that hides the header and footer (their styles read it). */
export const APP_VIEW_ATTRIBUTE = "data-app-view";

/** Sets the mark before first paint. It stays for the visit: moving about the site keeps `<html>`. */
export const APP_VIEW_INIT_SCRIPT = `
  (function() {
    try {
      if (new URLSearchParams(location.search).get('${APP_VIEW_PARAM}') === '1') {
        document.documentElement.setAttribute('${APP_VIEW_ATTRIBUTE}', '');
      }
    } catch(e) {}
  })();
`;
