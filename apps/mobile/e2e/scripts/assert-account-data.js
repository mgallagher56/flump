// After the export or the deletion flow (E12 S9), or a what-if (E12 S11, S13): reads the fixture
// server's stats on the runner. EXPORTS is the number of export files served; DELETIONS the number
// of deletions that removed the login; ACCOUNT_WRITES the number of account writes saved and
// PROFILE_WRITES the number of profile saves, so a what-if input that sent a request fails the
// flow; TAX_WRITES the number of tax record writes saved (S13); RETIREMENT_PLAN_WRITES the
// number of retirement plan saves applied (S21); INVOICING_WRITES the number of work log, invoice
// and invoicing settings writes applied (S23); FEEDBACK_SENT the number of feedback notes stored
// (Send feedback). Any may be left out.
// FIXTURE_PORT is the run's fixture server (the runners pass it with -e); 8787 by hand.
const fixtureOrigin = `http://127.0.0.1:${typeof FIXTURE_PORT === "undefined" ? "8787" : FIXTURE_PORT}`;
const res = http.get(`${fixtureOrigin}/__fixture/stats`);
if (res.status !== 200) {
  throw new Error(`Fixture stats failed: ${res.status}`);
}
const stats = json(res.body);
if (typeof EXPORTS !== "undefined" && String(stats.exports) !== EXPORTS) {
  throw new Error(`Expected ${EXPORTS} exports, got ${stats.exports}`);
}
if (typeof DELETIONS !== "undefined" && String(stats.deletions) !== DELETIONS) {
  throw new Error(`Expected ${DELETIONS} deletions, got ${stats.deletions}`);
}
if (typeof ACCOUNT_WRITES !== "undefined" && String(stats.accountWrites) !== ACCOUNT_WRITES) {
  throw new Error(`Expected ${ACCOUNT_WRITES} account writes, got ${stats.accountWrites}`);
}
if (typeof PROFILE_WRITES !== "undefined" && String(stats.profileWrites) !== PROFILE_WRITES) {
  throw new Error(`Expected ${PROFILE_WRITES} profile writes, got ${stats.profileWrites}`);
}
if (typeof TAX_WRITES !== "undefined" && String(stats.taxWrites) !== TAX_WRITES) {
  throw new Error(`Expected ${TAX_WRITES} tax record writes, got ${stats.taxWrites}`);
}
if (
  typeof RETIREMENT_PLAN_WRITES !== "undefined" &&
  String(stats.retirementPlanWrites) !== RETIREMENT_PLAN_WRITES
) {
  throw new Error(
    `Expected ${RETIREMENT_PLAN_WRITES} retirement plan writes, got ${stats.retirementPlanWrites}`,
  );
}
if (typeof INVOICING_WRITES !== "undefined" && String(stats.invoicingWrites) !== INVOICING_WRITES) {
  throw new Error(`Expected ${INVOICING_WRITES} invoicing writes, got ${stats.invoicingWrites}`);
}
if (typeof FEEDBACK_SENT !== "undefined" && String(stats.feedbackSent) !== FEEDBACK_SENT) {
  throw new Error(`Expected ${FEEDBACK_SENT} feedback notes, got ${stats.feedbackSent}`);
}
