/**
 * The phone's own connection signal (expo-network), read as online, offline or not known yet. Only
 * a clear "no" counts as offline: an unknown reachability (null or absent, as while Android is
 * still checking a new network) never drops anyone to the offline state.
 */
import { createConnectivity, onlineFrom } from "./connectivity";

describe("onlineFrom", () => {
  it.each([
    [{ isConnected: false, isInternetReachable: false }, false],
    [{ isConnected: false }, false],
    [{ isConnected: true, isInternetReachable: false }, false],
    [{ isConnected: true, isInternetReachable: true }, true],
    [{ isConnected: true }, true],
    [{ isConnected: true, isInternetReachable: undefined }, true],
    [{}, null],
    [{ isInternetReachable: true }, null],
  ])("reads %j as %p", (state, expected) => {
    expect(onlineFrom(state)).toBe(expected);
  });
});

function fakeNetwork(first: { isConnected?: boolean; isInternetReachable?: boolean }) {
  let push: (state: { isConnected?: boolean; isInternetReachable?: boolean }) => void = () => {};
  const remove = jest.fn();
  return {
    remove,
    report: (s: { isConnected?: boolean; isInternetReachable?: boolean }) => push(s),
    network: {
      getNetworkStateAsync: jest.fn(async () => first),
      addNetworkStateListener: jest.fn((listener: typeof push) => {
        push = listener;
        return { remove };
      }),
    },
  };
}

/**
 * An app that can leave the screen. Android takes the network away from an app a few seconds after
 * it does, as when the browser opens for "Sign in again". The phone itself is still online.
 */
async function away(first: Parameters<typeof fakeNetwork>[0]) {
  const fake = fakeNetwork(first);
  const changes: Array<(state: string) => void> = [];
  const removeAppState = jest.fn();
  const appState = {
    currentState: "active",
    addEventListener: (_type: "change", heard: (state: string) => void) => {
      changes.push(heard);
      return { remove: removeAppState };
    },
  };
  const listener = jest.fn();
  const stop = createConnectivity(fake.network, appState).subscribe(listener);
  await Promise.resolve();
  await Promise.resolve();
  const move = async (state: string) => {
    appState.currentState = state;
    for (const heard of changes) {
      heard(state);
    }
    await Promise.resolve();
    await Promise.resolve();
  };
  return { ...fake, listener, move, stop, removeAppState };
}

describe("createConnectivity", () => {
  it("tells the listener the state on subscribe, then each change, once per change", async () => {
    const fake = fakeNetwork({ isConnected: true, isInternetReachable: true });
    const listener = jest.fn();
    createConnectivity(fake.network).subscribe(listener);
    await Promise.resolve();
    await Promise.resolve();
    expect(listener.mock.calls).toEqual([[true]]);
    fake.report({ isConnected: false });
    fake.report({ isConnected: false, isInternetReachable: false });
    fake.report({ isConnected: true });
    expect(listener.mock.calls).toEqual([[true], [false], [true]]);
  });

  it("says nothing while the state is not known", async () => {
    const fake = fakeNetwork({});
    const listener = jest.fn();
    createConnectivity(fake.network).subscribe(listener);
    await Promise.resolve();
    await Promise.resolve();
    fake.report({});
    expect(listener).not.toHaveBeenCalled();
  });

  it("stops listening, and drops a late first answer, once unsubscribed", async () => {
    const fake = fakeNetwork({ isConnected: false });
    const listener = jest.fn();
    const stop = createConnectivity(fake.network).subscribe(listener);
    stop();
    await Promise.resolve();
    await Promise.resolve();
    expect(fake.remove).toHaveBeenCalledTimes(1);
    expect(listener).not.toHaveBeenCalled();
  });

  it("carries on with the listener when the first read fails", async () => {
    const fake = fakeNetwork({});
    fake.network.getNetworkStateAsync.mockRejectedValueOnce(new Error("no module"));
    const listener = jest.fn();
    createConnectivity(fake.network).subscribe(listener);
    await Promise.resolve();
    await Promise.resolve();
    fake.report({ isConnected: false });
    expect(listener.mock.calls).toEqual([[false]]);
  });

  describe("while the app is in the background", () => {
    it("a lost network is not passed on, and nothing changes on the way back", async () => {
      const app = await away({ isConnected: true });
      await app.move("background");
      app.report({ isConnected: false });
      await app.move("active");
      expect(app.listener.mock.calls).toEqual([[true]]);
    });

    it("a phone that really is offline on the way back is reported then", async () => {
      const app = await away({ isConnected: true });
      await app.move("background");
      app.report({ isConnected: false });
      app.network.getNetworkStateAsync.mockResolvedValueOnce({ isConnected: false });
      await app.move("active");
      expect(app.listener.mock.calls).toEqual([[true], [false]]);
    });

    it("a network that comes back is passed on at once", async () => {
      const app = await away({ isConnected: false });
      await app.move("background");
      app.report({ isConnected: true });
      expect(app.listener.mock.calls).toEqual([[false], [true]]);
    });

    it("stops watching the app as well", async () => {
      const app = await away({ isConnected: true });
      app.stop();
      expect(app.removeAppState).toHaveBeenCalledTimes(1);
    });
  });
});
