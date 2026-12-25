import { cornerBubbles, footBubbles, titleBubbles } from "./pageBubbles";

const firstSize = (width: number) =>
  titleBubbles({ width, side: 16, opensWithCard: true, toWords: 65 }).slots[0]?.size;
const second = (width: number) =>
  titleBubbles({ width, side: 16, opensWithCard: true, toWords: 65 }).slots[1];
const firstBeforeWords = (toWords: number) =>
  titleBubbles({ width: 597, side: 16, opensWithCard: false, toWords }).slots[0]?.size;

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

const card = { width: 328, height: 220 };
const link = { x: 20, y: 164, width: 150 };
const countBeside = (linkEnd: number) =>
  cornerBubbles("rose", card, { ...link, width: linkEnd - link.x }).length;

describe("cornerBubbles", () => {
  it("cuts the larger by the card's corner and stands the smaller beside it", () => {
    // 72 with a quarter cut: 54 in from each edge, so its middle is 18 in. The smaller is 24.
    expect(cornerBubbles("rose", card, link)).toEqual([
      { tone: "rose", size: 72, x: 310, y: 202 },
      { tone: "sky", size: 24, x: 268, y: 196 },
    ]);
  });

  it("leaves out each one that would come within 8 points of the link's words", () => {
    // The smaller starts at 256, so the link may end at 248; the larger at 274, so at 266.
    expect([248, 249, 266, 267].map(countBeside)).toEqual([2, 1, 1, 0]);
  });

  it("is left out where it would rise past the link's row, behind the words over it", () => {
    // Its top is 220 - 54 = 166.
    expect(cornerBubbles("rose", card, { ...link, y: 166 })).toHaveLength(2);
    expect(cornerBubbles("rose", card, { ...link, y: 167 })).toHaveLength(0);
  });
});
