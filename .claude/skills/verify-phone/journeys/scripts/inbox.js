// Reads what was emailed to ADDRESS. Leaves output.mail (oldest first) and output.code, the newest
// code sent there. SAVE is the name of the evidence file. OUTSIDE and EVIDENCE come from verify-phone.
const { http, json, output, OUTSIDE, EVIDENCE, ADDRESS, SAVE } = globalThis;
const res = http.get(
  `${OUTSIDE}/verify/inbox/${encodeURIComponent(ADDRESS)}?save=${SAVE}&in=${EVIDENCE}`,
);
if (res.status !== 200) {
  throw new Error(`Could not read the inbox: ${res.status}`);
}
output.mail = json(res.body);
const codes = output.mail.filter((m) => m.code !== null);
output.code = codes.length > 0 ? codes.at(-1).code : null;
