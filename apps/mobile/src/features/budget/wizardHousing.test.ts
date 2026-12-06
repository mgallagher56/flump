import { wizardHousingPayment } from "./wizardHousing";

describe("wizardHousingPayment", () => {
  it("reads the kind from the engine's linked housing line", () => {
    expect(
      wizardHousingPayment([{ id: "linked:housing", name: "Mortgage payment", amount: 900 }]),
    ).toMatchObject({ kind: "mortgage" });
    expect(wizardHousingPayment([{ id: "linked:housing", name: "Rent", amount: 1100 }])?.kind).toBe(
      "rent",
    );
  });

  it("nothing known: no line, a Not set line, or a saved row's own name", () => {
    expect(wizardHousingPayment([])).toBeNull();
    expect(
      wizardHousingPayment([{ id: "linked:housing", name: "Rent", amount: 0, notSet: true }]),
    ).toBeNull();
    expect(wizardHousingPayment([{ id: "linked:housing", name: "My flat", amount: 0 }])).toBeNull();
    expect(wizardHousingPayment([{ id: "abc", name: "Rent", amount: 1100 }])).toBeNull();
  });
});
