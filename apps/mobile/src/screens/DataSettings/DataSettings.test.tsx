import { LEGAL_PAGES } from "@flump/business-details";
import { DATA_PAGE, WEB_DELETE, WEB_EXPORT, WEB_RESET } from "@flump/copy/accountData";
import { fireEvent, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import { Text } from "../../components/Text/Text";
import { fakeApp, renderWithSession } from "../../testing/fakeAppSession";
import { stringProp } from "../../testing/hostTree";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { DataSettings } from "./DataSettings";

const ORIGIN = "https://site.test.invalid";

describe("DataSettings", () => {
  it("lists the legal pages as LEGAL_PAGES does, in order, opening each in the browser", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await renderWithSession(
      <DataSettings marketingOrigin={ORIGIN} onOpenDelete={() => {}} onOpenReset={() => {}} />,
      fakeApp(),
    );
    const links = screen.getAllByRole("link");
    expect(links.map((link) => stringProp(link, "accessibilityLabel") ?? "")).toEqual(
      LEGAL_PAGES.map((page) => page.title),
    );
    expect(LEGAL_PAGES.map((page) => page.path)).toEqual([
      "/privacy",
      "/terms",
      "/cookies",
      "/accessibility",
    ]);
    for (const page of LEGAL_PAGES) {
      await fireEvent.press(screen.getByRole("link", { name: page.title }));
    }
    expect(open.mock.calls.map((call) => call[0])).toEqual(
      LEGAL_PAGES.map((page) => `${ORIGIN}${page.path}?app=1`),
    );
    open.mockRestore();
  });

  it("online: every action works, in web's order, and no offline line shows", async () => {
    const onOpenDelete = jest.fn();
    const onOpenReset = jest.fn();
    await renderWithSession(
      <DataSettings
        marketingOrigin={ORIGIN}
        onOpenDelete={onOpenDelete}
        onOpenReset={onOpenReset}
      />,
      fakeApp(),
    );
    expect(screen.queryByText(DATA_PAGE.offline)).toBeNull();
    expect(screen.getAllByRole("header").map((h) => stringProp(h, "children"))).toEqual(
      expect.arrayContaining([WEB_RESET.heading, WEB_DELETE.heading]),
    );
    await fireEvent.press(screen.getByRole("button", { name: WEB_RESET.trigger }));
    expect(onOpenReset).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole("button", { name: WEB_DELETE.trigger }));
    expect(onOpenDelete).toHaveBeenCalledTimes(1);
  });

  it("offline: one line says why, the actions are disabled, the legal links still work", async () => {
    await renderWithSession(
      <DataSettings
        offline
        marketingOrigin={ORIGIN}
        onOpenDelete={() => {}}
        onOpenReset={() => {}}
      />,
      fakeApp({ status: "restoredOffline" }),
    );
    expect(screen.getByText(DATA_PAGE.offline)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: WEB_EXPORT.button })).toBeDisabled();
    expect(screen.getByRole("button", { name: WEB_DELETE.trigger })).toBeDisabled();
    expect(screen.getByRole("button", { name: WEB_RESET.trigger })).toBeDisabled();
    expect(screen.getByRole("link", { name: LEGAL_PAGES[0]?.title ?? "" })).toBeEnabled();
  });

  it("draws the visit count, AI answers and receipt reading slots before the legal pages, as web's privacy choices", async () => {
    await renderWithSession(
      <DataSettings
        marketingOrigin={ORIGIN}
        onOpenDelete={() => {}}
        onOpenReset={() => {}}
        visitCount={<Text testID="visit-count-slot">Count my visits</Text>}
        aiAnswers={<Text testID="ai-answers-slot">AI answers</Text>}
        receiptReading={<Text testID="receipt-reading-slot">Receipt reading</Text>}
      />,
      fakeApp(),
    );
    const order = screen
      .getAllByTestId(
        /^(visit-count-slot|ai-answers-slot|receipt-reading-slot|data-settings-legal)$/,
      )
      .map((node) => stringProp(node, "testID"));
    expect(order).toEqual([
      "visit-count-slot",
      "ai-answers-slot",
      "receipt-reading-slot",
      "data-settings-legal",
    ]);
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(
      <DataSettings marketingOrigin={ORIGIN} onOpenDelete={() => {}} onOpenReset={() => {}} />,
    );
  });
});
