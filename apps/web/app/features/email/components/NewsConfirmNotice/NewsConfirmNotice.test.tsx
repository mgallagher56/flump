import { render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { describe, expect, test, vi } from "vite-plus/test";
import {
  NEWS_CONFIRM_ASK,
  NEWS_CONFIRM_BUTTON,
  NEWS_CONFIRM_DONE,
  NEWS_CONFIRM_FAILED,
  NEWS_CONFIRM_HEADING,
  NEWS_CONFIRM_INVALID,
  NewsConfirmNotice,
} from "./NewsConfirmNotice";
import type { NewsConfirmNoticeProps } from "./NewsConfirmNotice";

// The form is a router Form; the global setup stubs parts of react-router.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const TOKEN = ["tok", "sample"].join("_");
let shown: NewsConfirmNoticeProps = { token: null, outcome: null };

function Notice() {
  return <NewsConfirmNotice {...shown} />;
}

async function show(props: NewsConfirmNoticeProps) {
  shown = props;
  const Stub = createRoutesStub([{ path: "/", Component: Notice }]);
  render(<Stub initialEntries={["/"]} />);
  await screen.findByRole("heading", { level: 1, name: NEWS_CONFIRM_HEADING });
  return screen.queryByRole<HTMLButtonElement>("button", { name: NEWS_CONFIRM_BUTTON });
}

describe("<NewsConfirmNotice />", () => {
  test("asks first, and the button posts the token", async () => {
    const button = await show({ token: TOKEN, outcome: null });
    expect(screen.getByText(NEWS_CONFIRM_ASK)).toBeDefined();
    const form = button?.closest("form");
    expect(form?.getAttribute("method")).toBe("post");
    expect(new FormData(form ?? undefined).get("token")).toBe(TOKEN);
  });

  test("done: says so, with no button", async () => {
    expect(await show({ token: TOKEN, outcome: "done" })).toBeNull();
    expect(screen.getByRole("status").textContent).toBe(NEWS_CONFIRM_DONE);
    expect(document.activeElement).toBe(screen.getByRole("status"));
  });

  test.each([
    { token: TOKEN, outcome: "invalid" },
    { token: null, outcome: null },
  ] as const)("a link that does not work: says so, with no button (%o)", async (props) => {
    expect(await show(props)).toBeNull();
    expect(screen.getByText(NEWS_CONFIRM_INVALID)).toBeDefined();
  });

  test("a failure: says so and offers the button again", async () => {
    expect(await show({ token: TOKEN, outcome: "failed" })).not.toBeNull();
    expect(screen.getByText(NEWS_CONFIRM_FAILED)).toBeDefined();
  });

  test("the button waits while the POST is on its way", async () => {
    const button = await show({ token: TOKEN, outcome: null, submitting: true });
    expect(button?.getAttribute("aria-disabled")).toBe("true");
  });
});
