/**
 * Brand words (owner ruling, 14 November 2026; docs/copy/COPY-GUIDE.md section 2.1). Fixed wording:
 * never reworded without the owner. The website, the web app and the phone app all read these, so
 * a change here changes every one of them.
 */

import { PRODUCT } from "@flump/product";

/** The product's name. */
export const APP_NAME = PRODUCT.name;

/** The tagline: exact wording, sentence case. It never replaces the home h1. */
export const TAGLINE = "Finance without the fog";

/**
 * The name and tagline together, for the home title, share titles and the share image's alt text:
 * a colon after the name, no dash, the tagline's first letter lowered.
 */
export const SITE_TAGLINE = `${APP_NAME}: ${TAGLINE.charAt(0).toLowerCase()}${TAGLINE.slice(1)}`;
