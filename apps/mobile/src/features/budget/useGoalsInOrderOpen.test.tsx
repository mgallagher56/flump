import { render, screen, waitFor } from "@testing-library/react-native";
import { Text } from "../../components/Text/Text";
import { fakeApi, withApi } from "../../data/fakeApi";
import { routes } from "../check-in/checkInTestData";
import { renterHousehold } from "./budgetTestData";
import { useGoalsInOrderOpen } from "./useGoalsInOrderOpen";

function Probe() {
  return <Text testID="open">{String(useGoalsInOrderOpen())}</Text>;
}

async function open(features: Array<string>, enabledPages: Array<string>) {
  const h = renterHousehold();
  const api = fakeApi(
    routes(h, {
      "GET /features": () => ({ features }),
      "GET /user-profile": () => ({ ...h.profile, enabledPages }),
    }),
  );
  await render(withApi(<Probe />, api.client).ui);
  return api;
}

describe("useGoalsInOrderOpen", () => {
  it("is open with both areas open and the Budget page on", async () => {
    await open(["yearPlan", "goalsInOrder"], ["budget"]);
    await waitFor(() => expect(screen.getByTestId("open")).toHaveTextContent("true"));
  });

  it.each([
    [["yearPlan"], ["budget"]],
    [["goalsInOrder"], ["budget"]],
    [["yearPlan", "goalsInOrder"], ["savings"]],
  ])("is closed with %j open and the pages %j", async (features, enabledPages) => {
    const api = await open(features, enabledPages);
    await waitFor(() =>
      expect(api.calls.map((call) => call.path)).toEqual(
        expect.arrayContaining(["/features", "/user-profile"]),
      ),
    );
    await waitFor(() => expect(screen.getByTestId("open")).toHaveTextContent("false"));
  });
});
