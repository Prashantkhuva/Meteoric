"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  MessageCircle,
  Send,
  Check,
  CheckCheck,
  AlertCircle,
} from "lucide-react";
import { useToast } from "../components/ToastContext";
import { normalizePhone } from "@/lib/phone";
import type { Conversation, MessageRow } from "@/lib/whatsapp/threads";
import {
  getWhatsappThread,
  listWhatsappConversations,
  sendWhatsappAction,
} from "./actions";

const POLL_MS = 10000;

function formatTime(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StatusIcon({ status }: { status: string }) {
  if (status === "failed")
    return <AlertCircle size={12} className="text-red-400" />;
  if (status === "read")
    return <CheckCheck size={12} className="text-sky-400" />;
  if (status === "delivered")
    return <CheckCheck size={12} className="text-white/40" />;
  return <Check size={12} className="text-white/40" />;
}

export default function WhatsappPageContent() {
  const addToast = useToast();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [windowOpen, setWindowOpen] = useState(false);
  const [text, setText] = useState("");
  const [newNumber, setNewNumber] = useState("");
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadList = useCallback(async () => {
    const res = await listWhatsappConversations();
    if ("data" in res && res.data) setConversations(res.data);
  }, []);

  const loadThread = useCallback(async (waId: string) => {
    const res = await getWhatsappThread(waId);
    if ("data" in res && res.data) {
      setMessages(res.data.messages);
      setWindowOpen(res.data.windowOpen);
    }
  }, []);

  useEffect(() => {
    const refresh = () => {
      loadList();
      if (active) loadThread(active);
    };
    refresh();
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [active, loadList, loadThread]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  function openNumber() {
    const e164 = normalizePhone(newNumber).e164;
    if (!e164) {
      addToast("Invalid number. Include the country code.", "error");
      return;
    }
    setActive(e164.replace(/\D/g, ""));
    setNewNumber("");
    setConsent(false);
  }

  async function send(kind: "text" | "template") {
    if (!active) return;
    setSending(true);
    try {
      const res = await sendWhatsappAction(
        kind === "text"
          ? { kind, to: active, text }
          : { kind, to: active, consent },
      );
      if ("error" in res && res.error) {
        addToast(res.error, "error");
        return;
      }
      if ("logged" in res && res.logged === false)
        addToast(
          "Sent, but the log write failed. Thread may miss this message.",
          "error",
        );
      else addToast("Message sent", "success");
      setText("");
      setConsent(false);
      await Promise.all([loadThread(active), loadList()]);
    } catch {
      addToast("Failed to send message", "error");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-xl bg-[#EAEFFF]/10 flex items-center justify-center">
          <MessageCircle size={20} className="text-[#EAEFFF]" />
        </div>
        <div>
          <h1 className="text-lg font-semibold text-white/90">WhatsApp</h1>
          <p className="text-xs text-white/40">
            Replies appear here. Updates every 10s.
          </p>
        </div>
      </div>

      <div className="grid md:grid-cols-[280px_1fr] gap-4 border border-white/[0.06] bg-[#0a0a0a] rounded-xl overflow-hidden min-h-[480px]">
        <div className="border-b md:border-b-0 md:border-r border-white/[0.06] flex flex-col">
          <div className="p-3 border-b border-white/[0.06] flex gap-2">
            <input
              value={newNumber}
              onChange={(e) => setNewNumber(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && openNumber()}
              placeholder="+91 98765 43210"
              aria-label="Phone number"
              className="flex-1 min-w-0 rounded-lg bg-white/[0.04] px-3 py-2 text-sm text-white/80 outline-none placeholder:text-white/25"
            />
            <button
              onClick={openNumber}
              className="rounded-lg bg-white/[0.06] px-3 text-xs text-white/70 hover:bg-white/10"
            >
              Open
            </button>
          </div>
          <div className="overflow-y-auto flex-1">
            {conversations.length === 0 && (
              <p className="p-4 text-xs text-white/30">No conversations yet.</p>
            )}
            {conversations.map((c) => (
              <button
                key={c.waId}
                onClick={() => {
                  setActive(c.waId);
                  setConsent(false);
                }}
                className={`w-full text-left px-4 py-3 border-b border-white/[0.03] hover:bg-white/[0.02] ${
                  active === c.waId ? "bg-white/[0.04]" : ""
                }`}
              >
                <p className="text-sm text-white/80">+{c.waId}</p>
                <p className="text-xs text-white/40 truncate">
                  {c.lastDirection === "outbound" ? "You: " : ""}
                  {c.lastBody}
                </p>
                <p className="text-[10px] text-white/25 mt-0.5">
                  {formatTime(c.lastAt)}
                </p>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col">
          {!active ? (
            <div className="flex-1 flex items-center justify-center text-sm text-white/30">
              Select a conversation or open a number.
            </div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-white/[0.06] flex items-center justify-between">
                <p className="text-sm text-white/80">+{active}</p>
                <span
                  className={`text-[10px] px-2 py-1 rounded-full ${
                    windowOpen
                      ? "bg-emerald-500/10 text-emerald-400"
                      : "bg-amber-500/10 text-amber-400"
                  }`}
                >
                  {windowOpen
                    ? "24h window open: free text"
                    : "Window closed: template only (paid)"}
                </span>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2 max-h-[420px]">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.direction === "outbound" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[75%] rounded-xl px-3 py-2 text-sm whitespace-pre-wrap break-words ${
                        m.direction === "outbound"
                          ? "bg-[#EAEFFF]/10 text-white/85"
                          : "bg-white/[0.05] text-white/80"
                      }`}
                    >
                      {m.body ?? `[${m.message_type}]`}
                      <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-white/30">
                        {formatTime(m.created_at)}
                        {m.direction === "outbound" && (
                          <StatusIcon status={m.status} />
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                <div ref={bottomRef} />
              </div>
              <div className="p-3 border-t border-white/[0.06] space-y-2">
                {windowOpen ? (
                  <div className="flex gap-2">
                    <textarea
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      maxLength={1000}
                      rows={2}
                      placeholder="Type a message"
                      aria-label="Message"
                      className="flex-1 resize-none rounded-lg bg-white/[0.04] px-3 py-2 text-sm text-white/80 outline-none placeholder:text-white/25"
                    />
                    <button
                      onClick={() => send("text")}
                      disabled={sending || !text.trim()}
                      className="rounded-lg bg-[#EAEFFF] px-4 text-black disabled:opacity-40 flex items-center gap-2 text-sm font-medium"
                    >
                      <Send size={14} /> Send
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-white/40">
                      Customer has not messaged in the last 24 hours. Only the
                      approved template can go out, and Meta charges for it.
                    </p>
                    <label className="flex items-center gap-2 text-xs text-white/60">
                      <input
                        type="checkbox"
                        checked={consent}
                        onChange={(e) => setConsent(e.target.checked)}
                      />
                      Customer agreed to receive WhatsApp messages from us
                    </label>
                    <button
                      onClick={() => send("template")}
                      disabled={sending || !consent}
                      className="rounded-lg bg-[#EAEFFF] px-4 py-2 text-black disabled:opacity-40 flex items-center gap-2 text-sm font-medium"
                    >
                      <Send size={14} /> Send template
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
