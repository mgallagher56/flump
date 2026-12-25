import type { LegalDocumentKey, LegalDocumentResponse } from "@flump/api-contract";
import { legalPage } from "@flump/business-details/legal-pages";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Dimensions, Linking, ScrollView } from "react-native";
import { ApiProvider } from "../../data/ApiProvider";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { LegalReaderSheet } from "./LegalReaderSheet";

const ORIGIN = "https://m.test.invalid";
const route = (key: LegalDocumentKey) => `GET /user-profile/legal-documents/${key}`;

const TERMS: LegalDocumentResponse = {
  title: "Terms of use",
  version: "0.8",
  updated: "23 December 2026",
  reviewNote: "Nobody has reviewed this page.",
  intro: "What you agree to.",
  sections: [
    {
      id: "using",
      title: "Using Flump",
      blocks: [
        {
          kind: "paragraph",
          lines: [
            [
              { text: "See " },
              { text: "your rights", link: "/privacy#rights" },
              { text: ", " },
              { text: "the end", link: "/terms#end" },
              { text: ", " },
              { text: "our prices", link: "/pricing" },
              { text: " or " },
              { text: "write to us", link: "mailto:help@test.invalid" },
              { text: "." },
            ],
          ],
        },
        { kind: "list", lines: [[{ text: "Be " }, { text: "fair", strong: true }]] },
      ],
    },
    {
      id: "end",
      title: "The end",
      blocks: [{ kind: "history", lines: [[{ text: "0.8: first" }]] }],
    },
  ],
};
const PRIVACY: LegalDocumentResponse = {
  ...TERMS,
  title: "Privacy notice",
  version: "0.16",
  intro: "What we hold.",
  sections: [{ id: "rights", title: "Your rights", blocks: [] }],
};

async function open(routes: Record<string, FakeRoute> = {}) {
  const api = fakeApi({
    [route("terms")]: () => TERMS,
    [route("privacy")]: () => PRIVACY,
    ...routes,
  });
  const onClose = jest.fn();
  const view = withApi(
    <LegalReaderSheet document="terms" marketingOrigin={ORIGIN} onClose={onClose} />,
    api.client,
  );
  await render(view.ui);
  return { api, onClose };
}

/** Lays a section out at `y`, as the phone does. */
const layOut = (id: string, y: number) =>
  fireEvent(screen.getByTestId(`legal-section-${id}`), "layout", {
    nativeEvent: { layout: { y } },
  });

describe("LegalReaderSheet", () => {
  let openURL: jest.SpyInstance;
  let scrollTo: jest.SpyInstance;
  beforeEach(() => {
    openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it("shows the words under the title, with the version they carry", async () => {
    await open();
    expect(screen.getByRole("header", { name: legalPage("terms").title })).toBeOnTheScreen();
    expect(await screen.findByText("What you agree to.")).toBeOnTheScreen();
    expect(screen.getByTestId("legal-reader-version")).toHaveTextContent(
      "Version 0.8, 23 December 2026",
    );
    expect(screen.getByText("Nobody has reviewed this page.")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Using Flump" })).toBeOnTheScreen();
    expect(screen.getByText("Be fair")).toBeOnTheScreen();
    expect(screen.getByText("0.8: first")).toBeOnTheScreen();
  });

  it("Done fills its foot on an iPad", async () => {
    const window = { width: 1080, height: 810, scale: 2, fontScale: 1 };
    jest.spyOn(Dimensions, "get").mockReturnValue(window);
    await open();
    expect(viewStyle(screen.getByTestId("legal-reader-done").props.style).maxWidth).toBeUndefined();
  });

  it("a screen reader starts on the title once the sheet is up, and again after Try again", async () => {
    const focused = jest
      .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
      .mockImplementation(() => {});
    focused.mockClear();
    await open({ [route("terms")]: () => fail("unavailable") });
    await screen.findByTestId("legal-reader-failed");
    expect(focused).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId("legal-reader"), "show");
    expect(focused).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(focused).toHaveBeenCalledTimes(2);
    for (const [view] of focused.mock.calls) {
      expect(view).toMatchObject({ props: { children: legalPage("terms").title } });
    }
  });

  it("never opens a link of another kind", async () => {
    await open({
      [route("terms")]: () => ({
        ...TERMS,
        sections: [
          {
            id: "odd",
            title: "Odd",
            blocks: [{ kind: "paragraph", lines: [[{ text: "odd", link: "flump://settings" }]] }],
          },
        ],
      }),
    });
    await fireEvent.press(await screen.findByRole("link", { name: "odd" }));
    expect(openURL).not.toHaveBeenCalled();
  });

  it.each(["legal-reader-done", "legal-reader-close"])("%s closes it", async (id) => {
    const { onClose } = await open();
    await screen.findByText("What you agree to.");
    await fireEvent.press(screen.getByTestId(id));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("a link to a section of the other document shows it there, in the app", async () => {
    await open();
    await fireEvent.press(await screen.findByRole("link", { name: "your rights" }));
    expect(await screen.findByText("What we hold.")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: legalPage("privacy").title })).toBeOnTheScreen();
    scrollTo.mockClear();
    await layOut("rights", 480);
    expect(scrollTo).toHaveBeenCalledWith({ y: 480, animated: false });
    expect(openURL).not.toHaveBeenCalled();
  });

  it("a link to a section of this document scrolls to it", async () => {
    const { api } = await open();
    const link = await screen.findByRole("link", { name: "the end" });
    await layOut("end", 900);
    await fireEvent.press(link);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 900, animated: false });
    expect(api.calls).toHaveLength(1);
  });

  it("any other link opens outside: a page of the site, or an email", async () => {
    await open();
    await fireEvent.press(await screen.findByRole("link", { name: "our prices" }));
    await fireEvent.press(screen.getByRole("link", { name: "write to us" }));
    expect(openURL.mock.calls).toEqual([[`${ORIGIN}/pricing?app=1`], ["mailto:help@test.invalid"]]);
  });

  it("words that cannot be read, or servers older than this app: says so, tries again, or the website", async () => {
    let reads = 0;
    await open({ [route("terms")]: () => (reads++ === 0 ? fail("client", 404) : TERMS) });
    expect(await screen.findByTestId("legal-reader-failed")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("link", { name: "Read it on the website" }));
    expect(openURL).toHaveBeenCalledWith(`${ORIGIN}/terms?app=1`);
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("What you agree to.")).toBeOnTheScreen();
    expect(screen.queryByTestId("legal-reader-failed")).toBeNull();
  });

  it("reads what a later backend adds: a new field is ignored, a new kind is a paragraph", async () => {
    await open({
      [route("terms")]: () => ({
        ...TERMS,
        added: true,
        sections: [
          {
            id: "new",
            title: "New",
            added: true,
            blocks: [{ kind: "table", lines: [[{ text: "Still read", added: true }]] }],
          },
        ],
      }),
    });
    expect(await screen.findByText("Still read")).toBeOnTheScreen();
  });

  it("holds at 200% text", async () => {
    const { client } = fakeApi({ [route("terms")]: () => TERMS });
    await expectHoldsAtDoubleText(
      <ApiProvider client={client} queryClient={testQueryClient()}>
        <LegalReaderSheet document="terms" marketingOrigin={ORIGIN} onClose={() => {}} />
      </ApiProvider>,
      { ready: async () => void (await screen.findByText("What you agree to.")) },
    );
  });
});
