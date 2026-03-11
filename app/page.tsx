"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import styles from "./finbot.module.css";

type Role = "user" | "assistant";

type Message = {
  id: string;
  role: Role;
  content: string;
  time: string;
  isError?: boolean;
};

const SUGGESTIONS = [
  "How do I build a 6-month emergency fund?",
  "Explain the 50/30/20 budgeting rule",
  "What is the debt avalanche method?",
  "How does compound interest work?",
  "What should I know about index funds?",
  "How do I improve my credit score?",
];

const TOPICS = [
  { label: "Budgeting", active: true },
  { label: "Saving", active: false },
  { label: "Debt", active: false },
  { label: "Investing", active: false },
  { label: "Credit", active: false },
  { label: "Retirement", active: false },
  { label: "Tax basics", active: false },
  { label: "Net worth", active: false },
];

// ─── Markdown renderer ─────────────────────────────────────────────────────
function RenderMarkdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const out: React.ReactNode[] = [];
  let i = 0;

  const inline = (str: string, key: string): React.ReactNode => {
    const parts = str.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
    return (
      <span key={key}>
        {parts.map((p, j) => {
          if (p.startsWith("**") && p.endsWith("**"))
            return <strong key={j}>{p.slice(2, -2)}</strong>;
          if (p.startsWith("*") && p.endsWith("*"))
            return <em key={j}>{p.slice(1, -1)}</em>;
          if (p.startsWith("`") && p.endsWith("`"))
            return <code key={j}>{p.slice(1, -1)}</code>;
          return p;
        })}
      </span>
    );
  };

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.startsWith("### ")) {
      out.push(
        <p key={i} className={styles.mdH3}>
          {line.slice(4)}
        </p>,
      );
      i++;
      continue;
    }
    if (line.startsWith("## ")) {
      out.push(
        <p key={i} className={styles.mdH2}>
          {line.slice(3)}
        </p>,
      );
      i++;
      continue;
    }
    if (line.trim() === "---") {
      out.push(<hr key={i} />);
      i++;
      continue;
    }
    const nm = line.match(/^(\d+)\.\s+(.*)/);
    if (nm) {
      const items: React.ReactNode[] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(\d+)\.\s+(.*)/);
        if (!m) break;
        items.push(
          <li key={i}>
            <span className={styles.num}>{m[1]}.</span>
            <span>{inline(m[2], `n${i}`)}</span>
          </li>,
        );
        i++;
      }
      out.push(<ol key={`ol${i}`}>{items}</ol>);
      continue;
    }
    if (line.startsWith("- ") || line.startsWith("• ")) {
      const items: React.ReactNode[] = [];
      while (
        i < lines.length &&
        (lines[i].startsWith("- ") || lines[i].startsWith("• "))
      ) {
        items.push(
          <li key={i}>
            <span className={styles.bullet}>&#9679;</span>
            <span>{inline(lines[i].slice(2), `b${i}`)}</span>
          </li>,
        );
        i++;
      }
      out.push(<ul key={`ul${i}`}>{items}</ul>);
      continue;
    }
    out.push(<p key={i}>{inline(line, `p${i}`)}</p>);
    i++;
  }
  return <div className={styles.mdWrap}>{out}</div>;
}

