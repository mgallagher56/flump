import { memorySecureStore } from "../device/localNotifications";
import { WIDGET_CHOICES_KEY } from "../device/storageKeys";
import { fakeGuard } from "../testing/fakeWidgetFigures";
import { DEFAULT_WIDGET_CHOICES, overviewButtons } from "./figureContent";
import type { WidgetDay, WidgetMoney } from "./figureContent";
import type { FigureView, FigureWidget } from "./figureResting";
import { createWidgetFigures, parseWidgetChoices } from "./widgetFigures";
import type { WidgetFigures } from "./widgetFigures";

/** Everything here is the person's, and must be gone whenever the figures may not show. */
const PRIVATE = ["£40,000", "4.5 months", "£307", "£3,200", "£5,000", "Lisbon", "2:10", "Acme"];
const MONEY: WidgetMoney = {
  figures: {
    breathingRoom: { label: "Breathing room", value: "About 4.5 months" },
    netWorth: { label: "Net worth", value: "£40,000" },
    leftOver: { label: "Short each month", value: "£307" },
    owed: "none",
  },
  goals: [{ id: "g1", name: "Lisbon", saved: "£3,200", target: "£5,000", percent: 64 }],
  timer: { time: "2:10 PM", day: "22 Dec", client: "Acme" },
  updated: { figures: "22 Dec", goals: "22 Dec", timer: "22 Dec" },
};
const DAY: WidgetDay = { nextCheckIn: "1 January", actions: ["logWork", "addExpense", "checkIn"] };

function setUp({ saved = {}, hide = "off", lock = "off" } = {}) {
  const store = memorySecureStore(
    Object.keys(saved).length === 0 ? {} : { [WIDGET_CHOICES_KEY]: JSON.stringify(saved) },
  );
  const hideAmounts = fakeGuard(hide);
  const appLock = fakeGuard(lock);
  const show = jest.fn<undefined, [FigureWidget, FigureView]>();
  const on = (widget: FigureWidget) => show.mock.calls.findLast(([name]) => name === widget)?.[1];
  const figures = createWidgetFigures({ store, accessible: 1, hideAmounts, appLock, show });
  const shown = () =>
    JSON.stringify([on("oneFigure"), on("workTimer"), on("savingsGoal"), on("overview")]);
  const leaks = () => PRIVATE.filter((text) => shown().includes(text));
  return { store, hideAmounts, appLock, show, on, figures, shown, leaks };
}

const ON = { figures: true, goalName: true, clientName: true };

