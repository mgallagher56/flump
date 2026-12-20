import { render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { describe, expect, test, vi } from "vite-plus/test";
import {
  UNSUBSCRIBE_ASK,
  UNSUBSCRIBE_BUTTON,
  UNSUBSCRIBE_DONE,
  UNSUBSCRIBE_FAILED,
  UNSUBSCRIBE_HEADING,
  UNSUBSCRIBE_NO_TOKEN,
  UnsubscribeNotice,
} from "./UnsubscribeNotice";
import type { UnsubscribeNoticeProps } from "./UnsubscribeNotice";

// The form is a router Form; the global setup stubs parts of react-router.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const TOKEN = ["tok", "sample"].join("_");

let shown: UnsubscribeNoticeProps = { token: null, outcome: null };

function Notice() {
  return <UnsubscribeNotice {...shown} />;
}

async function show(props: UnsubscribeNoticeProps) {
  shown = props;
  const Stub = createRoutesStub([{ path: "/", Component: Notice }]);
  render(<Stub initialEntries={["/"]} />);
  return screen.findByRole("heading", { level: 1, name: UNSUBSCRIBE_HEADING });
}

describe("<UnsubscribeNotice />", () => {
  test("before a POST: the heading, one line and the button, posting the token", async () => {
    await show({ token: TOKEN, outcome: null });
    expect(screen.getByText(UNSUBSCRIBE_ASK)).toBeDefined();
    const button = screen.getByRole("button", { name: UNSUBSCRIBE_BUTTON });
    const form = button.closest("form");
    expect(form?.getAttribute("method")).toBe("post");
    const field = form?.querySelector('input[name="token"]');
    expect(field).toBeInstanceOf(HTMLInputElement);
    expect(field instanceof HTMLInputElement ? field.value : null).toBe(TOKEN);
  });

  test("after it worked: says reminders are off, with no button", async () => {
    await show({ token: TOKEN, outcome: "done" });
    expect(screen.getByRole("status").textContent).toBe(UNSUBSCRIBE_DONE);
    expect(screen.queryByRole("button")).toBeNull();
  });

  test("after a failure: says so and offers the button again", async () => {
    await show({ token: TOKEN, outcome: "failed" });
    expect(screen.getByText(UNSUBSCRIBE_FAILED)).toBeDefined();
    expect(screen.getByRole("button", { name: UNSUBSCRIBE_BUTTON })).toBeDefined();
  });

  test("with no token: points to Settings, with no button", async () => {
    await show({ token: null, outcome: null });
    expect(screen.getByText(UNSUBSCRIBE_NO_TOKEN)).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });

  test("disables the button while the POST is on its way", async () => {
    await show({ token: TOKEN, outcome: null, submitting: true });
    expect(screen.getByRole("button", { name: UNSUBSCRIBE_BUTTON }).hasAttribute("disabled")).toBe(
      true,
    );
  });

  test("shows no figures and no account data", async () => {
    await show({ token: TOKEN, outcome: null });
    expect(document.body.textContent).not.toMatch(/£|\d/);
  });
});
