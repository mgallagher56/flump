import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { emailChangeClientAction } from "~/features/settings/emailChange";
import type { EmailChangeActionData } from "~/features/settings/emailChange";
import { EmailChangeDialog } from "./EmailChangeDialog";

// The global test setup stubs react-router; the fetcher here posts to a real route action.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const NEW = "new@example.com";

/** The dialog on a router whose Profile action gives `answers` in turn, and what it was sent. */
const show = (...answers: Array<EmailChangeActionData>) => {
  const sent: Array<Array<[string, FormDataEntryValue]>> = [];
  const onChanged = vi.fn<() => void>();
  const onCancel = vi.fn<() => void>();
  const router = createMemoryRouter(
    [
      {
        path: "/app/profile",
        element: <EmailChangeDialog open formKey="a" onCancel={onCancel} onChanged={onChanged} />,
        action: async ({ request }) => {
          sent.push([...(await request.formData())]);
          return answers.shift();
        },
      },
    ],
    { initialEntries: ["/app/profile"] },
  );
  render(<RouterProvider router={router} />);
  return { sent, onChanged, onCancel, user: userEvent.setup() };
};

const address = () => screen.getByRole<HTMLInputElement>("textbox", { name: /New email address/ });
const code = () => screen.findByRole("textbox", { name: /Code from the email/ });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("EmailChangeDialog", () => {
  it("asks for a full address before it sends anything", async () => {
    const { sent, user } = show();
    expect(screen.queryByText(/Enter a full email address/)).toBeNull();
    await user.type(address(), "new@");
    press("Send code");
    expect(screen.getByText(/Enter a full email address/)).toBeDefined();
    expect(sent).toEqual([]);
  });

  it("sends the code, then makes the change with it", async () => {
    const { sent, onChanged, user } = show(
      { step: "start", ok: true },
      { step: "confirm", ok: true },
    );
    await user.type(address(), ` ${NEW} `);
    press("Send code");
    const field = await code();
    expect(screen.getByText(`We sent a code to ${NEW}.`)).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(field));
    expect(field.getAttribute("aria-describedby")).toContain(
      screen.getByText(`We sent a code to ${NEW}.`).id,
    );
    expect(screen.queryByText("Enter the code from the email.")).toBeNull();
    expect(onChanged).not.toHaveBeenCalled();

    press("Change email");
    expect(screen.getByText("Enter the code from the email.")).toBeDefined();
    await user.type(field, "123456");
    press("Change email");
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(sent).toEqual([
      [
        ["intent", "start-email-change"],
        ["newEmail", NEW],
      ],
      [
        ["intent", "confirm-email-change"],
        ["code", "123456"],
      ],
    ]);
  });

  it("keeps the address and offers a fresh sign-in when the last one is too old", async () => {
    const { user } = show({ step: "start", ok: false, problem: "recentLogin" });
    await user.type(address(), NEW);
    press("Send code");
    expect(await screen.findByRole("button", { name: "Sign in again" })).toBeDefined();
    expect(address().value).toBe(NEW);
  });

  it("says a wrong code did not work, and lets another address be used", async () => {
    const { onChanged, user } = show(
      { step: "start", ok: true },
      { step: "confirm", ok: false, problem: "codeRefused" },
      { step: "start", ok: true },
    );
    await user.type(address(), NEW);
    press("Send code");
    await user.type(await code(), "000000");
    press("Change email");
    expect(await screen.findByText(/That code did not work/)).toBeDefined();
    expect(onChanged).not.toHaveBeenCalled();

    press("Use another address");
    await waitFor(() => expect(document.activeElement).toBe(address()));
    expect(address().value).toBe(NEW);
    expect(screen.queryByText(/That code did not work/)).toBeNull();

    // A second code brings the code step back, with an empty box.
    press("Send code");
    expect(await code()).toHaveProperty("value", "");
  });

  it("sends each step once however fast it is pressed, and stays open until it is answered", async () => {
    const { sent, onCancel, user } = show({ step: "start", ok: true });
    await user.type(address(), NEW);
    const button = screen.getByRole("button", { name: "Send code" });
    // Both presses before the first is drawn.
    act(() => {
      button.click();
      button.click();
    });
    fireEvent.keyDown(address(), { key: "Escape" });
    await code();
    expect(sent).toHaveLength(1);
    expect(onCancel).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("keeps the page and what was typed when there is no connection", async () => {
    let online = true;
    const router = createMemoryRouter(
      [
        {
          path: "/app/profile",
          element: <EmailChangeDialog open formKey="a" onCancel={vi.fn()} onChanged={vi.fn()} />,
          errorElement: <p>Error page</p>,
          loader: () => {
            if (!online) {
              throw new TypeError("Failed to fetch");
            }
            return null;
          },
          action: ({ request }) =>
            emailChangeClientAction({
              request,
              serverAction: () => Promise.reject(new TypeError("Failed to fetch")),
            }),
        },
      ],
      { initialEntries: ["/app/profile"] },
    );
    render(<RouterProvider router={router} />);
    await userEvent.setup().type(await screen.findByRole("textbox"), NEW);
    online = false;
    press("Send code");
    expect(await screen.findByText(/We could not send the code/)).toBeDefined();
    expect(address().value).toBe(NEW);
    expect(screen.queryByText("Error page")).toBeNull();
  });
});
