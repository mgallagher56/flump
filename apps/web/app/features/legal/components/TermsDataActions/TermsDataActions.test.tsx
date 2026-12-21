import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { TERMS_ACCEPTANCE_PATH } from "~/features/legal/terms";
import { DELETE_ACCOUNT_CONFIRMATION, DELETE_ACCOUNT_INTENT } from "~/features/settings/account";
import { TermsDataActions } from "./TermsDataActions";

// The global test setup stubs parts of react-router; the delete request needs a real fetcher.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const download = vi.fn(async () => undefined);

let offerDownload = true;
function Sections() {
  return <TermsDataActions download={download} offerDownload={offerDownload} />;
}

function setup(offer = true) {
  offerDownload = offer;
  download.mockClear();
  const received: Array<Record<string, FormDataEntryValue>> = [];
  const signOuts: Array<Record<string, FormDataEntryValue>> = [];
  const Stub = createRoutesStub([
    { path: "/", Component: Sections },
    {
      path: "/app/settings",
      action: async ({ request }) => {
        received.push(Object.fromEntries(await request.formData()));
        return { outcome: "recent_login_required" };
      },
    },
    {
      path: "/logout",
      action: async ({ request }) => {
        signOuts.push(Object.fromEntries(await request.formData()));
        return null;
      },
    },
  ]);
  render(<Stub initialEntries={["/"]} />);
  return { received, signOuts };
}

describe("<TermsDataActions />", () => {
  it("with nothing to download, offers only deletion, without mentioning a download", async () => {
    setup(false);
    expect(await screen.findByText("This deletes your Flump account.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Download your data" })).toBeNull();
  });

  it("downloads the person's data with the settings export", async () => {
    setup();
    fireEvent.click(await screen.findByRole("button", { name: "Download your data" }));
    await waitFor(() => expect(download).toHaveBeenCalledTimes(1));
  });

  it("deletes through the settings action, and a fresh sign-in comes back to the acceptance page", async () => {
    const { received, signOuts } = setup();
    fireEvent.click(await screen.findByTestId("delete-account-trigger"));
    fireEvent.change(screen.getByLabelText(/to confirm/i), {
      target: { value: DELETE_ACCOUNT_CONFIRMATION },
    });
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    await waitFor(() =>
      expect(received).toEqual([
        { intent: DELETE_ACCOUNT_INTENT, confirmation: DELETE_ACCOUNT_CONFIRMATION },
      ]),
    );
    fireEvent.click(await screen.findByRole("button", { name: /sign in again/i }));
    await waitFor(() => expect(signOuts).toEqual([{ next: TERMS_ACCEPTANCE_PATH }]));
  });
});
