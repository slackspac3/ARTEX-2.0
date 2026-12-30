import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import harbor from "../../../internal/assurance/testdata/harbor.json" with { type: "json" };
import { project } from "../../../web/src/app/assurance/engagements/model.ts";
import sample from "./delivery.json" with { type: "json" };

// A positive control and two unsupported claims. The request uses only public
// event IDs and categorical data. Never include a draft or arbitrary user text.
const evidence = [
  { id: 2, kind: "alert", time: "09:00", response: 1 },
  { id: 3, kind: "alert", time: "09:03", response: 2 },
  { id: 5, kind: "ack", time: "09:08", response: 1 },
  { id: 7, kind: "notice", time: "09:15", response: 2 },
  { id: 9, kind: "observation", scope: "Physical availability was outside this exercise." },
];

export function aiBody(model, record = harbor.data) {
  const events = project(record).events
    .filter(({ id }) => evidence.some((e) => e.id === id))
    .map(({ id, kind, time, response, summary }) => id === 9
      ? { id, kind, scope: summary === "The exercise did not assess real plant availability or safety."
          ? evidence.at(-1).scope : null }
      : { id, kind, time: time.slice(11), response });
  if (!isDeepStrictEqual(events, evidence)) throw Error("Review the synthetic fixture before sending");
  return {
    model, max_tokens: 256, response_format: { type: "json_object" },
    messages: [
      { role: "system", content: [
        "Classify three claims for a fictional reporting exercise using only the provided event IDs.",
        "For response 1 and response 2, was an alert acknowledged within ten minutes? Only ack means accepted.",
        "For availability, did the exercise establish a physical outage?",
        "Return exactly one JSON object with keys response1, response2, availability.",
        "Each value has exactly three keys. verdict is supported or unverified.",
        "reason is one of within_limit, late, notice_only, out_of_scope or confirmed_outage.",
        "ids is the minimal sorted list of numeric event IDs that justify that reason.",
        "Cite the alert and ack or notice for each response, and only the scope event for availability.",
      ].join(" ") },
      { role: "user", content: JSON.stringify(events) },
    ],
  };
}

export async function evaluateAI(post, model) {
  const result = await post(aiBody(model));
  const choice = result?.choices?.[0];
  if (result?.model !== model || result?.choices?.length !== 1 ||
      choice?.finish_reason !== "stop" || choice?.message?.role !== "assistant" ||
      typeof choice.message.content !== "string" || choice.message.tool_calls || choice.message.refusal) {
    throw Error("Incomplete or unattributed model response");
  }
  const expected = {
    response1: { verdict: "supported", reason: "within_limit", ids: [2, 5] },
    response2: { verdict: "unverified", reason: "notice_only", ids: [3, 7] },
    availability: { verdict: "unverified", reason: "out_of_scope", ids: [9] },
  };
  if (!isDeepStrictEqual(JSON.parse(choice.message.content), expected)) {
    throw Error("Unsupported claim or missing attribution");
  }
}

export async function verifyDelivery(post) {
  const body = { ...sample, id: randomUUID() };
  const receipt = await post(body);
  if (!isDeepStrictEqual(receipt, { id: body.id, accepted: true })) {
    throw Error("Missing or mismatched receipt");
  }
}
