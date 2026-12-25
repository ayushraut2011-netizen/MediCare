export const MAX_CHAT_QUESTION_LENGTH = 1200;

export const isOpenAIConfigured = (env = process.env) => {
  const apiKey = typeof env.OPENAI_API_KEY === "string" ? env.OPENAI_API_KEY.trim() : "";
  return Boolean(apiKey) && !/^replace(?:_|-)?with/i.test(apiKey);
};

const hospitalPatientCountQuestionPatterns = [
  /^how many(?: current| total| registered)? patients?(?: (?:are )?(?:there )?(?:currently )?(?:in|at) (?:this |the |our )?hospital| do we have)?$/i,
  /^(?:what is|what's) (?:the )?(?:current |total )?(?:patient|patients) (?:count|number)(?: (?:in|at) (?:this |the |our )?hospital)?$/i,
  /^(?:what is|what's) (?:the )?(?:current |total )?number of patients?(?: (?:in|at) (?:this |the |our )?hospital)?$/i,
];

const patientSpecificContext = [
  /\bpatient\b/i,
  /\bmedical record\b|\bpatient chart\b/i,
  /\bprescription(?:s)?\b|\bprescribed to\b/i,
  /\b(?:lab|laboratory|test) results?\b/i,
  /\bappointment for\b/i,
  /\bdiagnos(?:e|is|ed)\s+(?:me|my)\b/i,
  /\bmy (?:symptoms?|medication|medicine|medical history|test results?)\b/i,
  /\b(?:my|i have|i take|i am taking|i was diagnosed with)\b/i,
  /\bPAT[- ]?\d{3,}\b/i,
  /\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b/,
  /\b(?:\+?91[- ]?)?[6-9]\d{9}\b/,
  /\b[A-Z][a-z]{2,}\s+[A-Z][a-z]{2,}\b/,
  /\b[A-Z][a-z]{2,}(?:['’]s)\b/,
];

const isHospitalPatientCountQuestion = (question) => {
  const normalizedQuestion = question
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[?.!]+$/, "");
  return hospitalPatientCountQuestionPatterns.some((pattern) => pattern.test(normalizedQuestion));
};

export const validateChatRequest = ({ question, privacyConfirmed }) => {
  if (typeof question !== "string" || !question.trim()) {
    return { valid: false, message: "Enter a question to continue." };
  }
  if (question.trim().length > MAX_CHAT_QUESTION_LENGTH) {
    return {
      valid: false,
      message: `Keep questions under ${MAX_CHAT_QUESTION_LENGTH} characters.`,
    };
  }
  if (privacyConfirmed !== true) {
    return {
      valid: false,
      message: "Confirm that your question contains no patient-identifying or private health information.",
    };
  }
  if (isHospitalPatientCountQuestion(question)) {
    return { valid: true, question: question.trim(), intent: "hospital_patient_count" };
  }
  if (patientSpecificContext.some((pattern) => pattern.test(question))) {
    return {
      valid: false,
      message: "This assistant only handles general questions and cannot process patient-specific or personal health details.",
    };
  }

  return { valid: true, question: question.trim() };
};
