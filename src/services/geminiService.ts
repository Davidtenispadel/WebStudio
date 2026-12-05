// src/services/geminiService.ts
// DB+ Assistant powered by Building Intelligence API

export const askStudioAssistant = async (
  question: string
): Promise<string> => {
  try {
    const response = await fetch("/api/building-intelligence", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        question,
      }),
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(
        data.error_details ||
        data.error ||
        "Failed to generate response"
      );
    }

    // No evidence found
    if (
      data.analysis?.technical_answer ===
      "NO VERIFIED REFERENCE FOUND"
    ) {
      return "No verified reference found in the Building Regulations database.";
    }

    // Main analysis answer
    if (data.analysis?.technical_answer) {
      return data.analysis.technical_answer;
    }

    // Clarification workflow
    if (
      Array.isArray(data.clarifying_questions) &&
      data.clarifying_questions.length > 0
    ) {
      return data.clarifying_questions.join("\n");
    }

    return "No response available.";

  } catch (error) {
    console.error(
      "Building Intelligence Error:",
      error
    );

    return (
      "The Building Intelligence service is currently unavailable. " +
      "Please try again in a few moments."
    );
  }
};
