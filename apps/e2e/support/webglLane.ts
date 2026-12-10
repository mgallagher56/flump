/**
 * The WebGL lane of the marketing pages spec (10 Dec 2026). Headless Chromium has no GPU and draws
 * WebGL in software (SwiftShader). A live three.js scene froze its page for seconds while it was
 * built, then cost about a second per step until the power policy dropped it for slow frames, and
 * kept the 4 vCPU runner busy so the test running beside it was starved too. So
 * marketing-pages.spec.ts opens its browsers with WebGL switched off, and the few tests that need
 * WebGL carry WEBGL_TAG and run in WEBGL_PROJECT: one worker, after the rest, with nothing beside
 * them.
 *
 * This file imports nothing, so the config and the spec can both read it.
 */
export const WEBGL_TAG = "@webgl";
export const WEBGL_PROJECT = "marketing-webgl";
