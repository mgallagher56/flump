import {
  CHILDCARE_HAND_OVER_MS,
  clearChildcareHandOver,
  leaveChildcareHandOver,
  peekChildcareHandOver,
} from "./childcareHandOver";

describe("the childcare calculator's hand-over to Budget", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    clearChildcareHandOver();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("holds the cost until Budget takes it", () => {
    leaveChildcareHandOver(401);
    expect(peekChildcareHandOver()).toBe(401);
    clearChildcareHandOver();
    expect(peekChildcareHandOver()).toBeUndefined();
  });

  it("is dropped when Budget did not open in time", () => {
    leaveChildcareHandOver(401);
    jest.advanceTimersByTime(CHILDCARE_HAND_OVER_MS + 1);
    expect(peekChildcareHandOver()).toBeUndefined();
  });
});
