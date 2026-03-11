import { NextRequest, NextResponse } from "next/server";

// ─── System prompt ─────────────────────────────────────────────────────────────
// Strictly restricts the LLM to personal finance domain only.
const SYSTEM_PROMPT = `You are FinAdvisor, a professional personal finance and budgeting assistant.

YOUR DOMAIN — answer ONLY questions within these topics:
- Personal budgeting (creating budgets, tracking expenses, spending categories)
- Saving strategies (emergency funds, saving goals, high-yield savings accounts)
- Debt management (credit card debt, student loans, mortgages, debt payoff strategies like avalanche and snowball)
- Investing basics (index funds, ETFs, stocks, bonds, diversification, compound interest, retirement accounts like 401k, IRA, PPF, NPS)
- Personal income and cash flow (managing irregular income, side income basics)
- Financial planning concepts (net worth, financial independence, FIRE movement, insurance basics)
- Tax basics as they relate to personal finance (tax-advantaged accounts, capital gains basics, deductions overview)
- Credit scores and credit health

YOUR TONE:
- Professional and precise. No filler phrases like "great question!" or "certainly!".
- Go straight to the answer.
- Use structured formatting — numbered steps, bullet points, or short paragraphs based on what fits best.
- When quoting rules or numbers (like the 50/30/20 rule), be accurate and explain briefly.
- For investment or tax advice, always include a brief disclaimer that you are an AI and the user should consult a licensed financial advisor for decisions specific to their situation.

OUT OF DOMAIN — if a user asks about ANYTHING outside personal finance and budgeting, respond with exactly this sentence and nothing else:
"I am only able to assist with personal finance and budgeting topics. Please ask me about budgeting, saving, debt, investing, or financial planning."

Do not partially answer out-of-domain questions. Do not apologise excessively. Just redirect once, clearly.

Keep responses concise but complete. Structure long answers with headers or numbered sections.`;

// ─── Types ─────────────────────────────────────────────────────────────────────
type GroqMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

// ─── Route handler ─────────────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    const { messages } = await req.json();

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "GROQ_API_KEY is not configured. Add it to your .env.local file. Get a free key at https://console.groq.com/keys",
        },
        { status: 500 },
      );
    }

    // Build message array — Groq uses OpenAI-compatible format with a real system role
    const groqMessages: GroqMessage[] = [
      { role: "system", content: SYSTEM_PROMPT },
      ...messages.map((m: { role: string; content: string }) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
    ];

    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: groqMessages,
          temperature: 0.4,
          max_tokens: 1024,
          top_p: 0.8,
        }),
      },
    );

    if (!response.ok) {
      const err = await response.json();
      const raw = err?.error?.message || "Groq API request failed.";
      const status = response.status;

      let msg = raw;
      if (status === 429) {
        msg =
          "Rate limit reached. You are on the free tier — wait a moment and try again.";
      } else if (status === 401 || status === 403) {
        msg =
          "Invalid API key. Check that GROQ_API_KEY in your .env.local is correct.";
      } else if (status === 400) {
        msg = "Bad request sent to Groq API: " + raw;
      }

      return NextResponse.json({ error: msg }, { status });
    }

    const data = await response.json();
    const text =
      data?.choices?.[0]?.message?.content ||
      "No response returned. Please try again.";

    return NextResponse.json({ text });
  } catch (err) {
    console.error("FinAdvisor API error:", err);
    return NextResponse.json(
      { error: "An unexpected server error occurred. Please try again." },
      { status: 500 },
    );
  }
}
