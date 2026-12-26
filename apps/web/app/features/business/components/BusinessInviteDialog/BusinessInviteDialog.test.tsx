import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { createRoutesStub } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import type { BusinessInvitationAnswer } from "../../business";
import { PEOPLE, SAM } from "../../business.fixtures";
import { BusinessInviteDialog } from "./BusinessInviteDialog";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const UNTIL = "2026-12-29T09:00:00.000Z";
const LINK = "https://app.example/business/join/abc";

const Page = () => {
  const [invitedUntil, setInvitedUntil] = useState<string | null>(null);
  return (
    <>
      <button type="button" onClick={() => setInvitedUntil(UNTIL)}>
        reload
      </button>
      <BusinessInviteDialog open person={{ ...PEOPLE[1], invitedUntil }} onClose={vi.fn()} />
    </>
  );
};

const show = (answer: (intent: string | undefined) => BusinessInvitationAnswer) => {
  const sent = vi.fn<(form: object) => void>();
  const Stub = createRoutesStub([
    {
      path: "/",
      Component: Page,
      action: async ({ request }) => {
        const form = Object.fromEntries(await request.formData());
        sent(form);
        return answer(form.intent?.toString());
      },
    },
  ]);
  render(<Stub initialEntries={["/"]} />);
  return { sent, user: userEvent.setup() };
};
const press = (name: string) => screen.findByRole("button", { name, hidden: true });

it("makes the person's link and shows it once, while it is still the open one", async () => {
  const { sent, user } = show((intent) =>
    intent === "create-invitation"
      ? { success: true, link: LINK, expiresAt: UNTIL }
      : { success: false, error: "Could not cancel" },
  );
  expect(await screen.findByRole("dialog", { name: "Invite Sam" })).toBeDefined();
  await user.click(await press("Make a link"));
  expect(sent).toHaveBeenLastCalledWith({ intent: "create-invitation", id: SAM });
  await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
  await waitFor(async () => expect((await press("Make a link")).ariaBusy).not.toBe("true"));
  expect(screen.queryByDisplayValue(LINK)).toBeNull();
  (await press("reload")).click();
  expect(await screen.findByDisplayValue(LINK)).toBeDefined();
  await user.click(await press("Cancel link"));
  expect(await screen.findByText("Could not cancel")).toBeDefined();
  expect(screen.getByDisplayValue(LINK)).toBeDefined();
});

it("asks for a new sign-in when the last one was too long ago", async () => {
  const { user } = show(() => ({ success: false, error: "Sign in first", signInAgain: true }));
  await user.click(await press("Make a link"));
  expect(await screen.findByText("Sign in first")).toBeDefined();
  expect(await press("Sign in again")).toBeDefined();
});
