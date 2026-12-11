// Changes the fixture server's scenario mid-flow without a reset (E12 S2a), for example to reject
// refreshes after a sign-in. SCENARIO is a JSON patch.
// FIXTURE_PORT is the run's fixture server (the runners pass it with -e); 8787 by hand.
const fixtureOrigin = `http://127.0.0.1:${typeof FIXTURE_PORT === "undefined" ? "8787" : FIXTURE_PORT}`;
const res = http.post(`${fixtureOrigin}/__fixture/scenario`, {
  headers: { "Content-Type": "application/json" },
  body: SCENARIO,
});
if (res.status !== 204) {
  throw new Error(`Fixture scenario refused: ${res.status}`);
}