describe("figures on the home screen widgets (owner, 23 December 2026)", () => {
  it("are off until switched on, whatever is known", async () => {
    const t = setUp();
    await t.figures.start();
    t.figures.setMoney(MONEY);
    expect(t.figures.getState().gate).toBe("off");
    expect(t.leaks()).toEqual([]);
    await t.figures.choose({ figures: true });
    t.figures.setMoney(MONEY);
    expect(t.on("oneFigure")).toMatchObject({
      title: "Breathing room",
      value: "About 4.5 months",
      foot: "Updated 22 Dec",
    });
  });

  it.each(["hideAmounts", "appLock"] as const)(
    "turning %s on hides them at once, and off shows them again once read",
    async (which) => {
      const t = setUp({ saved: ON });
      await t.figures.start();
      t.figures.setMoney(MONEY);
      expect(t.leaks()).toEqual(expect.arrayContaining(["4.5 months", "Lisbon", "Acme"]));
      t[which].set(which === "appLock" ? "unlocked" : "on");
      expect(t.on("oneFigure")?.value).toBe("Hidden");
      expect(t.leaks()).toEqual([]);
      // Figures that arrive after are dropped, not kept for later.
      t.figures.setMoney(MONEY);
      expect(t.leaks()).toEqual([]);
      t[which].set("off");
      expect(t.leaks()).toEqual([]);
      t.figures.setMoney(MONEY);
      expect(t.leaks()).not.toEqual([]);
    },
  );

  it.each(["unlocked", "locked", "noScreenLock"])(
    "stay hidden for every way App lock is on: %s",
    async (lock) => {
      const t = setUp({ saved: ON, lock });
      await t.figures.start();
      t.figures.setMoney(MONEY);
      expect(t.leaks()).toEqual([]);
      expect(t.figures.getState().gate).toBe("hidden");
    },
  );

  it("nothing is written while the two switches are still being read, then what they say", async () => {
    const t = setUp({ saved: ON, hide: "checking", lock: "checking" });
    await t.figures.start();
    t.figures.setMoney(MONEY);
    expect(t.show).not.toHaveBeenCalled();
    t.hideAmounts.set("off");
    expect(t.show).not.toHaveBeenCalled();
    t.appLock.set("locked");
    expect(t.on("oneFigure")?.value).toBe("Hidden");
  });

  it("one switch on hides them without waiting for the other", async () => {
    const t = setUp({ saved: ON, hide: "on", lock: "checking" });
    await t.figures.start();
    expect(t.on("overview")?.value).toBe("Hidden");
  });

  it("a hidden left over figure never says it is short", async () => {
    const t = setUp({ saved: { ...ON, oneFigure: "leftOver" }, hide: "on" });
    await t.figures.start();
    expect(t.on("oneFigure")?.title).toBe("Balance each month");
  });

  it("the goal's and the client's names stay off until each is switched on", async () => {
    const t = setUp({ saved: { figures: true } });
    await t.figures.start();
    t.figures.setMoney(MONEY);
    expect(t.shown()).not.toMatch(/Lisbon|Acme/);
    expect(t.on("savingsGoal")).toMatchObject({
      title: "Savings goal",
      value: "£3,200",
      target: "of £5,000",
      percent: 64,
    });
  });

  it("a wipe forgets the choices and overwrites the widgets, even in a new run of the app", async () => {
    const t = setUp({ saved: ON });
    await t.figures.clear();
    expect(t.show).toHaveBeenCalledTimes(4);
    expect(t.leaks()).toEqual([]);
    expect(await t.store.getItemAsync(WIDGET_CHOICES_KEY, { keychainAccessible: 1 })).toBeNull();
    // A read of the figures still on its way when the person signed out.
    t.figures.setMoney(MONEY);
    expect(t.leaks()).toEqual([]);
  });

  it("Overview keeps its check-in date and buttons while figures are hidden", async () => {
    const t = setUp({ saved: ON, hide: "on" });
    await t.figures.start();
    t.figures.setDay(DAY);
    const overview = t.on("overview");
    expect(overview?.rows).toEqual([
      { label: "Breathing room", value: "Hidden" },
      { label: "Next check-in", value: "1 January" },
    ]);
    expect(overview?.actions.map(({ key }) => key)).toEqual(["logWork", "addExpense"]);
  });

  it("closing the rollout area blanks them and keeps the choices", async () => {
    const t = setUp({ saved: ON });
    await t.figures.start();
    t.figures.setMoney(MONEY);
    t.figures.setOpen(false);
    expect(t.on("oneFigure")?.value).toBe("Off");
    expect(t.leaks()).toEqual([]);
    expect(t.figures.getState().choices.figures).toBe(true);
  });

  it.each([
    ["none", "No timer running", "Start"],
    ["unknown", "In Flump", "Open"],
  ] as const)("a timer that is %s says so", async (timer, value, button) => {
    const t = setUp({ saved: ON });
    await t.figures.start();
    t.figures.setMoney({ ...MONEY, timer });
    expect(t.on("workTimer")).toMatchObject({ value, button });
  });

  it("turning a name off takes it off at once, though no figures have been read this run", async () => {
    const t = setUp({ saved: ON });
    await t.figures.start();
    // What an earlier run wrote is left alone at launch, then replaced by the change.
    expect(t.show).not.toHaveBeenCalled();
    await t.figures.choose({ clientName: false });
    expect(t.on("workTimer")).toMatchObject({ value: "In Flump", personal: false });
    expect(t.on("oneFigure")?.value).toBe("In Flump");
  });

  it("choices that cannot be read show Off, and are read again later", async () => {
    const t = setUp({ saved: ON });
    jest.spyOn(t.store, "getItemAsync").mockRejectedValueOnce(new Error("locked"));
    await t.figures.start();
    expect(t.on("oneFigure")?.value).toBe("Off");
    await t.figures.start();
    t.figures.setMoney(MONEY);
    expect(t.on("oneFigure")?.value).toBe("About 4.5 months");
  });

  it.each([
    ["turning figures off", (f: WidgetFigures) => f.choose({ figures: false })],
    ["a wipe", (f: WidgetFigures) => f.clear()],
  ])("%s stays off next time, though the phone refuses to remove the choices", async (_, act) => {
    const t = setUp({ saved: { figures: true } });
    await t.figures.start();
    jest.spyOn(t.store, "deleteItemAsync").mockRejectedValue(new Error("refused"));
    await act(t.figures);
    const saved = await t.store.getItemAsync(WIDGET_CHOICES_KEY, { keychainAccessible: 1 });
    expect(parseWidgetChoices(saved).figures).toBe(false);
  });

  it("a quick on then off is stored in that order", async () => {
    const t = setUp();
    await Promise.all([t.figures.choose({ figures: true }), t.figures.choose({ figures: false })]);
    expect(await t.store.getItemAsync(WIDGET_CHOICES_KEY, { keychainAccessible: 1 })).toBeNull();
  });

  it("forget blanks what shows and keeps the choices, before they were even read", async () => {
    const t = setUp({ saved: ON, hide: "checking" });
    await t.figures.forget();
    // Nobody reads Hide amounts on the terms screen, so this cannot wait for it.
    expect(t.on("oneFigure")).toMatchObject({ value: "Hidden", personal: false });
    expect(t.figures.getState().choices.figures).toBe(true);
    t.hideAmounts.set("off");
    t.figures.setMoney(MONEY);
    expect(t.on("oneFigure")?.value).toBe("About 4.5 months");
  });

  it("a real second figure is the person's, though the main one is not set", async () => {
    const t = setUp({ saved: { ...ON, overviewMain: "owed", overviewSecond: "leftOver" } });
    await t.figures.start();
    t.figures.setMoney(MONEY);
    expect(t.on("overview")).toMatchObject({
      value: "Not set",
      foot: "Updated 22 Dec",
      personal: true,
    });
  });

  it("a figure that leaves something out says so, in either place on Overview", async () => {
    const t = setUp({ saved: { ...ON, overviewMain: "leftOver", overviewSecond: "netWorth" } });
    await t.figures.start();
    const netWorth = { label: "Net worth", value: "£40,000", partial: true };
    t.figures.setMoney({ ...MONEY, figures: { ...MONEY.figures, netWorth } });
    expect(t.on("overview")?.foot).toBe("Not everything counted. Updated 22 Dec");
  });

  it("each widget is dated by its own reads", async () => {
    const t = setUp({ saved: ON });
    await t.figures.start();
    const updated = { figures: "22 Dec", goals: "19 Nov", timer: "3 Oct" };
    t.figures.setMoney({ ...MONEY, timer: "none", updated });
    expect(t.on("oneFigure")?.foot).toBe("Updated 22 Dec");
    expect(t.on("savingsGoal")?.foot).toBe("Updated 19 Nov");
    expect(t.on("workTimer")?.foot).toBe("Updated 3 Oct");
  });

  it("a picked goal since deleted gives way to the first, without its name", async () => {
    const t = setUp({ saved: { ...ON, goalId: "gone" } });
    await t.figures.start();
    t.figures.setMoney(MONEY);
    expect(t.on("savingsGoal")).toMatchObject({ title: "Savings goal", value: "£3,200" });
  });

  it("a write the phone refuses is tried again, and a repeated one is not sent", async () => {
    const t = setUp({ saved: ON });
    await t.figures.start();
    t.show.mockImplementationOnce(() => {
      throw new Error("refused");
    });
    t.figures.setMoney(MONEY);
    t.figures.setMoney(MONEY);
    t.figures.setMoney({ ...MONEY });
    // Four widgets, and the refused one once more.
    expect(t.show).toHaveBeenCalledTimes(5);
  });
});

describe("the saved choices", () => {
  it.each(["not json", "null", "[]", '{"figures":"true","oneFigure":"password","goalId":3}'])(
    "%s reads as the defaults, off",
    (saved) => expect(parseWidgetChoices(saved)).toEqual(DEFAULT_WIDGET_CHOICES),
  );
});

describe("Overview's buttons", () => {
  const actions = ["logWork", "addExpense", "checkIn"] as const;
  it.each([
    [null, null, ["logWork", "addExpense"]],
    ["checkIn", null, ["checkIn", "logWork"]],
    [null, "logWork", ["addExpense", "logWork"]],
    ["checkIn", "checkIn", ["checkIn", "logWork"]],
    // A pick whose page is off gives its place up.
    ["addDebt", "checkIn", ["logWork", "checkIn"]],
  ] as const)("%s and %s give %j", (firstButton, secondButton, expected) => {
    expect(overviewButtons({ firstButton, secondButton }, actions)).toEqual(expected);
  });
});
