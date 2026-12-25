import { footBubbles, rowBubble, titleBubbles } from "./pageBubbles";

const firstSize = (width: number) =>
  titleBubbles({ width, side: 16, opensWithCard: true, toWords: 65 }).slots[0]?.size;
const second = (width: number) =>
  titleBubbles({ width, side: 16, opensWithCard: true, toWords: 65 }).slots[1];
const firstBeforeWords = (toWords: number) =>
  titleBubbles({ width: 597, side: 16, opensWithCard: false, toWords }).slots[0]?.size;
const ROW = { y: 200, height: 44 };

describe("titleBubbles", () => {
  it("on a page that opens with words, ends above them and leaves the title its room", () => {
    // 60 points with a fifth (12) past the edge of the screen, itself 16 from the column.
    // The second starts where the first ends: 60 - 28 = 32 in. Room: 32 + 22 + 8.
    expect(titleBubbles({ width: 360, side: 16, opensWithCard: false, toWords: 65 })).toEqual({
      slots: [
        { size: 60, right: -28, top: 0 },
        { size: 22, right: 32, top: 29 },
      ],
      room: 62,
    });
  });

  it("stays 60 before words on a wider phone, and shrinks where they start sooner", () => {
    // Drifting, it reaches 2 points and 1.25% further down: 54 x 1.0125 + 2 = 56.7, and 55 would
    // reach 57.7.
    expect([80, 65, 57].map(firstBeforeWords)).toEqual([60, 60, 54]);
  });

  it("before a card is larger, grows with the phone and stops at 1.6 times", () => {
    expect([320, 360, 450, 576, 1200].map(firstSize)).toEqual([80, 80, 100, 128, 128]);
  });

  it("keeps most of the second bubble above the card on a wide phone or tablet", () => {
    // At 360 it is 29 across, 39 down. At 597 it is 46 across: 65 - 46 x 0.6 = 37.4, where a share
    // of the first (128 x 0.49 = 63) would leave 2 points of it above the card.
    expect(second(360)).toMatchObject({ size: 29, top: 39 });
    expect(second(597)).toMatchObject({ size: 46, top: 37 });
    expect(second(800)).toMatchObject({ size: 46, top: 37 });
  });

  it("takes no room from the title where the page's margin holds the bubbles", () => {
    expect(titleBubbles({ width: 1376, side: 120, opensWithCard: false, toWords: 65 }).room).toBe(
      0,
    );
  });
});

describe("footBubbles", () => {
  it("stays inside the empty room at the foot, in the area's second and third tones", () => {
    // Budget's tones are rose, sky and teal. 72 across in 88 points: from 8 to 80.
    expect(footBubbles("budget", 88)).toEqual([
      { tone: "sky", size: 72, x: 22, y: 44 },
      { tone: "teal", size: 24, x: 76, y: 62 },
    ]);
  });
});

describe("rowBubble", () => {
  const page = { contentWidth: 328, side: 16, gap: 16 };

  it("runs past the screen's right edge and rests on what is under the row", () => {
    // Right edge: 328 + 16 + 84 x 0.2 = 360.8. Bottom: 200 + 44 + 16 = 260.
    const [bubble] = rowBubble("home", { ...ROW, width: 220 }, page);
    expect(bubble).toMatchObject({ tone: "teal", size: 84, y: 218 });
    expect(bubble?.x).toBeCloseTo(318.8);
  });

  it("is left out as soon as it would come within 8 points of the links", () => {
    // Its left edge is at 276.8, so links may run to 268.8.
    expect(rowBubble("home", { ...ROW, width: 268 }, page)).toHaveLength(1);
    expect(rowBubble("home", { ...ROW, width: 269 }, page)).toHaveLength(0);
  });
});
