import { describe, expect, it } from "vite-plus/test";
import { axisTickLabels } from "./axisCurrency.js";

describe("axisTickLabels", () => {
  it.each([
    ["thousands", [186_000, 187_500], ["£186k", "£187.5k"]],
    [
      "pounds that would all read £10k",
      [10_000, 10_020, 10_040],
      ["£10,000", "£10,020", "£10,040"],
    ],
    ["pounds that would round to £12.3k", [12_000, 12_250], ["£12,000", "£12,250"]],
    ["quarter millions", [1_000_000, 1_250_000], ["£1m", "£1.25m"]],
    ["across £0", [-2000, 0, 2000], ["-£2k", "£0", "£2k"]],
  ])("%s", (_name, ticks, labels) => {
    expect(axisTickLabels(ticks)).toEqual(labels);
  });
});
