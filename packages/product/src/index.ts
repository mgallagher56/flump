/**
 * The product's settings: the names and addresses that make it this product. Shared code reads them
 * from here and never types them, so another product replaces these files (docs/agents/layers.md).
 *
 * Plain values only, with no import from the rest of the repo. Each group is a module rather than
 * an object, so a page's script carries only the names it reads.
 */
export * as COOKIES from "./cookies.js";
export * as HEADERS from "./headers.js";
export * as PHONE from "./phone.js";
export * as PHONE_KEYS from "./phoneKeys.js";
export * as PRODUCT from "./product.js";
export * as STORAGE_KEYS from "./storageKeys.js";
