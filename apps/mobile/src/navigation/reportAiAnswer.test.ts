import { router } from "expo-router";
import { closeOpenSheets } from "../components/SheetModal/openSheets";
import { reportAiAnswer } from "./reportAiAnswer";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../components/SheetModal/openSheets", () => ({ closeOpenSheets: jest.fn() }));

const push = jest.mocked(router.push);
const close = jest.mocked(closeOpenSheets);

describe("reportAiAnswer", () => {
  beforeEach(() => jest.clearAllMocks());

  it("opens Send feedback about the answer, once the sheet over the page has gone", async () => {
    const gone = Promise.withResolvers<boolean>();
    close.mockReturnValue(gone.promise);
    const reported = reportAiAnswer();
    expect(close).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
    gone.resolve(true);
    await reported;
    expect(push.mock.calls).toEqual([[{ pathname: "/feedback", params: { from: "ask" } }]]);
  });

  it("opens nothing when a later link took its place", async () => {
    close.mockResolvedValue(false);
    await reportAiAnswer();
    expect(push).not.toHaveBeenCalled();
  });
});
