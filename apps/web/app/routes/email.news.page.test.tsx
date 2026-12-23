import { fireEvent, render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { expect, test, vi } from "vite-plus/test";
import {
  NEWS_SIGN_UP_BUTTON,
  NEWS_SIGN_UP_FIELD,
  NEWS_SIGN_UP_SENT_HEADING,
} from "~/features/email/components/NewsSignUpForm/NewsSignUpForm";

vi.mock("react-router", async () => await vi.importActual("react-router"));
vi.mock("~/features/email/newsSignUp.server", () => ({ requestNewsLink: vi.fn() }));
vi.mock("~/features/email/publicNews.server", () => ({ isNewsListOpen: vi.fn() }));

import EmailNewsRoute, { shouldRevalidate } from "./email.news";

const Nothing = () => null;
const field = () => screen.getByRole("textbox", { name: NEWS_SIGN_UP_FIELD });

test("sends the form, focuses a mistyped address each time, and keeps the answer on screen", async () => {
  const outcomes = ["invalid", "invalid", "sent"];
  const loader = vi.fn().mockReturnValue({ privacyUrl: "https://flump.test/privacy" });
  const Stub = createRoutesStub([
    {
      path: "/email/news",
      Component: EmailNewsRoute,
      loader,
      action: () => ({ outcome: outcomes.shift() }),
      shouldRevalidate,
      HydrateFallback: Nothing,
    },
  ]);
  render(<Stub initialEntries={["/email/news"]} />);
  const button = await screen.findByRole("button", { name: NEWS_SIGN_UP_BUTTON });

  for (const _ of [1, 2]) {
    button.focus();
    fireEvent.click(button);
    await vi.waitFor(() => expect(document.activeElement).toBe(field()));
    await vi.waitFor(() => expect(button.getAttribute("aria-disabled")).toBeNull());
  }
  fireEvent.click(button);
  expect(await screen.findByRole("heading", { name: NEWS_SIGN_UP_SENT_HEADING })).toBeDefined();
  // The switch is not read again: a failed read would replace the answer with a 404.
  expect(loader).toHaveBeenCalledTimes(1);
});
