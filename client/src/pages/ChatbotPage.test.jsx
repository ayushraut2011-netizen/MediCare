import { fireEvent, render, screen, waitFor } from "../testUtils";
import { askChatbot } from "../api/chatbotApi";
import ChatbotPage from "./ChatbotPage";

jest.mock("../api/chatbotApi", () => ({
  askChatbot: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

test("requires privacy confirmation before submitting a general question", async () => {
  askChatbot.mockResolvedValue({
    answer: "Blood pressure measures the force of blood against artery walls [S1].",
    sources: [{ id: "S1", title: "Clinical basics", page: 3 }],
  });
  render(<ChatbotPage />);

  fireEvent.change(screen.getByLabelText("Your question"), {
    target: { value: "What does blood pressure measure?" },
  });
  const sendButton = screen.getByRole("button", { name: "Send" });
  expect(sendButton).toBeDisabled();
  expect(askChatbot).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("checkbox", {
    name: /I confirm this message contains no patient-identifying/i,
  }));
  fireEvent.click(sendButton);

  await waitFor(() => {
    expect(askChatbot).toHaveBeenCalledWith("What does blood pressure measure?", true);
  });
  expect(await screen.findByText("Blood pressure measures the force of blood against artery walls [S1]."))
    .toBeInTheDocument();
  expect(screen.getByText(/Clinical basics, page 3/)).toBeInTheDocument();
});

test("offers a hospital-wide patient-count example", () => {
  render(<ChatbotPage />);

  const questionInput = screen.getByLabelText("Your question");
  fireEvent.click(screen.getByRole("button", {
    name: "How many patients are in this hospital?",
  }));

  expect(questionInput).toHaveValue("How many patients are in this hospital?");
});

test("displays patient-data rejection from the API", async () => {
  askChatbot.mockRejectedValue({
    response: { data: { message: "Patient-specific questions are unavailable." } },
  });
  render(<ChatbotPage />);

  fireEvent.change(screen.getByLabelText("Your question"), {
    target: { value: "What medications are prescribed to patient 123?" },
  });
  fireEvent.click(screen.getByRole("checkbox", {
    name: /I confirm this message contains no patient-identifying/i,
  }));
  fireEvent.click(screen.getByRole("button", { name: "Send" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Patient-specific questions are unavailable."
  );
});
