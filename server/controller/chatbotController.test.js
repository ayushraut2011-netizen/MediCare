import test from "node:test";
import assert from "node:assert/strict";
import { askChatbot } from "./chatbotController.js";
import Admission from "../model/admissionModel.js";
import Patient from "../model/patientModel.js";

const createResponse = () => ({
  statusCode: null,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test("rejects patient-specific questions before contacting the AI provider", async () => {
  const response = createResponse();

  await askChatbot({
    body: {
      question: "What medications are prescribed to patient 123?",
      privacyConfirmed: true,
    },
    user: { _id: "test-account" },
  }, response);

  assert.equal(response.statusCode, 400);
  assert.match(response.body.message, /cannot process patient-specific/);
});

test("rejects unconfirmed questions before contacting the AI provider", async () => {
  const response = createResponse();

  await askChatbot({ body: { question: "What is a virus?" } }, response);

  assert.equal(response.statusCode, 400);
  assert.match(response.body.message, /Confirm that your question/);
});

test("answers hospital-wide patient counts from the database", async (t) => {
  const patientCount = t.mock.method(Patient, "countDocuments", async () => 24);
  const admissionCount = t.mock.method(Admission, "countDocuments", async (filter) => {
    assert.deepEqual(filter, { dischargedAt: null });
    return 3;
  });
  const response = createResponse();

  await askChatbot({
    body: {
      question: "How many patient in this hospital?",
      privacyConfirmed: true,
    },
    user: { _id: "test-account" },
  }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(
    response.body.answer,
    "There are 24 patient records in the hospital system. 3 patients are currently admitted."
  );
  assert.deepEqual(response.body.sources, [
    { id: "DB1", title: "Live patient registry and admissions" },
  ]);
  assert.equal(patientCount.mock.callCount(), 1);
  assert.equal(admissionCount.mock.callCount(), 1);
});
