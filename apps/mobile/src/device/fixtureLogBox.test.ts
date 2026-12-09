import { hideLogBoxInFixtureBuild } from "./fixtureLogBox";

const FIXTURE_URL = "http://10.0.2.2:8787";

describe("hideLogBoxInFixtureBuild", () => {
  it("hides LogBox in a development build pointed at the fixture server", () => {
    const logBox = { ignoreAllLogs: jest.fn() };
    expect(
      hideLogBoxInFixtureBuild(
        { EXPO_PUBLIC_WORKOS_API_URL: FIXTURE_URL },
        { devBuild: true },
        logBox,
      ),
    ).toBe(true);
    expect(logBox.ignoreAllLogs).toHaveBeenCalledWith(true);
  });

  it("keeps LogBox in a development build on the real settings", () => {
    const logBox = { ignoreAllLogs: jest.fn() };
    expect(hideLogBoxInFixtureBuild({}, { devBuild: true }, logBox)).toBe(false);
    expect(
      hideLogBoxInFixtureBuild({ EXPO_PUBLIC_WORKOS_API_URL: "  " }, { devBuild: true }, logBox),
    ).toBe(false);
    expect(logBox.ignoreAllLogs).not.toHaveBeenCalled();
  });

  it("does nothing in a release build, whatever is set", () => {
    const logBox = { ignoreAllLogs: jest.fn() };
    expect(
      hideLogBoxInFixtureBuild(
        { EXPO_PUBLIC_WORKOS_API_URL: FIXTURE_URL },
        { devBuild: false },
        logBox,
      ),
    ).toBe(false);
    expect(logBox.ignoreAllLogs).not.toHaveBeenCalled();
  });
});
