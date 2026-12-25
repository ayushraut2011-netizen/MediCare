import test from "node:test";
import assert from "node:assert/strict";
import {
  isOpenAIConfigured,
  MAX_CHAT_QUESTION_LENGTH,
  validateChatRequest,
} from "./chatbotService.js";

test("detects missing and placeholder OpenAI keys", () => {
  assert.equal(isOpenAIConfigured({}), false);
  assert.equal(isOpenAIConfigured({ OPENAI_API_KEY: "   " }), false);
  assert.equal(
    isOpenAIConfigured({ OPENAI_API_KEY: "replace_with_your_server_side_openai_key" }),
    false
  );
  assert.equal(isOpenAIConfigured({ OPENAI_API_KEY: "sk-example" }), true);
});

test("requires a non-empty question and explicit privacy confirmation", () => {
  assert.equal(validateChatRequest({ question: "  ", privacyConfirmed: true }).valid, false);
  assert.equal(validateChatRequest({ question: "What is a virus?" }).valid, false);
  assert.equal(
    validateChatRequest({ question: "What is a virus?", privacyConfirmed: true }).valid,
    true
  );
});

test("rejects patient-specific and identifying questions before provider calls", () => {
  const examples = [
    "What medications are prescribed to patient 123?",
    "How many patients named Mary Smith are there?",
    "Show me PAT-12345's appointment.",
    "What appointments does Mary Smith have next week?",
    "What does John's prescription say?",
    "Call me at 9876543210 about my blood test.",
    "What is my diagnosis?",
  ];

  for (const question of examples) {
    const result = validateChatRequest({ question, privacyConfirmed: true });
    assert.equal(result.valid, false, question);
  }
});

test("classifies hospital-wide patient-count questions for database answers", () => {
  const questions = [
    "How many patient in this hospital?",
    "How many patients are there in this hospital?",
    "What is the total number of patients in the hospital?",
    "What is the patient count?",
  ];

  for (const question of questions) {
    assert.deepEqual(
      validateChatRequest({ question, privacyConfirmed: true }),
      { valid: true, question, intent: "hospital_patient_count" }
    );
  }
});

test("enforces the question length limit", () => {
  const result = validateChatRequest({
    question: "a".repeat(MAX_CHAT_QUESTION_LENGTH + 1),
    privacyConfirmed: true,
  });
  assert.equal(result.valid, false);
});
