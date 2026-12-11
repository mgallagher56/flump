/**
 * The phone in the marketing site's mobile app pictures (owner, 11 Dec 2026: "a realistic modern
 * google pixel or ios phone"): a modern Android phone drawn front on, black glass in an aluminium
 * frame. Only `apps/marketing` gets these, through the marketing preset in packages/ui, so they
 * never reach the web app or the phone app (native tokens). Decoration only, never behind text:
 * the screen inside the phone is a capture of the app.
 *
 * The glass and camera are the same in both themes, as a real phone is; the frame is a step lighter
 * in dark so it parts from the Midnight card. body is the glass round the screen, rim the frame's
 * edge, rimLight its lit inner line, button the side keys, camera the punch-hole and lens its glint.
 */
export const marketingDeviceColors = {
  body: { value: { base: "#0c0d0f", _dark: "#0c0d0f" } },
  rim: { value: { base: "#3a3e45", _dark: "#4a4f57" } },
  rimLight: { value: { base: "rgba(255, 255, 255, 0.22)", _dark: "rgba(255, 255, 255, 0.16)" } },
  button: { value: { base: "#2f3238", _dark: "#41454c" } },
  camera: { value: { base: "#030304", _dark: "#030304" } },
  lens: { value: { base: "rgba(120, 140, 190, 0.35)", _dark: "rgba(120, 140, 190, 0.35)" } },
} as const;

/**
 * The phone's shadow: the long soft shadow of a phone held up. Dark follows the elevation rule (a
 * lit top hairline and a faint ring, black at 0.3 at most), which also parts the black phone from
 * the Midnight canvas.
 */
export const marketingPhoneShadow = {
  value: {
    base: "0 48px 80px -32px rgba(15, 42, 42, 0.42), 0 20px 36px -20px rgba(15, 42, 42, 0.32)",
    _dark:
      "inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 0 0 1px rgba(255, 255, 255, 0.08), 0 48px 80px -32px rgba(0, 0, 0, 0.3), 0 20px 36px -20px rgba(0, 0, 0, 0.3)",
  },
} as const;
