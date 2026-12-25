import { useEffect, useRef, useState } from "react";
import { askChatbot } from "../api/chatbotApi";
import useTranslation from "../hooks/useTranslation";

const EXAMPLE_QUESTIONS = [
  "What does blood pressure measure?",
  "Why is hand hygiene important in hospitals?",
  "What is the difference between a virus and a bacterium?",
  "How many patients are in this hospital?",
];

const ChatbotPage = () => {
  const { t } = useTranslation("chatbot");
  const [messages, setMessages] = useState(() => [
    { role: "assistant", content: t("welcome"), sources: [] },
  ]);
  const [question, setQuestion] = useState("");
  const [privacyConfirmed, setPrivacyConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const messagesContainerRef = useRef(null);

  useEffect(() => {
    const messagesContainer = messagesContainerRef.current;
    if (messagesContainer) messagesContainer.scrollTop = messagesContainer.scrollHeight;
  }, [messages, loading]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const submittedQuestion = question.trim();
    if (!submittedQuestion || !privacyConfirmed || loading) return;

    setMessages((previous) => [...previous, { role: "user", content: submittedQuestion }]);
    setQuestion("");
    setPrivacyConfirmed(false);
    setError("");
    setLoading(true);

    try {
      const result = await askChatbot(submittedQuestion, true);
      setMessages((previous) => [
        ...previous,
        { role: "assistant", content: result.answer, sources: result.sources || [] },
      ]);
    } catch (requestError) {
      setError(requestError.response?.data?.message || t("requestFailed"));
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setMessages([{ role: "assistant", content: t("welcome"), sources: [] }]);
    setError("");
    setQuestion("");
    setPrivacyConfirmed(false);
  };

  return (
    <div className="chatbot-page">
      <section className="patient-page-heading">
        <div>
          <span className="page-eyebrow"><i className="bi bi-stars"></i>{t("workspaceLabel")}</span>
          <h1>{t("pageTitle")}</h1>
          <p>{t("pageDescription")}</p>
        </div>
        <button type="button" className="btn btn-outline-brand chatbot-clear-button" onClick={handleClear}>
          <i className="bi bi-arrow-counterclockwise me-2"></i>{t("clearChat")}
        </button>
      </section>

      <section className="chatbot-card" aria-label={t("conversationLabel")}>
        <div className="chatbot-privacy-notice" role="note">
          <i className="bi bi-shield-lock-fill" aria-hidden="true"></i>
          <div>
            <strong>{t("privacyTitle")}</strong>
            <p>{t("privacyDescription")}</p>
          </div>
        </div>

        <div
          className="chatbot-messages"
          aria-live="polite"
          aria-relevant="additions text"
          ref={messagesContainerRef}
        >
          {messages.map((message, index) => (
            <article className={`chatbot-message chatbot-message-${message.role}`} key={`${message.role}-${index}`}>
              <span className="chatbot-message-avatar" aria-hidden="true">
                <i className={`bi ${message.role === "assistant" ? "bi-stars" : "bi-person-fill"}`}></i>
              </span>
              <div className="chatbot-message-content">
                <span className="chatbot-message-label">
                  {message.role === "assistant" ? t("assistantLabel") : t("youLabel")}
                </span>
                <p>{message.content}</p>
                {message.role === "assistant" && (
                  message.sources?.length ? (
                    <div className="chatbot-source-list">
                      <span>{t("sourcesLabel")}</span>
                      <ul>
                        {message.sources.map((source) => (
                          <li key={`${source.id}-${source.title}-${source.page || ""}`}>
                            <strong>[{source.id}]</strong> {source.title}
                            {source.page ? `, ${t("sourcePage", { page: source.page })}` : ""}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : <small className="chatbot-source-note">{t("noSources")}</small>
                )}
              </div>
            </article>
          ))}
          {loading && (
            <div className="chatbot-loading" role="status">
              <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>
              <span>{t("thinking")}</span>
            </div>
          )}
        </div>

        {messages.length === 1 && (
          <div className="chatbot-suggestions" aria-label={t("examplesLabel")}>
            <span>{t("examplesLabel")}</span>
            {EXAMPLE_QUESTIONS.map((example) => (
              <button type="button" key={example} onClick={() => setQuestion(example)}>
                {example}
              </button>
            ))}
          </div>
        )}

        <form className="chatbot-composer" onSubmit={handleSubmit}>
          {error && <div className="alert alert-danger py-2 mb-3" role="alert">{error}</div>}
          <label className="chatbot-confirmation">
            <input
              type="checkbox"
              checked={privacyConfirmed}
              onChange={(event) => setPrivacyConfirmed(event.target.checked)}
              disabled={loading}
            />
            <span>{t("privacyConfirmation")}</span>
          </label>
          <div className="chatbot-input-row">
            <label className="visually-hidden" htmlFor="chatbot-question">{t("inputLabel")}</label>
            <textarea
              id="chatbot-question"
              className="form-control"
              rows="2"
              maxLength="1200"
              placeholder={t("inputPlaceholder")}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              disabled={loading}
            />
            <button type="submit" className="btn btn-brand" disabled={loading || !question.trim() || !privacyConfirmed}>
              {loading ? t("sending") : t("send")}
              <i className="bi bi-arrow-up-right ms-2" aria-hidden="true"></i>
            </button>
          </div>
          <div className="chatbot-composer-footer">
            <span>{t("medicalDisclaimer")}</span>
            <span>{question.length}/1200</span>
          </div>
        </form>
      </section>
    </div>
  );
};

export default ChatbotPage;
