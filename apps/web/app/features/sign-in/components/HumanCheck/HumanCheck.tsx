/**
 * Cloudflare Turnstile, which decides whether a person or a bot is asking for a code. Most people
 * never see it: it draws a box only when Cloudflare wants something from the person. Its answer goes
 * in a hidden field of the form around it; Flump's backend asks Cloudflare whether that answer is
 * good, so nothing here is trusted.
 */
import { useEffect, useEffectEvent, useRef } from "react";

interface TurnstileOptions {
  sitekey: string;
  action: string;
  appearance: "interaction-only";
  size: "flexible" | "compact";
  theme: "light" | "dark";
  "response-field": false;
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => void;
  "unsupported-callback": () => void;
  "before-interactive-callback": () => void;
}

interface Turnstile {
  render(element: HTMLElement, options: TurnstileOptions): string;
  remove(id: string): void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** The form field the answer goes in. */
export const HUMAN_CHECK_FIELD = "humanCheck";

/** Cloudflare's full-width box is never narrower than this; the compact one fits a small phone. */
const FLEXIBLE_MIN_WIDTH = 300;

/** Long enough for a slow phone. After it the person is told, rather than left waiting. */
export const ANSWER_WITHIN_MS = 15_000;

let loading: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.turnstile) {
    return Promise.resolve();
  }
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.addEventListener("load", () => resolve());
    script.addEventListener("error", () => {
      loading = null;
      script.remove();
      reject(new Error("The human check did not load"));
    });
    document.head.append(script);
  });
  return loading;
}

/**
 * `asking` while there is no answer yet, `answered` with one, and `failed` when there will be none:
 * the form may then be sent without, and the server says what to do.
 */
export type HumanCheckState = "asking" | "answered" | "failed";

export interface HumanCheckProps {
  /** Empty shows nothing: the server then refuses to send a code. */
  siteKey: string;
  /** An answer works once, so a new value here (the last reply, say) asks for a new one. */
  attempt?: unknown;
  onChange?: (state: HumanCheckState, token: string) => void;
  /** Cloudflare is about to draw a box the person has to use. */
  onInteractive?: () => void;
}

export function HumanCheck({ siteKey, attempt, onChange, onInteractive }: HumanCheckProps) {
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const settled = useEffectEvent((state: HumanCheckState, token: string) => {
    if (field.current) {
      field.current.value = token;
    }
    onChange?.(state, token);
  });
  const needsPerson = useEffectEvent(() => onInteractive?.());
  useEffect(() => {
    let id: string | undefined;
    let gone = false;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const settle = (state: HumanCheckState, token = "") => {
      if (gone) {
        return;
      }
      clearTimeout(deadline);
      if (state === "asking") {
        deadline = setTimeout(() => settle("failed"), ANSWER_WITHIN_MS);
      }
      settled(state, token);
    };
    settle(siteKey ? "asking" : "failed");
    const ready = siteKey ? loadScript() : new Promise<void>(() => {});
    ready.then(
      () => {
        if (!gone && box.current) {
          id = window.turnstile?.render(box.current, {
            sitekey: siteKey,
            action: "sign-in",
            appearance: "interaction-only",
            size: box.current.clientWidth < FLEXIBLE_MIN_WIDTH ? "compact" : "flexible",
            theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
            "response-field": false,
            callback: (token) => settle("answered", token),
            "expired-callback": () => settle("asking"),
            "error-callback": () => settle("failed"),
            "unsupported-callback": () => settle("failed"),
            "before-interactive-callback": () => {
              // However long the person takes over it.
              clearTimeout(deadline);
              if (!gone) {
                needsPerson();
              }
            },
          });
        }
      },
      () => settle("failed"),
    );
    return () => {
      gone = true;
      clearTimeout(deadline);
      if (id) {
        window.turnstile?.remove(id);
      }
    };
  }, [siteKey, attempt]);
  return (
    <>
      <div ref={box} />
      <input name={HUMAN_CHECK_FIELD} ref={field} type="hidden" />
    </>
  );
}
