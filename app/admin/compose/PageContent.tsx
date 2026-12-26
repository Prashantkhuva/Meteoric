"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getRecipients, sendCustomEmailAction } from "../actions";
import { RichEditor } from "../components/RichEditor";
import { useToast } from "../components/ToastContext";
import { useShortcuts } from "@/hooks/useShortcuts";
import { Send, Paperclip, X, ChevronDown, Mail } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const SENDER_OPTIONS = [
  { value: "contact", label: "Contact", email: "contact@withmeteoric.com" },
  { value: "admin", label: "Admin", email: "admin@withmeteoric.com" },
  { value: "billing", label: "Billing", email: "billing@withmeteoric.com" },
  { value: "support", label: "Support", email: "support@withmeteoric.com" },
];

const MAX_FILES = 5;
const MAX_FILE_SIZE = 10 * 1024 * 1024;

interface RecipientRow {
  id: number | string;
  name: string | null;
  email: string;
  type: string;
}

export default function ComposePageContent() {
  const router = useRouter();
  const addToast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [from, setFrom] = useState("contact");
  const [to, setTo] = useState<string[]>([]);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);

  const [recipients, setRecipients] = useState<RecipientRow[]>([]);
  const [search, setSearch] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const [dropdownFilter, setDropdownFilter] = useState("all");
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    getRecipients().then((rawRes) => {
      const res = rawRes as { data?: RecipientRow[] };
      if (res.data) setRecipients(res.data);
    });
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredRecipients = recipients.filter((r) => {
    if (to.includes(r.email)) return false;
    const matchSearch =
      !search ||
      r.name?.toLowerCase().includes(search.toLowerCase()) ||
      r.email.toLowerCase().includes(search.toLowerCase());
    const matchType = dropdownFilter === "all" || r.type === dropdownFilter;
    return matchSearch && matchType;
  });

  const addRecipient = useCallback((email: string) => {
    setTo((prev) => (prev.includes(email) ? prev : [...prev, email]));
    setSearch("");
    setShowDropdown(false);
  }, []);

  const addCustomEmail = useCallback(() => {
    const trimmed = search.trim();
    if (trimmed && trimmed.includes("@") && !to.includes(trimmed)) {
      setTo((prev) => [...prev, trimmed]);
      setSearch("");
      setShowDropdown(false);
    }
  }, [search, to]);

  const removeRecipient = useCallback((email: string) => {
    setTo((prev) => prev.filter((e) => e !== email));
  }, []);

  const handleFiles = useCallback((newFiles: FileList) => {
    const incoming = Array.from(newFiles);
    setFiles((prev) => {
      const remaining = MAX_FILES - prev.length;
      const tooLarge = incoming.filter((f) => f.size > MAX_FILE_SIZE);
      const allowed = incoming
        .filter((f) => f.size <= MAX_FILE_SIZE)
        .slice(0, remaining);
      if (prev.length >= MAX_FILES) {
        addToast(`Max ${MAX_FILES} files allowed`, "error");
      } else if (tooLarge.length > 0) {
        addToast(
          `${tooLarge[0].name} exceeds the ${Math.round(MAX_FILE_SIZE / (1024 * 1024))}MB limit`,
          "error"
        );
      }
      return [...prev, ...allowed];
    });
  }, [addToast]);

  const removeFile = useCallback((index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleSend = useCallback(async () => {
    if (!to.length || !subject.trim() || !body.trim()) return;

    setSending(true);
    const uploadedPaths = [];
    let sendFailed = false;
    try {
      const supabase = createClient()!;
      const uploadedFiles = [];

      for (const f of files) {
        const path = `attachments/${Date.now()}-${f.name}`;
        const { data, error } = await supabase.storage
          .from("email-attachments")
          .upload(path, f, { contentType: f.type || "application/octet-stream" });
        if (error) {
          console.warn("Storage upload failed:", error.message);
          continue;
        }
        uploadedPaths.push(data.path);
        uploadedFiles.push({ name: f.name, size: f.size, path: data.path });
      }

      const result = await sendCustomEmailAction({
        from,
        to: JSON.stringify(to),
        subject: subject.trim(),
        body,
        files: JSON.stringify(uploadedFiles),
      });

      if (result.error) {
        sendFailed = true;
        addToast(result.error, "error");
      } else {
        addToast("Email sent successfully", "success");
        router.push("/admin/sent-emails");
      }
    } catch (err) {
      sendFailed = true;
      addToast((err as Error).message || "Failed to send", "error");
    } finally {
      if (sendFailed && uploadedPaths.length > 0) {
        try {
          const supabase = createClient()!;
          await supabase.storage.from("email-attachments").remove(uploadedPaths);
        } catch { /* cleanup is best-effort */ }
      }
      setSending(false);
    }
  }, [from, to, subject, body, files, addToast, router]);

  const canSend = to.length > 0 && subject.trim() && body.trim() && !sending;

  useShortcuts(
    useMemo(() => ({
      "mod+Enter": () => { if (canSend) handleSend(); },
    }), [canSend, handleSend])
  );

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3 mb-2">
        <div className="h-10 w-10 rounded-xl bg-a-accent-soft flex items-center justify-center">
          <Mail size={20} className="text-a-accent" />
        </div>
        <div>
          <h1 className="text-lg font-semibold text-a-text">Compose Email</h1>
          <p className="text-xs text-a-text-muted">Write and send emails from your professional addresses</p>
        </div>
      </div>

      {/* From */}
      <div className="space-y-1.5">
        <label className="block text-[10px] uppercase tracking-wider text-a-text-muted font-medium">From</label>
        <div className="flex items-center gap-0">
          <div className="relative">
            <select
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="appearance-none bg-a-card border border-a-border border-r-0 text-a-text text-sm rounded-l-xl px-4 py-2.5 pr-8 focus:outline-none focus:border-a-accent/30 cursor-pointer"
            >
              {SENDER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-a-text-faint pointer-events-none" />
          </div>
          <div className="bg-a-input-fill border border-a-border border-l-0 rounded-r-xl px-4 py-2.5 text-sm text-a-text-muted">
            @withmeteoric.com
          </div>
        </div>
      </div>

      {/* To */}
      <div className="space-y-1.5">
        <label className="block text-[10px] uppercase tracking-wider text-a-text-muted font-medium">To</label>
        <div className="relative" ref={dropdownRef}>
          <div className="flex items-center gap-2 bg-a-card border border-a-border rounded-xl px-3 py-2 min-h-[42px] flex-wrap focus-within:border-a-accent/30 transition-colors">
            {to.map((email) => (
              <span
                key={email}
                className="inline-flex items-center gap-1 bg-a-accent-soft text-a-accent text-xs px-2.5 py-1 rounded-lg"
              >
                {email}
                <button
                  type="button"
                  onClick={() => removeRecipient(email)}
                  className="hover:text-a-text-muted transition-colors"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setShowDropdown(true);
              }}
              onFocus={() => setShowDropdown(true)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (filteredRecipients.length > 0) {
                    addRecipient(filteredRecipients[0].email);
                  } else {
                    addCustomEmail();
                  }
                }
                if (e.key === "Escape") setShowDropdown(false);
              }}
              placeholder={to.length ? "Add more..." : "Search contacts or type email..."}
              className="flex-1 min-w-[160px] bg-transparent text-sm text-a-text placeholder:text-a-text-faint focus:outline-none"
            />
          </div>

          <AnimatePresence>
            {showDropdown && (search || filteredRecipients.length > 0) && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="absolute z-50 mt-1 w-full bg-a-card border border-a-border rounded-xl shadow-a-float overflow-hidden"
              >
                <div className="flex items-center gap-1 p-1.5 border-b border-a-border">
                  {["all", "lead", "client"].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setDropdownFilter(t)}
                      className={`text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-lg transition-colors ${
                        dropdownFilter === t
                          ? "bg-a-accent-soft text-a-accent"
                          : "text-a-text-faint hover:text-a-text-muted"
                      }`}
                    >
                      {t === "all" ? "All" : t === "lead" ? "Leads" : "Clients"}
                    </button>
                  ))}
                </div>

                <div className="max-h-[240px] overflow-y-auto">
                  {filteredRecipients.length > 0 ? (
                    filteredRecipients.map((r) => (
                      <button
                        key={`${r.type}-${r.id}`}
                        type="button"
                        onClick={() => addRecipient(r.email)}
                        className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-a-pressed-fill transition-colors text-left"
                      >
                        <div className="h-7 w-7 rounded-full bg-a-pressed-fill flex items-center justify-center text-xs font-medium text-a-text-muted shrink-0">
                          {(r.name || r.email).charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-a-text truncate">{r.name || "Unnamed"}</p>
                          <p className="text-xs text-a-text-muted truncate">{r.email}</p>
                        </div>
                        <span className={`text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded ${
                          r.type === "lead" ? "bg-a-sky-tint text-a-sky-text" : "bg-a-success-tint text-a-emerald-text"
                        }`}>
                          {r.type}
                        </span>
                      </button>
                    ))
                  ) : search.includes("@") ? (
                    <button
                      type="button"
                      onClick={addCustomEmail}
                      className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-a-pressed-fill transition-colors text-left"
                    >
                      <div className="h-7 w-7 rounded-full bg-a-accent-soft flex items-center justify-center shrink-0">
                        <Mail size={13} className="text-a-accent" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-a-text truncate">{search}</p>
                        <p className="text-xs text-a-text-muted">Send to this email</p>
                      </div>
                    </button>
                  ) : (
                    <p className="px-3 py-4 text-xs text-a-text-muted text-center">No contacts found</p>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Subject */}
      <div className="space-y-1.5">
        <label className="block text-[10px] uppercase tracking-wider text-a-text-muted font-medium">Subject</label>
        <input
          type="text"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Enter email subject..."
          className="w-full bg-a-card border border-a-border rounded-xl px-4 py-2.5 text-sm text-a-text placeholder:text-a-text-faint focus:outline-none focus:border-a-accent/30 transition-colors"
        />
      </div>

      {/* Body */}
      <div className="space-y-1.5">
        <label className="block text-[10px] uppercase tracking-wider text-a-text-muted font-medium">Body</label>
        <RichEditor
          content={body}
          onChange={setBody}
          placeholder="Write your email..."
          outputFormat="html"
        />
      </div>

      {/* Attachments */}
      <div className="space-y-1.5">
        <label className="block text-[10px] uppercase tracking-wider text-a-text-muted font-medium">Attachments</label>
        <div className="border border-a-border bg-a-card rounded-xl p-3">
          {files.length > 0 && (
            <div className="space-y-1.5 mb-3">
              {files.map((file, i) => (
                <div key={i} className="flex items-center gap-2 bg-a-pressed-fill rounded-lg px-3 py-2">
                  <Paperclip size={13} className="text-a-text-muted shrink-0" />
                  <span className="text-sm text-a-text-muted truncate flex-1">{file.name}</span>
                  <span className="text-[10px] text-a-text-muted shrink-0">
                    {file.size > 1024 * 1024
                      ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
                      : `${(file.size / 1024).toFixed(0)} KB`}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeFile(i)}
                    className="text-a-text-muted hover:text-a-red-text transition-colors shrink-0"
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {files.length < MAX_FILES && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 text-xs text-a-text-faint hover:text-a-text-muted transition-colors"
            >
              <Paperclip size={13} />
              Add files ({files.length}/{MAX_FILES})
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files!);
              e.target.value = "";
            }}
          />
        </div>
      </div>

      {/* Send Button */}
      <div className="flex items-center justify-end pt-2">
        <button
          type="button"
          onClick={handleSend}
          disabled={!canSend}
          className="inline-flex items-center gap-2 bg-a-accent text-a-on-accent font-medium text-sm px-6 py-2.5 rounded-xl hover:bg-a-navy-deep disabled:opacity-30 disabled:cursor-not-allowed transition-all"
        >
          {sending ? (
            <>
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-a-on-accent border-t-transparent" />
              Sending...
            </>
          ) : (
            <>
              <Send size={15} />
              Send Email
            </>
          )}
        </button>
      </div>
    </div>
  );
}