// ─── Main component ────────────────────────────────────────────────────────
export default function FinAdvisor() {
  const getTime = () =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const [messages, setMessages] = useState<Message[]>([
    {
      id: "init",
      role: "assistant",
      content:
        "Hello! I'm FinAdvisor, your personal finance assistant.\n\nI can help you with **budgeting**, **saving**, **debt management**, **investing fundamentals**, **credit health**, and **financial planning**.\n\nPick a question below or type your own to get started.",
      time: getTime(),
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 140) + "px";
  }, [input]);

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || loading) return;
      setShowSuggestions(false);
      const userMsg: Message = {
        id: Date.now().toString(),
        role: "user",
        content: trimmed,
        time: getTime(),
      };
      const updated = [...messages, userMsg];
      setMessages(updated);
      setInput("");
      setLoading(true);
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: updated.map((m) => ({
              role: m.role,
              content: m.content,
            })),
          }),
        });
        const data = await res.json();
        if (!res.ok || data.error)
          throw new Error(data.error || "Request failed.");
        setMessages((prev) => [
          ...prev,
          {
            id: String(Date.now() + 1),
            role: "assistant",
            content: data.text,
            time: getTime(),
          },
        ]);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: String(Date.now() + 1),
            role: "assistant",
            content:
              err instanceof Error
                ? err.message
                : "An unexpected error occurred.",
            time: getTime(),
            isError: true,
          },
        ]);
      } finally {
        setLoading(false);
      }
    },
    [messages, loading],
  );

  const handleKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const clearChat = () => {
    setMessages([
      {
        id: "reset",
        role: "assistant",
        content: "Session cleared. Ask me anything about personal finance.",
        time: getTime(),
      },
    ]);
    setShowSuggestions(true);
  };

  return (
    <div className={styles.finbotRoot}>
      <div className={styles.shell}>
        {/* Header */}
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <div className={styles.logoMark}>F</div>
            <div className={styles.headerTitleWrap}>
              <div className={styles.headerTitle}>FinAdvisor</div>
              <div className={styles.headerDomain}>
                Personal Finance Assistant
              </div>
            </div>
          </div>
          <div className={styles.headerRight}>
            <div className={styles.statusPill}>
              <div className={styles.statusDot} />
              <span>Online</span>
            </div>
            <button className={styles.clearBtn} onClick={clearChat}>
              Clear chat
            </button>
          </div>
        </div>

        {/* Topic strip */}
        <div className={styles.topicStrip}>
          {TOPICS.map((t, i) => (
            <div
              key={t.label}
              style={{ display: "flex", alignItems: "center", gap: "6px" }}
            >
              <span
                className={
                  t.active
                    ? `${styles.topicItem} ${styles.topicItemActive}`
                    : styles.topicItem
                }
              >
                {t.label}
              </span>
              {i < TOPICS.length - 1 && <div className={styles.topicDivider} />}
            </div>
          ))}
        </div>

        {/* Messages */}
        <div className={styles.messages}>
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={
                msg.role === "user"
                  ? `${styles.msgRow} ${styles.msgRowUser}`
                  : styles.msgRow
              }
            >
              <div
                className={
                  msg.role === "assistant"
                    ? `${styles.avatar} ${styles.avatarBot}`
                    : `${styles.avatar} ${styles.avatarUser}`
                }
              >
                {msg.role === "assistant" ? "F" : "You"}
              </div>
              <div
                className={
                  msg.role === "user"
                    ? `${styles.msgCol} ${styles.msgColUser}`
                    : styles.msgCol
                }
              >
                <div
                  className={
                    msg.isError
                      ? `${styles.bubble} ${styles.bubbleError}`
                      : msg.role === "assistant"
                        ? `${styles.bubble} ${styles.bubbleBot}`
                        : `${styles.bubble} ${styles.bubbleUser}`
                  }
                >
                  {msg.role === "assistant" ? (
                    <RenderMarkdown text={msg.content} />
                  ) : (
                    <span>{msg.content}</span>
                  )}
                </div>
                <div className={styles.msgMeta}>
                  <span className={styles.msgTime}>{msg.time}</span>
                  {msg.role === "assistant" && !msg.isError && (
                    <span className={styles.geminiTag}>
                      llama-3.3-70b · groq
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}

          {loading && (
            <div className={styles.typingRow}>
              <div className={`${styles.avatar} ${styles.avatarBot}`}>F</div>
              <div className={styles.typingBubble}>
                <div className={styles.tDot} />
                <div className={styles.tDot} />
                <div className={styles.tDot} />
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Suggestions */}
        {showSuggestions && (
          <div className={styles.suggestionsWrap}>
            <div className={styles.suggestionsLabel}>Suggested questions</div>
            <div className={styles.suggestionsGrid}>
              {SUGGESTIONS.map((q) => (
                <button
                  key={q}
                  className={styles.suggestionBtn}
                  onClick={() => sendMessage(q)}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Input */}
        <div className={styles.inputArea}>
          <div className={styles.inputWrap}>
            <textarea
              ref={textareaRef}
              className={styles.inputTextarea}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKey}
              placeholder="Ask about budgeting, saving, debt, investing..."
              disabled={loading}
            />
            <button
              className={styles.sendBtn}
              onClick={() => sendMessage(input)}
              disabled={!input.trim() || loading}
              aria-label="Send"
            >
              <div className={styles.sendArrow} />
            </button>
          </div>
          <div className={styles.inputFooter}>
            <span className={styles.inputHint}>
              Enter to send · Shift+Enter for new line
            </span>
            <span className={styles.modelBadge}>
              <span className={styles.modelBadgeDot} />
              Llama 3.3 70B via Groq · free tier
            </span>
          </div>
        </div>

        {/* Disclaimer */}
        <div className={styles.disclaimer}>
          FinAdvisor provides general financial information only — not
          professional financial advice. Consult a licensed advisor before
          making financial decisions.
        </div>
      </div>
    </div>
  );
}
