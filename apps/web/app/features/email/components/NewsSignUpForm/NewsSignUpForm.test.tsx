import { NEWS_EMAIL_CONSENT } from "@flump/api-contract";
import { render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { describe, expect, test, vi } from "vite-plus/test";
import {
  NEWS_SIGN_UP_BUTTON,
  NEWS_SIGN_UP_FAILED,
  NEWS_SIGN_UP_FIELD,
  NEWS_SIGN_UP_INVALID,
  NEWS_SIGN_UP_SENT,
  NewsSignUpForm,
} from "./NewsSignUpForm";
import type { NewsSignUpFormProps } from "./NewsSignUpForm";

// The form is a router Form; the global setup stubs parts of react-router.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const PRIVACY = "https://flump.test/privacy";
let shown: NewsSignUpFormProps = { privacyUrl: PRIVACY, result: null };

function Page() {
  return <NewsSignUpForm {...shown} />;
}

async function show(props: Partial<NewsSignUpFormProps>) {
  shown = { privacyUrl: PRIVACY, result: null, ...props };
  const Stub = createRoutesStub([{ path: "/", Component: Page }]);
  const view = render(<Stub initialEntries={["/"]} />);
  await screen.findByRole("heading", { level: 1 });
  return view;
}

const field = () => screen.getByRole<HTMLInputElement>("textbox", { name: NEWS_SIGN_UP_FIELD });

describe("<NewsSignUpForm />", () => {
  test("shows the signed wording and posts its version with the address", async () => {
    const { container } = await show({});
    expect(container.textContent).toContain(NEWS_EMAIL_CONSENT.label);
    expect(container.textContent).toContain(NEWS_EMAIL_CONSENT.siteHint);
    expect(screen.getByRole("link", { name: "privacy notice" }).getAttribute("href")).toBe(PRIVACY);
    const form = field().closest("form");
    expect(form?.getAttribute("method")).toBe("post");
    expect(Object.fromEntries(new FormData(form ?? undefined))).toEqual({
      email: "",
      consentVersion: NEWS_EMAIL_CONSENT.version,
    });
  });

  test("sent: says to check the email, with no form", async () => {
    await show({ result: { outcome: "sent" } });
    expect(screen.getByRole("status").textContent).toBe(NEWS_SIGN_UP_SENT.join(""));
    expect(document.activeElement).toBe(screen.getByRole("status"));
    expect(screen.queryByRole("button")).toBeNull();
  });

  test("a mistyped address: marks the field", async () => {
    await show({ result: { outcome: "invalid" } });
    expect(field().getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(NEWS_SIGN_UP_INVALID)).toBeDefined();
    expect(document.activeElement).toBe(field());
  });

  test("a failure: says so and keeps the form", async () => {
    await show({ result: { outcome: "failed" } });
    expect(screen.getByText(NEWS_SIGN_UP_FAILED)).toBeDefined();
    expect(field()).toBeDefined();
  });

  test("the button waits while the POST is on its way", async () => {
    await show({ submitting: true });
    const button = screen.getByRole("button", { name: NEWS_SIGN_UP_BUTTON });
    expect(button.getAttribute("aria-disabled")).toBe("true");
  });
});
