// Reads the backend as a person, so a journey can check what was really saved.
// AS is alex or sam, READ a path under /v1, SAVE the name of the evidence file. Leaves output.status
// and output.body. OUTSIDE and EVIDENCE come from verify-phone.
const { http, json, output, OUTSIDE, EVIDENCE, AS, READ, SAVE } = globalThis;
const res = http.get(`${OUTSIDE}/verify/as/${AS}/${READ}?save=${SAVE}&in=${EVIDENCE}`);
if (res.status !== 200) {
  throw new Error(`Could not read ${READ} as ${AS}: ${res.status}`);
}
const answer = json(res.body);
output.status = answer.status;
output.body = answer.body;
