import { EXPORT, WEB_DELETE, WEB_EXPORT } from "@flump/copy/accountData";
import { light } from "@flump/tokens/native";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { CountryContext } from "../../country/ukRules";
import type { ExportOutcome } from "../../data/exportData";
import { fakeApp, renderWithSession } from "../../testing/fakeAppSession";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { AccountDataActions } from "./AccountDataActions";

async function show(app = fakeApp(), offline = false) {
  const onOpenDelete = jest.fn();
  await renderWithSession(
    <AccountDataActions offline={offline} onOpenDelete={onOpenDelete} />,
    app,
  );
  return { app, onOpenDelete };
}

describe("AccountDataActions", () => {
  it("names tax records in the reset text in the UK and not outside it", async () => {
    const section = (
      <AccountDataActions offline={false} onOpenDelete={jest.fn()} onOpenReset={jest.fn()} />
    );
    await renderWithSession(section, fakeApp());
    expect(screen.getByText(/budget entries and tax records\./)).toBeOnTheScreen();
    await screen.unmount();
    await renderWithSession(
      <CountryContext.Provider value="IE">{section}</CountryContext.Provider>,
      fakeApp(),
    );
    expect(screen.getByText(/budget entries and other records\./)).toBeOnTheScreen();
    expect(screen.queryByText(/tax/i)).toBeNull();
  });

  it("downloads through the data door, once per press, and says the copy is gone", async () => {
    const { app } = await show();
    await fireEvent.press(screen.getByRole("button", { name: WEB_EXPORT.button }));
    expect(app.accountData.exportData).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toHaveTextContent(EXPORT.shared);
  });

  it("asks for the file whose button was pressed, and shows that button as busy", async () => {
    const download = Promise.withResolvers<ExportOutcome>();
    const app = fakeApp();
    app.accountData.exportData.mockReturnValueOnce(download.promise);
    await show(app);
    await fireEvent.press(screen.getByRole("button", { name: WEB_EXPORT.spreadsheetButton }));
    expect(app.accountData.exportData.mock.calls).toEqual([["csv"]]);
    // The spreadsheet's button carries the busy label; the other keeps its own and waits.
    expect(screen.getByRole("button", { name: WEB_EXPORT.pending })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: WEB_EXPORT.spreadsheetButton })).toBeNull();
    expect(screen.getByRole("button", { name: WEB_EXPORT.button })).toBeDisabled();
    await act(async () => download.resolve("shared"));
    expect(screen.getByRole("alert")).toHaveTextContent(EXPORT.shared);
    await fireEvent.press(screen.getByRole("button", { name: WEB_EXPORT.button }));
    expect(app.accountData.exportData.mock.calls).toEqual([["csv"], ["json"]]);
  });

  it.each<[ExportOutcome, string]>([
    ["rateLimited", WEB_EXPORT.rateLimited],
    ["failed", WEB_EXPORT.failed],
  ])("%s says so", async (outcome, text) => {
    const app = fakeApp();
    app.accountData.exportData.mockResolvedValueOnce(outcome);
    await show(app);
    await fireEvent.press(screen.getByRole("button", { name: WEB_EXPORT.button }));
    expect(screen.getByRole("alert")).toHaveTextContent(text);
  });

  it("an erased account moves to the last step of the deletion", async () => {
    const app = fakeApp();
    app.accountData.exportData.mockResolvedValueOnce("accountDeleted");
    await show(app);
    await fireEvent.press(screen.getByRole("button", { name: WEB_EXPORT.button }));
    expect(app.session.deletionPending).toHaveBeenCalledTimes(1);
  });

  it("a session ended mid-download shows nothing here: its own screen takes over", async () => {
    const app = fakeApp();
    app.accountData.exportData.mockResolvedValueOnce("ended");
    await show(app);
    await fireEvent.press(screen.getByRole("button", { name: WEB_EXPORT.button }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("Delete account opens the delete page, in web's quiet danger style", async () => {
    const { onOpenDelete } = await show();
    expect(screen.getByText(WEB_DELETE.description)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: WEB_DELETE.trigger }));
    expect(onOpenDelete).toHaveBeenCalledTimes(1);
  });

  it("offline: both actions are disabled and send nothing", async () => {
    const { app, onOpenDelete } = await show(fakeApp({ status: "restoredOffline" }), true);
    const download = screen.getByRole("button", { name: WEB_EXPORT.button });
    const remove = screen.getByRole("button", { name: WEB_DELETE.trigger });
    expect(download).toBeDisabled();
    expect(remove).toBeDisabled();
    await fireEvent.press(download);
    await fireEvent.press(remove);
    expect(app.accountData.exportData).not.toHaveBeenCalled();
    expect(onOpenDelete).not.toHaveBeenCalled();
  });

  it("with no data door (a misconfigured build) the actions are disabled", async () => {
    await show(fakeApp(undefined, { accountData: false }));
    expect(screen.getByRole("button", { name: WEB_EXPORT.button })).toBeDisabled();
  });

  it("on the Data page the delete action stands apart below a strong divider (A9)", async () => {
    await show();
    expect(viewStyle(screen.getByTestId("account-data-delete").props.style)).toMatchObject({
      borderTopColor: light.colors["border.strong"],
      paddingTop: 16,
    });
    // A section apart: page.section, 36 points.
    expect(viewStyle(screen.getByTestId("account-data-actions").props.style).gap).toBe(36);
  });

  it("quiet rows under another card: small headings and buttons, no divider, same actions (A6)", async () => {
    const onOpenDelete = jest.fn();
    await renderWithSession(
      <AccountDataActions layout="quiet" onOpenDelete={onOpenDelete} />,
      fakeApp(),
    );
    const delete_ = viewStyle(screen.getByTestId("account-data-delete").props.style);
    expect(delete_.borderTopWidth).toBeUndefined();
    expect(
      textStyle(screen.getByRole("header", { name: WEB_DELETE.heading }).props.style).fontSize,
    ).toBe(14);
    await fireEvent.press(screen.getByRole("button", { name: WEB_DELETE.trigger }));
    expect(onOpenDelete).toHaveBeenCalledTimes(1);
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<AccountDataActions onOpenDelete={() => {}} />);
  });
});
