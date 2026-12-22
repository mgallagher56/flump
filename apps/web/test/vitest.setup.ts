import React from "react";
import type { ReactNode } from "react";

if (!global.window) {
  global.window = {} as any;
}

beforeAll(() => {
  if (
    typeof window !== "undefined" &&
    window.HTMLFormElement &&
    !window.HTMLFormElement.prototype.requestSubmit
  ) {
    window.HTMLFormElement.prototype.requestSubmit = function (submitter?: HTMLElement) {
      if (submitter) {
        submitter.click();
      } else {
        const event = new window.Event("submit", { bubbles: true, cancelable: true });
        this.dispatchEvent(event);
      }
    };
  }
});

// A browser marks a cancelled animation's `finished` promise as handled (Web Animations, "cancel an
// animation"), so ending a fade early reports nothing. happy-dom rejects it as unhandled, which
// fails the whole run whenever a test changes a figure twice within one fade.
if (typeof Animation !== "undefined") {
  window.Animation = class extends Animation {
    override cancel() {
      this.finished.catch(() => undefined);
      super.cancel();
    }
  };
}

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  const mockSubmit = vi.fn();
  return {
    ...actual,
    Link: (props: { children?: ReactNode }): ReactNode => props.children,
    NavLink: (props: {
      to: string;
      children?: ReactNode;
      className?:
        | string
        | ((state: { isActive: boolean; isPending: boolean }) => string | undefined);
    }): ReactNode => {
      const className =
        typeof props.className === "function"
          ? props.className({ isActive: false, isPending: false })
          : props.className;
      return React.createElement("a", { className, href: props.to }, props.children);
    },
    Form: ({ children }: { children?: ReactNode }) => children,
    useSubmit: () => mockSubmit,
    useFetcher: () => ({
      submit: mockSubmit,
      state: "idle",
      data: null,
      Form: ({ children }: { children?: ReactNode }) => children,
    }),
    useLoaderData: () => ({}),
    useRevalidator: () => ({ revalidate: vi.fn() }),
    // The profile comes from the root loader's data (audit slice 8). A component rendered on its
    // own, outside a data router, reads no root data (signed out) instead of throwing; tests that
    // need a saved profile render inside `withRootLoader` (app/test/rootLoaderRouter.tsx).
    useRouteLoaderData: (routeId: string) => {
      try {
        return (actual.useRouteLoaderData as (id: string) => unknown)(routeId);
      } catch {
        return;
      }
    },
  };
});

vi.mock("react-i18next", () => ({
  Trans: ({ children }: { children?: ReactNode }) => children,
  useTranslation: () => {
    return {
      t: (str: string) => str,
      i18n: {
        changeLanguage: () =>
          new Promise(() => {
            // Never settles: changing language is a no-op in tests.
          }),
      },
    };
  },
}));

// Testing Library is only loaded where there is a DOM: files marked `@vitest-environment node`
// render nothing, so they skip importing it (E41 P3).
if (typeof document !== "undefined") {
  const { configure } = await import("@testing-library/react");
  configure({ testIdAttribute: "id" });
}

afterEach(() => {
  vi.clearAllMocks();
});
